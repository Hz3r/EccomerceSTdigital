import { randomBytes } from "crypto";
import type { TipoMovimientoPuntos } from "@prisma/client";
import { getPrisma } from "../../config/database.js";
import { BadRequestError, NotFoundError } from "../../errors/appError.js";
import { notifyUser } from "../notifications/notification.service.js";
import { checkinReward, getRules, levelFor, limaDate, pointsFor, pointsToMoney, quoteRedeem, season, type LoyaltyRules } from "./loyalty.rules.js";

// Puntos de fidelidad. El saldo es la suma del historial; cada cambio es un movimiento con su motivo.

const PAID: ("ENVIADO" | "COMPLETADO")[] = ["ENVIADO", "COMPLETADO"];

const isDuplicate = (err: unknown) => (err as { code?: string })?.code === "P2002";

export async function getBalance(userId: string) {
  const result = await getPrisma().pointMovement.aggregate({ where: { userId }, _sum: { puntos: true } });
  return result?._sum?.puntos ?? 0;
}

/** Lo pagado en pedidos entregados de la temporada en curso (el mes): define el rango. */
export async function seasonSpend(userId: string, now = Date.now()) {
  const result = await getPrisma().order.aggregate({
    where: { userId, status: { in: PAID }, creadoEn: { gte: season(now).inicio } },
    _sum: { total: true },
  });
  return Number(result?._sum?.total ?? 0);
}

export async function addMovement(data: { userId: string; tipo: TipoMovimientoPuntos; puntos: number; descripcion: string; referencia?: string; clave?: string }) {
  if (data.puntos === 0) return null;
  return getPrisma().pointMovement.create({ data });
}

