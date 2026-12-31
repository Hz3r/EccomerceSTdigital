import { getPrisma } from "../../config/database.js";
import { BadRequestError, NotFoundError } from "../../errors/appError.js";
import { decrypt } from "../../utils/crypto.js";
import { emailConfigured, escapeHtml, sendEmail } from "../../utils/email.js";
import { getRules, levelFor, pointsFor } from "../loyalty/loyalty.rules.js";
import { spendLastYear } from "../loyalty/loyalty.service.js";
import { notifyUser } from "../notifications/notification.service.js";
import * as orderService from "../orders/order.service.js";
import { DAY, daysLeft, renewedExpiry } from "./subscription.dates.js";

// Suscripciones del cliente: cada acceso entregado con fecha de vencimiento. Renovar crea un pedido
// nuevo enlazado al anterior (order_items.renuevaItemId); al entregarlo, la suscripción continúa.

/** Las vencidas hace más tiempo dejan de mostrarse (ya no se pueden "reactivar" con sentido). */
const HIDE_AFTER_DAYS = 60;
const DELIVERED = ["ENVIADO", "COMPLETADO"];

function profileLabel(cipher: string, fallback: string | null) {
  try {
    const datos = JSON.parse(decrypt(cipher)) as { perfil?: string };
    if (datos.perfil) return datos.perfil;
  } catch {
    // dato ilegible: se usa el del plan
  }
  return fallback ?? "";
}

const include = {
  orderItem: {
    include: {
      order: { select: { id: true, numeroOrden: true, status: true, userId: true, nombreCliente: true, email: true, telefono: true, metodoPago: true, creadoEn: true } },
      plan: { include: { product: { include: { category: { select: { id: true, nombre: true, slug: true } }, plans: { where: { isActivo: true }, orderBy: { precio: "asc" as const } } } } } },
      renovaciones: { select: { id: true, order: { select: { numeroOrden: true, status: true } }, credential: { select: { publicadoEn: true } } } },
    },
  },
} as const;

type Row = Awaited<ReturnType<typeof findRows>>[number];

function findRows(where: Record<string, unknown>) {
  return getPrisma().credential.findMany({
    where: { publicadoEn: { not: null }, venceEn: { not: null }, ...where },
    orderBy: { venceEn: "asc" },
    include,
  });
}

const liveRenewals = (row: Row) => row.orderItem.renovaciones.filter((r) => r.order.status !== "CANCELADO");
/** Ya hay una renovación entregada: esa es ahora la suscripción vigente. */
const superseded = (row: Row) => liveRenewals(row).some((r) => DELIVERED.includes(r.order.status) && r.credential?.publicadoEn);
const pendingRenewal = (row: Row) => liveRenewals(row).find((r) => !(DELIVERED.includes(r.order.status) && r.credential?.publicadoEn))?.order.numeroOrden ?? null;

/** Renovaciones seguidas hechas a tiempo que llevan hasta este producto del pedido. */
async function streak(itemId: string) {
  const prisma = getPrisma();
  let count = 0;
  let current: string | null = itemId;
  for (let i = 0; i < 36 && current; i++) {
    const item: { renuevaItemId: string | null; order: { creadoEn: Date }; renueva: { credential: { venceEn: Date | null } | null } | null } | null = await prisma.orderItem.findUnique({
      where: { id: current },
      select: { renuevaItemId: true, order: { select: { creadoEn: true } }, renueva: { select: { credential: { select: { venceEn: true } } } } },
    });
    const vence = item?.renueva?.credential?.venceEn;
    if (!item?.renuevaItemId || !vence || vence.getTime() < item.order.creadoEn.getTime()) break;
    count++;
    current = item.renuevaItemId;
  }
  return count;
}

/** "Mis suscripciones": lo vigente y lo vencido hace poco, de lo más urgente a lo menos. */
export async function mine(userId: string) {
  const rows = (await findRows({ orderItem: { order: { userId, status: { not: "CANCELADO" } } } })).filter((r) => !superseded(r) && daysLeft(r.venceEn!) >= -HIDE_AFTER_DAYS);
  if (rows.length === 0) return [];
  const rules = await getRules();
  const puntosPorSol = rules.activo ? levelFor(rules, await spendLastYear(userId)).nivel.puntosPorSol : 0;

  return Promise.all(
    rows.map(async (row) => {
      const { plan } = row.orderItem;
      const { plans, ...product } = plan.product;
      // El plan contratado siempre aparece, aunque ya no se venda
      const options = plans.some((p) => p.id === plan.id) ? plans : [{ ...plan, product: undefined }, ...plans];
      const dias = daysLeft(row.venceEn!);
      return {
        id: row.orderItem.id,
        productSlug: product.slug,
        product: { ...product, plans: options.map((p) => ({ ...p, precio: Number(p.precio), precioOriginal: p.precioOriginal == null ? null : Number(p.precioOriginal) })) },
        planIndex: options.findIndex((p) => p.id === plan.id),
        perfil: profileLabel(row.datos, plan.perfiles),
        venceEn: row.venceEn,
        diasRestantes: dias,
        racha: await streak(row.orderItem.id),
        numeroOrden: row.orderItem.order.numeroOrden,
        /** Pedido de renovación ya hecho y aún sin entregar */
        renovacion: pendingRenewal(row),
        /** Zcoins que da renovar con cada plan (base + bono por hacerlo a tiempo) */
        opciones: Object.fromEntries(
          options.map((p) => {
            const base = pointsFor(Number(p.precio), puntosPorSol);
            return [p.id, { base, bono: dias >= 0 ? Math.floor((base * rules.renovacionBonoPct) / 100) : 0 }];
          })
        ),
      };
    })
  );
}

