import type { TipoMovimientoPuntos } from "@prisma/client";
import { getPrisma } from "../../config/database.js";
import { BadRequestError, NotFoundError } from "../../errors/appError.js";
import { notifyUser } from "../notifications/notification.service.js";
import { getRules, levelFor, pointsFor, pointsToMoney, quoteRedeem, type LoyaltyRules } from "./loyalty.rules.js";

// Puntos de fidelidad. El saldo es la suma del historial; cada cambio es un movimiento con su motivo.

const PAID: ("ENVIADO" | "COMPLETADO")[] = ["ENVIADO", "COMPLETADO"];
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

const isDuplicate = (err: unknown) => (err as { code?: string })?.code === "P2002";

export async function getBalance(userId: string) {
  const result = await getPrisma().pointMovement.aggregate({ where: { userId }, _sum: { puntos: true } });
  return result?._sum?.puntos ?? 0;
}

/** Lo pagado en pedidos entregados durante los últimos 12 meses (define el nivel). */
export async function spendLastYear(userId: string, now = Date.now()) {
  const result = await getPrisma().order.aggregate({
    where: { userId, status: { in: PAID }, creadoEn: { gte: new Date(now - YEAR_MS) } },
    _sum: { total: true },
  });
  return Number(result?._sum?.total ?? 0);
}

async function addMovement(data: { userId: string; tipo: TipoMovimientoPuntos; puntos: number; descripcion: string; referencia?: string; clave?: string }) {
  if (data.puntos === 0) return null;
  return getPrisma().pointMovement.create({ data });
}

/** Bono que se paga una sola vez (la clave única lo garantiza aunque se llame dos veces). */
async function addBonusOnce(userId: string, clave: string, puntos: number, descripcion: string) {
  if (puntos <= 0) return false;
  try {
    await getPrisma().pointMovement.create({ data: { userId, tipo: "BONO", puntos, descripcion, clave } });
    return true;
  } catch (err) {
    if (isDuplicate(err)) return false;
    throw err;
  }
}

// ==================== Resumen del cliente ====================

function expiryDate(rules: LoyaltyRules, lastActivity: Date | null | undefined) {
  if (!rules.mesesVencimiento || !lastActivity) return null;
  const date = new Date(lastActivity);
  date.setMonth(date.getMonth() + rules.mesesVencimiento);
  return date;
}

/** Última compra con puntos o, si nunca compró, el primer movimiento: desde ahí corre el vencimiento. */
async function lastActivity(userId: string) {
  const prisma = getPrisma();
  const lastPurchase = await prisma.pointMovement.findFirst({ where: { userId, tipo: "COMPRA" }, orderBy: { creadoEn: "desc" }, select: { creadoEn: true } });
  if (lastPurchase) return lastPurchase.creadoEn;
  const first = await prisma.pointMovement.findFirst({ where: { userId }, orderBy: { creadoEn: "asc" }, select: { creadoEn: true } });
  return first?.creadoEn ?? null;
}

export async function summary(userId: string) {
  const rules = await getRules();
  const [saldo, gasto, movimientos, actividad] = await Promise.all([
    getBalance(userId),
    spendLastYear(userId),
    getPrisma().pointMovement.findMany({
      where: { userId },
      orderBy: { creadoEn: "desc" },
      take: 50,
      select: { id: true, tipo: true, puntos: true, descripcion: true, referencia: true, creadoEn: true },
    }),
    lastActivity(userId),
  ]);
  const { nivel, siguiente, falta } = levelFor(rules, gasto);
  return {
    activo: rules.activo,
    saldo,
    valor: pointsToMoney(rules, Math.max(0, saldo)),
    puedeCanjear: rules.activo && saldo >= rules.canjeMinimo && saldo > 0,
    gasto12Meses: gasto,
    nivel,
    siguienteNivel: siguiente,
    faltaParaSiguiente: falta,
    venceEn: saldo > 0 ? expiryDate(rules, actividad) : null,
    movimientos,
  };
}

// ==================== Canje al comprar ====================

/**
 * Reserva los puntos que el cliente quiere usar en un pedido nuevo y devuelve el descuento.
 * Se llama antes de crear la orden; si la orden no llega a crearse hay que llamar a `releaseRedeem`.
 */