/** Bono que se paga una sola vez (la clave única lo garantiza aunque se llame dos veces). */
export async function addBonusOnce(userId: string, clave: string, puntos: number, descripcion: string) {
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
    seasonSpend(userId),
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
    // Nombre anterior del dato: se mantiene para las pantallas que ya lo leen
    gasto12Meses: gasto,
    gastoTemporada: gasto,
    temporada: season(),
    ...(await streak(userId)),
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
  telefono?: string | null;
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

  const gastoTemporada = await seasonSpend(userId);
  const { nivel } = levelFor(rules, gastoTemporada);
  // Solo cuenta lo pagado con dinero: `total` ya tiene restado el descuento por puntos
  const puntos = pointsFor(Number(order.total), nivel.puntosPorSol);
  if (puntos > 0) {
    await addMovement({ userId, tipo: "COMPRA", puntos, descripcion: `Compra ${order.numeroOrden} · rango ${nivel.nombre}`, referencia: order.numeroOrden });
  }
  const first = await addBonusOnce(userId, `primera-compra:${userId}`, rules.bonos.primeraCompra, "Bono por tu primera compra");
  const invited = await rewardReferral(rules, userId, order.telefono);
  const renewal = await rewardEarlyRenewal(rules, userId, order.numeroOrden, nivel.puntosPorSol);
  const ranks = await rewardRanks(rules, userId, gastoTemporada);
  const total = puntos + (first ? rules.bonos.primeraCompra : 0) + invited + renewal + ranks;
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

// ==================== Rangos de la temporada ====================

/** Bono de cada rango alcanzado con lo comprado en la temporada. Se paga una vez por rango y temporada. */
async function rewardRanks(rules: LoyaltyRules, userId: string, gastoTemporada: number) {
  const { clave } = season();
  let total = 0;
  for (const nivel of rules.niveles) {
    if (nivel.bono <= 0 || nivel.gastoMinimo <= 0 || gastoTemporada < nivel.gastoMinimo) continue;
    if (await addBonusOnce(userId, `rango:${userId}:${clave}:${nivel.clave}`, nivel.bono, `Alcanzaste el rango ${nivel.nombre}`)) total += nivel.bono;
  }
  return total;
}

// ==================== Check-in diario ====================

const DAY_MS = 86_400_000;
const checkinKey = (userId: string, day: string) => `checkin:${userId}:${day}`;

/** Racha de check-in: días seguidos hasta hoy (o hasta ayer, si hoy aún no reclamó). */
export async function streak(userId: string, now = Date.now()) {
  const prefix = checkinKey(userId, "");
  const rows = await getPrisma().pointMovement.findMany({ where: { userId, clave: { startsWith: prefix } }, orderBy: { creadoEn: "desc" }, take: 400, select: { clave: true } });
  const days = new Set(rows.map((r) => (r.clave ?? "").slice(prefix.length)));
  const hoy = limaDate(now);
  const checkInHoy = days.has(hoy);
  let racha = 0;
  for (let at = checkInHoy ? now : now - DAY_MS; days.has(limaDate(at)); at -= DAY_MS) racha++;
  return { racha, checkInHoy, inicioRacha: racha > 0 ? limaDate((checkInHoy ? now : now - DAY_MS) - (racha - 1) * DAY_MS) : null };
}

/** Reclama el check-in de hoy. Una vez por día (hora de Perú); la racha suma si ayer también reclamó. */
export async function checkIn(userId: string, now = Date.now()) {
  const rules = await getRules();
  if (!rules.activo) throw new BadRequestError("El programa de puntos no está disponible por ahora");
  const before = await streak(userId, now);
  if (before.checkInHoy) throw new BadRequestError("Ya reclamaste el check-in de hoy. Vuelve mañana.");
  const dia = before.racha + 1;
  const puntos = checkinReward(rules, dia);
  if (!(await addBonusOnce(userId, checkinKey(userId, limaDate(now)), puntos, `Check-in · día ${dia}`))) {
    throw new BadRequestError("Ya reclamaste el check-in de hoy. Vuelve mañana.");
  }
  // Meta de racha cumplida hoy: su premio, una vez por racha
  const inicio = before.inicioRacha ?? limaDate(now);
  const meta = rules.rachaMetas.find((m) => m.dias === dia);
  const premio = meta && (await addBonusOnce(userId, `racha:${userId}:${inicio}:${meta.dias}`, meta.premio, `Racha de ${meta.dias} días`)) ? meta.premio : 0;
  return { puntos, premioRacha: premio, racha: dia, saldo: await getBalance(userId) };
}

// ==================== Canje por cupones ====================

/** Cambia puntos por un cupón personal de descuento. */
export async function redeemCoupon(userId: string, clave: unknown) {
  const rules = await getRules();
  if (!rules.activo) throw new BadRequestError("El programa de puntos no está disponible por ahora");
  const reward = rules.canjesCupon.find((c) => c.clave === clave);
  if (!reward) throw new NotFoundError("Ese canje ya no está disponible");
  const saldo = await getBalance(userId);
  if (saldo < reward.costo) throw new BadRequestError(`Te faltan ${reward.costo - saldo} ${rules.nombreMoneda} para este canje`);

  const prisma = getPrisma();
  const movement = await addMovement({ userId, tipo: "CANJE", puntos: -reward.costo, descripcion: `Canje · ${reward.nombre}` });
  // Dos canjes a la vez no pueden gastar el mismo saldo
  if ((await getBalance(userId)) < 0) {
    if (movement) await prisma.pointMovement.delete({ where: { id: movement.id } });
    throw new BadRequestError("Tu saldo de puntos cambió. Inténtalo de nuevo.");
  }
  try {
    const coupon = await prisma.coupon.create({
      data: {
        codigo: `ZC-${randomBytes(4).toString("hex").toUpperCase()}`,
        titulo: `S/ ${reward.valor} de descuento`,
        tipo: "MONTO",
        valor: reward.valor,
        minimo: reward.minimo,
        venceEn: new Date(Date.now() + reward.dias * DAY_MS),
        maxUsos: 1,
        origen: `Canje de ${rules.nombreMoneda}`,
        userId,
      },
    });
    return { codigo: coupon.codigo, titulo: coupon.titulo, valor: reward.valor, minimo: reward.minimo, venceEn: coupon.venceEn, saldo: saldo - reward.costo };
  } catch (err) {
    // Sin cupón no hay canje: se devuelven los puntos
    if (movement) await prisma.pointMovement.delete({ where: { id: movement.id } }).catch(() => {});
    throw err;
  }
}

// ==================== Renovación a tiempo ====================

/**
 * Bono por renovar antes del vencimiento: un % extra de los puntos de cada producto del pedido que
 * renueva una suscripción que aún no había vencido cuando se hizo el pedido. Una sola vez por pedido.
 */
async function rewardEarlyRenewal(rules: LoyaltyRules, userId: string, numeroOrden: string, puntosPorSol: number) {
  if (rules.renovacionBonoPct <= 0) return 0;
  const order = await getPrisma().order.findUnique({
    where: { numeroOrden },
    select: { creadoEn: true, items: { where: { renuevaItemId: { not: null } }, select: { cantidad: true, precioUnitario: true, renueva: { select: { credential: { select: { venceEn: true } } } } } } },
  });
  if (!order?.items?.length) return 0;
  const onTime = order.items.filter((i) => {
    const vence = i.renueva?.credential?.venceEn;
    return vence && vence.getTime() >= order.creadoEn.getTime();
  });
  const base = onTime.reduce((sum, i) => sum + pointsFor(Number(i.precioUnitario) * i.cantidad, puntosPorSol), 0);
  const bono = Math.floor((base * rules.renovacionBonoPct) / 100);
  if (bono <= 0) return 0;
  return (await addBonusOnce(userId, `renovacion:${numeroOrden}`, bono, `Bono por renovar a tiempo · pedido ${numeroOrden}`)) ? bono : 0;
}

// ==================== Referidos ====================

const digits = (phone: string | null | undefined) => (phone ?? "").replace(/\D/g, "").slice(-9);

/**
 * Primera compra entregada de una cuenta invitada: premia al invitado y a quien lo invitó, una sola vez.
 * No paga si el invitado usa el mismo WhatsApp que quien lo invitó (autorreferido con otra cuenta),
 * y a quien invita solo hasta `referidosMaxMes` premios por mes. Devuelve los puntos que ganó el invitado.
 */
async function rewardReferral(rules: LoyaltyRules, userId: string, telefono: string | null | undefined) {
  if (rules.bonos.referidor <= 0 && rules.bonos.referido <= 0) return 0;
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { nombre: true, referidoPorId: true, telefonoVerificado: true } });
  const referrerId = user?.referidoPorId;
  if (!user || !referrerId || referrerId === userId) return 0;
  // Ya se resolvió antes (pagado o descartado): la clave del invitado lo marca
  const done = await prisma.pointMovement.findFirst({ where: { clave: { in: [`referido:${userId}`, `referidor:${userId}`] } }, select: { id: true } });
  if (done) return 0;

  const referrer = await prisma.user.findUnique({ where: { id: referrerId }, select: { isActive: true, telefonoVerificado: true } });
  if (!referrer?.isActive) return 0;
  const mine = new Set([digits(telefono), digits(user.telefonoVerificado)].filter((d) => d.length >= 9));
  if (mine.size > 0) {
    const samePhone =
      mine.has(digits(referrer.telefonoVerificado)) ||
      (await prisma.order.findMany({ where: { userId: referrerId, telefono: { not: null } }, select: { telefono: true }, take: 200 })).some((o) => mine.has(digits(o.telefono)));
    if (samePhone) {
      console.warn(`[loyalty] Referido sin premio: ${userId} comparte WhatsApp con quien lo invitó (${referrerId})`);
      return 0;
    }
  }

  const gotInvitee = await addBonusOnce(userId, `referido:${userId}`, rules.bonos.referido, "Bono de bienvenida por invitación");

  // El mes es el de la temporada (hora de Perú), igual que los rangos
  const temporada = season();
  const thisMonth = await prisma.pointMovement.count({ where: { userId: referrerId, clave: { startsWith: "referidor:" }, creadoEn: { gte: temporada.inicio } } });
  if (!rules.referidosMaxMes || thisMonth < rules.referidosMaxMes) {
    const nombre = user.nombre.split(" ")[0] || "Tu invitado";
    const paid = await addReferrerBonus(referrerId, `referidor:${userId}`, rules.bonos.referidor, `Invitaste a ${nombre}`);
    if (paid) {
      await notifyUser(referrerId, {
        tipo: "PEDIDO",
        titulo: `Ganaste ${rules.bonos.referidor} ${rules.nombreMoneda}`,
        mensaje: `${nombre} recibió su primera compra con tu invitación.`,
        href: "/referidos",
      });
      // Metas del mes: premio extra al llegar a cada una, una sola vez por temporada
      for (const meta of rules.referidosMetas) {
        if (thisMonth + 1 < meta.amigos) continue;
        const extra = await addBonusOnce(referrerId, `refmeta:${referrerId}:${temporada.clave}:${meta.amigos}`, meta.premio, `Meta de invitados: ${meta.amigos} amigos este mes`);
        if (extra) {
          await notifyUser(referrerId, { tipo: "PEDIDO", titulo: `Meta cumplida: +${meta.premio} ${rules.nombreMoneda}`, mensaje: `Llegaste a ${meta.amigos} amigos con su primera compra este mes.`, href: "/referidos" });
        }
      }
    }
  }
  return gotInvitee ? rules.bonos.referido : 0;
}