/** Renovar: crea el pedido con los datos del pedido original. El cliente pasa directo a pagarlo. */
export async function renew(userId: string, itemId: string, planId: unknown) {
  if (typeof planId !== "string" || !planId) throw new BadRequestError("Elige por cuánto tiempo renovar");
  const [row] = await findRows({ orderItemId: itemId, orderItem: { order: { userId, status: { not: "CANCELADO" } } } });
  if (!row || superseded(row)) throw new NotFoundError("No encontramos esa suscripción");
  const pending = pendingRenewal(row);
  if (pending) throw new BadRequestError(`Ya pediste renovarla (pedido ${pending}). Termina ese pago primero.`);

  const { plan, order } = row.orderItem;
  const target = plan.product.plans.find((p) => p.id === planId) ?? (plan.id === planId && plan.isActivo ? plan : null);
  if (!target) throw new BadRequestError("Ese plan ya no está disponible. Elige otro.");

  const date = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeZone: "America/Lima" });
  const perfil = profileLabel(row.datos, plan.perfiles);
  return orderService.create({
    nombreCliente: order.nombreCliente,
    email: order.email,
    telefono: order.telefono ?? undefined,
    userId,
    metodoPago: order.metodoPago ?? "DIRECTO",
    notas: `Renovación de ${plan.product.nombre}${perfil ? ` (${perfil})` : ""} del pedido ${order.numeroOrden}. Vence el ${date.format(row.venceEn!)}; nueva fecha: ${date.format(renewedExpiry(row.venceEn, target.duracion))}.`,
    items: [{ planId: target.id, cantidad: 1, renuevaItemId: row.orderItem.id }],
  });
}

// ==================== Avisos de vencimiento ====================

const storeUrl = () => (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");
/** Avisos a 7 y 3 días y el último día. Devuelve el tramo que toca, o null si aún falta. */
export const reminderStep = (dias: number) => (dias < 0 || dias > 7 ? null : dias === 0 ? 0 : dias <= 3 ? 3 : 7);

export const reminderText = (producto: string, dias: number) =>
  dias === 0 ? `Tu ${producto} vence hoy` : dias === 1 ? `Tu ${producto} vence mañana` : `Tu ${producto} vence en ${dias} días`;

/** Envía los avisos de vencimiento que tocan (web y correo), una vez por tramo. Devuelve cuántos. */
export async function sendExpiryReminders(now = new Date()) {
  const prisma = getPrisma();
  const rows = await findRows({
    venceEn: { gte: new Date(now.getTime() - DAY), lte: new Date(now.getTime() + 8 * DAY) },
    orderItem: { order: { userId: { not: null }, status: { not: "CANCELADO" } } },
  });
  const rules = await getRules();
  let sent = 0;
  for (const row of rows) {
    const dias = daysLeft(row.venceEn!, now);
    const step = reminderStep(dias);
    if (step === null || (row.avisoVencimiento != null && row.avisoVencimiento <= step)) continue;
    if (superseded(row) || pendingRenewal(row)) continue;
    const { order, plan } = row.orderItem;
    const producto = plan.product.nombre;
    const titulo = reminderText(producto, dias);
    const bono = rules.activo && rules.renovacionBonoPct > 0 ? ` y ganas +${rules.renovacionBonoPct}% de ${rules.nombreMoneda}` : "";
    const mensaje = `Renuévala antes de que venza: conservas tu perfil, no pierdes los días que te quedan${bono}.`;
    // Se marca antes de enviar: si el envío falla no se repite el aviso cada hora
    await prisma.credential.update({ where: { id: row.id }, data: { avisoVencimiento: step } });
    await notifyUser(order.userId!, { tipo: "PEDIDO", titulo, mensaje, href: "/suscripciones", orderId: order.id });
    if (emailConfigured() && order.email) {
      const nombre = order.nombreCliente.split(" ")[0] || order.nombreCliente;
      const url = `${storeUrl()}/suscripciones`;
      await sendEmail({
        to: order.email,
        subject: titulo,
        html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111827">
<h2 style="margin:0 0 4px">${escapeHtml(titulo)}</h2>
<p style="margin:0 0 12px;color:#4b5563">Hola ${escapeHtml(nombre)}. ${escapeHtml(mensaje)}</p>
<p style="margin:16px 0"><a href="${url}" style="background:#16a34a;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:700">Renovar ahora</a></p>
<p style="font-size:12px;color:#6b7280">Recibes este aviso porque tienes una suscripción activa en ZERG.</p>
</div>`,
        text: `Hola ${nombre}. ${titulo}. ${mensaje}\n\nRenovar: ${url}`,
      }).catch((err: unknown) => console.error("[subscriptions] No se pudo enviar el aviso por correo:", (err as Error).message));
    }
    sent++;
  }
  return sent;
}