export async function reserveRedeem(userId: string, numeroOrden: string, subtotal: number, solicitados: unknown) {
  const wanted = typeof solicitados === "number" && Number.isFinite(solicitados) ? Math.floor(solicitados) : 0;
  if (wanted <= 0) return { puntos: 0, descuento: 0 };

  const rules = await getRules();
  if (!rules.activo) throw new BadRequestError("El programa de puntos no está disponible por ahora");
  const saldo = await getBalance(userId);
  if (saldo < rules.canjeMinimo) {
    throw new BadRequestError(`Necesitas al menos ${rules.canjeMinimo} ${rules.nombreMoneda} para canjear`);
  }
  const quote = quoteRedeem(rules, saldo, subtotal, wanted);
  if (quote.puntos < wanted) {
    throw new BadRequestError(`En este pedido puedes usar hasta ${quote.maximo} ${rules.nombreMoneda} (máximo ${rules.canjeMaxPorcentaje}% del total)`);
  }

  const movement = await addMovement({ userId, tipo: "CANJE", puntos: -quote.puntos, descripcion: `Canje en el pedido ${numeroOrden}`, referencia: numeroOrden });
  // Dos pedidos a la vez no pueden gastar el mismo saldo: si quedó en negativo, este canje se anula
  if ((await getBalance(userId)) < 0) {
    if (movement) await getPrisma().pointMovement.delete({ where: { id: movement.id } });
    throw new BadRequestError("Tu saldo de puntos cambió. Revisa tu saldo e inténtalo de nuevo.");
  }
  return { puntos: quote.puntos, descuento: quote.descuento };
}

/** La orden no se creó: el canje reservado se borra (nunca llegó a existir para el cliente). */
export async function releaseRedeem(numeroOrden: string) {
  await getPrisma().pointMovement.deleteMany({ where: { referencia: numeroOrden, tipo: "CANJE" } });
}

// ==================== Puntos por pedido ====================

interface OrderForPoints {
  numeroOrden: string;
  userId: string | null;
  status: string;
  total: unknown;
}

/**
 * Deja los puntos de un pedido como deben estar según su estado (se puede llamar las veces que haga falta):
 * - entregado (enviado/completado): gana los puntos de la compra, una sola vez;
 * - cancelado o eliminado (`removed`): devuelve los puntos canjeados y quita los ganados.
 */
export async function syncOrderPoints(order: OrderForPoints, options: { removed?: boolean } = {}) {
  if (!order.userId) return;
  const prisma = getPrisma();
  const userId = order.userId;
  const dead = options.removed || order.status === "CANCELADO";
  const paid = !dead && (PAID as string[]).includes(order.status);

  const movements = await prisma.pointMovement.findMany({ where: { userId, referencia: order.numeroOrden }, select: { tipo: true, puntos: true } });
  const net = (tipos: TipoMovimientoPuntos[]) => movements.filter((m) => tipos.includes(m.tipo)).reduce((sum, m) => sum + m.puntos, 0);
  const earned = net(["COMPRA", "REVERSA"]);
  const redeemed = net(["CANJE", "DEVOLUCION"]); // negativo mientras el canje siga vigente

  if (dead) {
    if (redeemed < 0) {
      await addMovement({ userId, tipo: "DEVOLUCION", puntos: -redeemed, descripcion: `Devolución por el pedido ${order.numeroOrden}`, referencia: order.numeroOrden });
    }
    if (earned > 0) {
      await addMovement({ userId, tipo: "REVERSA", puntos: -earned, descripcion: `Pedido ${order.numeroOrden} anulado`, referencia: order.numeroOrden });
    }
    return;
  }

  if (!paid || earned > 0) return;
  const rules = await getRules();
  if (!rules.activo) return;

  const { nivel } = levelFor(rules, await spendLastYear(userId));
  // Solo cuenta lo pagado con dinero: `total` ya tiene restado el descuento por puntos
  const puntos = pointsFor(Number(order.total), nivel.puntosPorSol);
  if (puntos > 0) {
    await addMovement({ userId, tipo: "COMPRA", puntos, descripcion: `Compra ${order.numeroOrden} · nivel ${nivel.nombre}`, referencia: order.numeroOrden });
  }
  const first = await addBonusOnce(userId, `primera-compra:${userId}`, rules.bonos.primeraCompra, "Bono por tu primera compra");
  const total = puntos + (first ? rules.bonos.primeraCompra : 0);
  if (total > 0) {
    await notifyUser(userId, {
      tipo: "PEDIDO",
      titulo: `Ganaste ${total} ${rules.nombreMoneda}`,
      mensaje: `Por tu pedido ${order.numeroOrden}. Úsalos como descuento en tu próxima compra.`,
      href: "/account?tab=puntos",
    });
  }
}