const addReferrerBonus = (referrerId: string, clave: string, puntos: number, descripcion: string) => addBonusOnce(referrerId, clave, puntos, descripcion);

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sin 0/O ni 1/I/L para dictarlo sin errores
const newReferralCode = () => Array.from(randomBytes(8), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");

export const normalizeReferralCode = (value: unknown) => (typeof value === "string" ? value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16) : "");

/** Código de invitación del cliente (se crea la primera vez que lo pide). */
export async function getReferralCode(userId: string) {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { codigoReferido: true } });
  if (!user) throw new NotFoundError("Usuario no encontrado");
  if (user.codigoReferido) return user.codigoReferido;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newReferralCode();
    try {
      await prisma.user.update({ where: { id: userId }, data: { codigoReferido: code } });
      return code;
    } catch (err) {
      if (!isDuplicate(err)) throw err;
    }
  }
  throw new Error("No se pudo generar el código de invitación");
}

/** Quién invitó a una cuenta nueva: el id del dueño del código, o null si el código no existe. */
export async function resolveReferrer(code: unknown) {
  const normalized = normalizeReferralCode(code);
  if (normalized.length < 6) return null;
  const referrer = await getPrisma().user.findUnique({ where: { codigoReferido: normalized }, select: { id: true, isActive: true, rol: true } });
  return referrer && referrer.isActive && referrer.rol === "CLIENTE" ? referrer.id : null;
}

/** "Invita y gana" del cliente: su código y cómo van sus invitados. */
export async function referralSummary(userId: string) {
  const rules = await getRules();
  const prisma = getPrisma();
  const temporada = season();
  const [codigo, invitados, premios, metasPagadas] = await Promise.all([
    getReferralCode(userId),
    prisma.user.findMany({ where: { referidoPorId: userId }, select: { id: true, nombre: true, creadoEn: true }, orderBy: { creadoEn: "desc" }, take: 50 }),
    prisma.pointMovement.findMany({ where: { userId, clave: { startsWith: "referidor:" } }, select: { clave: true, puntos: true, creadoEn: true } }),
    prisma.pointMovement.findMany({ where: { userId, clave: { startsWith: `refmeta:${userId}:` } }, select: { clave: true, puntos: true } }),
  ]);
  const cobradas = new Set(metasPagadas.filter((m) => m.clave?.startsWith(`refmeta:${userId}:${temporada.clave}:`)).map((m) => Number(m.clave?.split(":").pop())));
  const paid = new Map(premios.map((p) => [p.clave?.slice("referidor:".length), p.puntos]));
  return {
    activo: rules.activo && (rules.bonos.referidor > 0 || rules.bonos.referido > 0),
    codigo,
    premioReferidor: rules.bonos.referidor,
    premioReferido: rules.bonos.referido,
    maxMes: rules.referidosMaxMes,
    invitados: invitados.length,
    completados: premios.length,
    puntosGanados: premios.reduce((sum, p) => sum + p.puntos, 0) + metasPagadas.reduce((sum, p) => sum + p.puntos, 0),
    // Invitados premiados en la temporada: lo que cuenta para las metas
    completadosMes: premios.filter((p) => p.creadoEn >= temporada.inicio).length,
    metas: rules.referidosMetas.map((m) => ({ ...m, cobrada: cobradas.has(m.amigos) })),
    // Solo el primer nombre: quien invita no necesita más datos de su invitado
    lista: invitados.map((u) => ({ nombre: u.nombre.split(" ")[0] || "Invitado", desde: u.creadoEn, puntos: paid.get(u.id) ?? 0 })),
  };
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