/** Igual que `syncOrderPoints`, pero un fallo de puntos nunca rompe el flujo del pedido. */
export async function syncOrderPointsSafe(order: OrderForPoints, options: { removed?: boolean } = {}) {
  try {
    await syncOrderPoints(order, options);
  } catch (err) {
    console.error(`[loyalty] No se pudieron actualizar los puntos del pedido ${order.numeroOrden}:`, (err as Error).message);
  }
}

// ==================== Bonos ====================

async function bonusSafe(userId: string, clave: string, pick: (rules: LoyaltyRules) => number, descripcion: string) {
  try {
    const rules = await getRules();
    if (!rules.activo) return;
    await addBonusOnce(userId, clave, pick(rules), descripcion);
  } catch (err) {
    console.error("[loyalty] No se pudo dar el bono:", (err as Error).message);
  }
}

/** Reseña aprobada de un producto comprado: una vez por producto. */
export const awardReview = (userId: string, productId: string, productName: string) =>
  bonusSafe(userId, `resena:${userId}:${productId}`, (r) => r.bonos.resena, `Reseña publicada: ${productName}`);

/** WhatsApp verificado: una vez por cuenta. */
export const awardPhoneVerified = (userId: string) => bonusSafe(userId, `whatsapp:${userId}`, (r) => r.bonos.whatsapp, "Verificaste tu WhatsApp");

// ==================== Vencimiento ====================

/** Vence el saldo de quienes llevan más de `mesesVencimiento` sin comprar. Devuelve cuántas cuentas vencieron. */
export async function expirePoints(now = new Date()) {
  const rules = await getRules();
  if (!rules.activo || !rules.mesesVencimiento) return 0;
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - rules.mesesVencimiento);

  const prisma = getPrisma();
  const balances = await prisma.pointMovement.groupBy({ by: ["userId"], _sum: { puntos: true }, _min: { creadoEn: true }, having: { puntos: { _sum: { gt: 0 } } } });
  if (balances.length === 0) return 0;
  const purchases = await prisma.pointMovement.groupBy({
    by: ["userId"],
    where: { tipo: "COMPRA", userId: { in: balances.map((b) => b.userId) } },
    _max: { creadoEn: true },
  });
  const lastPurchase = new Map(purchases.map((p) => [p.userId, p._max.creadoEn]));

  let expired = 0;
  for (const row of balances) {
    const since = lastPurchase.get(row.userId) ?? row._min.creadoEn;
    const saldo = row._sum.puntos ?? 0;
    if (!since || since >= cutoff || saldo <= 0) continue;
    await addMovement({ userId: row.userId, tipo: "VENCIMIENTO", puntos: -saldo, descripcion: `Vencieron por ${rules.mesesVencimiento} meses sin compras` });
    expired++;
  }
  return expired;
}

// ==================== Admin ====================

export async function adminAdjust(userId: string, puntos: unknown, motivo: unknown) {
  if (typeof puntos !== "number" || !Number.isInteger(puntos) || puntos === 0 || Math.abs(puntos) > 1_000_000) {
    throw new BadRequestError("Indica los puntos a sumar o restar (un número entero distinto de 0)");
  }
  const descripcion = typeof motivo === "string" ? motivo.trim().slice(0, 200) : "";
  if (descripcion.length < 3) throw new BadRequestError("Escribe el motivo del ajuste");
  const user = await getPrisma().user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw new NotFoundError("Usuario no encontrado");
  if (puntos < 0 && (await getBalance(userId)) + puntos < 0) throw new BadRequestError("El cliente no tiene tantos puntos");

  await addMovement({ userId, tipo: "AJUSTE", puntos, descripcion: `Ajuste de la tienda: ${descripcion}` });
  return summary(userId);
}

/** Clientes con su saldo, para el panel (mayor saldo primero). */
export async function adminList() {
  const prisma = getPrisma();
  const balances = await prisma.pointMovement.groupBy({ by: ["userId"], _sum: { puntos: true }, orderBy: { _sum: { puntos: "desc" } }, take: 200 });
  const users = await prisma.user.findMany({ where: { id: { in: balances.map((b) => b.userId) } }, select: { id: true, nombre: true, email: true } });
  const byId = new Map(users.map((u) => [u.id, u]));
  return balances.flatMap((b) => {
    const user = byId.get(b.userId);
    return user ? [{ ...user, saldo: b._sum.puntos ?? 0 }] : [];
  });
}
