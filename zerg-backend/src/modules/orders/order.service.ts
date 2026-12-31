import { offersByPlan, packsForOrder } from "../offers/offer.service.js";
import { getPrisma } from "../../config/database.js";
import { unlink } from "fs/promises";
import { NotFoundError, BadRequestError, ConflictError } from "../../errors/appError.js";
import { emit } from "../../realtime/events.js";
import { proofPath } from "../payments/payment.storage.js";
import { notifyAdmins, notifyUser } from "../notifications/notification.service.js";
import type { TokenPayload } from "../../utils/token.js";
import type { MetodoPago } from "@prisma/client";
import { assertAvailable, createPending } from "../payments/payment.service.js";
import { DISPOSABLE_MESSAGE, isDisposableEmail } from "../../utils/disposableEmail.js";
import { unpaidOrderHours } from "../../config/security.js";
import { releaseRedeem, reserveRedeem, syncOrderPointsSafe } from "../loyalty/loyalty.service.js";
import { applyToOrder, overused } from "../coupons/coupon.service.js";

const MAX_ITEMS = 50;
const MAX_QUANTITY = 100;
const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

// Último intento de pago de cada orden (estado, método y referencia; nunca el archivo del comprobante).
const latestPayment = {
  select: { id: true, metodo: true, estado: true, monto: true, referencia: true, motivoRechazo: true, comprobante: true, detalle: true, actualizado: true },
  orderBy: { creadoEn: "desc" as const },
  take: 1,
};

// Hacia fuera solo se indica si hay comprobante (el archivo es privado y se pide por /payments/:id/proof).
// Del detalle del proveedor solo sale el medio que eligió el cliente en el pago directo (Yape, Plin…).
function withPublicPayment<T extends { payments?: { comprobante: string | null; detalle: unknown }[] }>(order: T) {
  const { payments, ...rest } = order;
  const last = payments?.[0];
  if (!last) return { ...rest, payment: null };
  const { comprobante, detalle, ...payment } = last;
  const medio = (detalle as { medio?: unknown } | null)?.medio;
  return { ...rest, payment: { ...payment, medio: typeof medio === "string" ? medio : null, tieneComprobante: Boolean(comprobante) } };
}

const money = (value: unknown) => `S/ ${Number(value).toFixed(2)}`;

// Detalle de los ítems con el producto, para el admin y para "Mis pedidos" del cliente.
const itemsWithProduct = {
  include: {
    plan: {
      select: {
        id: true,
        nombre: true,
        precio: true,
        duracion: true,
        perfiles: true,
        product: { select: { nombre: true, slug: true, imagenUrl: true } },
      },
    },
  },
} as const;

// Lo que ve el cliente sobre el avance de su pedido.
const STATUS_COPY: Record<string, { titulo: string; mensaje: (numero: string) => string }> = {
  PENDIENTE: { titulo: "Pedido en revisión", mensaje: (n) => `Tu pedido ${n} volvió a estado pendiente.` },
  ENVIADO: { titulo: "Pedido enviado", mensaje: (n) => `Enviamos los accesos de tu pedido ${n}. Míralos en "Mis accesos".` },
  COMPLETADO: { titulo: "Pedido completado", mensaje: (n) => `Tu pedido ${n} está completado. ¡Gracias por tu compra!` },
  CANCELADO: { titulo: "Pedido cancelado", mensaje: (n) => `Tu pedido ${n} fue cancelado. Escríbenos si tienes dudas.` },
};

export const getAll = async () => {
  const orders = await getPrisma().order.findMany({
    include: {
      items: {
        include: {
          plan: {
            select: { id: true, nombre: true, precio: true, duracion: true, product: { select: { nombre: true, slug: true } } },
          },
        },
      },
      user: {
        select: { id: true, nombre: true, email: true },
      },
      payments: latestPayment,
    },
    orderBy: { creadoEn: "desc" },
  });
  return orders.map(withPublicPayment);
};

// Pedidos del cliente que inició sesión (más recientes primero).
export const getMine = async (userId: string) => {
  const orders = await getPrisma().order.findMany({
    where: { userId },
    include: { items: itemsWithProduct, payments: latestPayment },
    orderBy: { creadoEn: "desc" },
  });
  return orders.map(withPublicPayment);
};

// Un admin ve cualquier orden; un cliente solo las suyas (las ajenas responden "no encontrada").
export const getById = async (id: string, viewer?: TokenPayload) => {
  const order = await getPrisma().order.findUnique({
    where: { id },
    include: {
      items: itemsWithProduct,
      user: {
        select: { id: true, nombre: true, email: true },
      },
    },
  });

  if (!order || (viewer && viewer.rol !== "ADMIN" && order.userId !== viewer.userId)) {
    throw new NotFoundError("Orden no encontrada");
  }

  return order;
};

/** WhatsApp obligatorio: 9 a 15 dígitos (ej. 987 654 321 o +51 987 654 321). Devuelve el número limpio. */
export function normalizePhone(value: unknown) {
  const raw = typeof value === "string" ? value.trim() : "";
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) {
    throw new BadRequestError("Escribe tu número de WhatsApp (ej. 987 654 321): ahí te enviamos tus accesos");
  }
  return raw.startsWith("+") ? `+${digits}` : digits;
}

// ==================== Una orden sin pagar por cuenta ====================
// Una orden está "sin pagar" mientras siga pendiente y su pago no esté en revisión ni pagado
// (sin comprobante, o con el comprobante rechazado). Para el cliente funciona como un carrito
// reservado: puede pagarla o cancelarla (sus productos vuelven al carrito), pero no crear otra.
const unpaidWhere = (userId: string) => ({
  userId,
  status: "PENDIENTE" as const,
  // Con un intento de pago registrado: las órdenes antiguas sin pagos (antes del módulo de pagos) no se tocan
  payments: { some: {}, none: { estado: { in: ["EN_REVISION" as const, "PAGADO" as const] } } },
});

/** La orden sin pagar del cliente (con lo necesario para devolverla al carrito), o null. */
export const getUnpaid = async (userId: string) => {
  const order = await getPrisma().order.findFirst({
    where: unpaidWhere(userId),
    include: { items: itemsWithProduct, payments: latestPayment },
    orderBy: { creadoEn: "desc" },
  });
  return order ? withPublicPayment(order) : null;
};

/**
 * El cliente cancela su orden sin pagar: se elimina (el admin nunca la ve como pendiente) y
 * devuelve sus productos para que la tienda los regrese al carrito.
 */
export const cancelUnpaid = async (userId: string, numeroOrden: string) => {
  const order = await getPrisma().order.findFirst({
    where: { numeroOrden, userId },
    include: { items: { select: { planId: true, cantidad: true } }, payments: { select: { estado: true, comprobante: true } } },
  });
  if (!order) throw new NotFoundError("Orden no encontrada");
  const settled =
    order.status !== "PENDIENTE" || order.payments.length === 0 || order.payments.some((p) => p.estado === "EN_REVISION" || p.estado === "PAGADO");
  if (settled) {
    throw new ConflictError("Este pedido ya tiene un pago en revisión o confirmado: escríbenos si necesitas cancelarlo");
  }

  await deleteUnpaid(order);
  return { numeroOrden, items: order.items };
};

/** Borra una orden sin pagar con sus ítems y el comprobante rechazado (si lo hay). */
async function deleteUnpaid(order: { id: string; numeroOrden: string; userId: string | null; status: string; total: unknown; payments: { comprobante: string | null }[] }) {
  // Los ítems no se borran en cascada con la orden: primero ellos (los pagos sí caen solos)
  await getPrisma().$transaction([
    getPrisma().orderItem.deleteMany({ where: { orderId: order.id } }),
    getPrisma().order.delete({ where: { id: order.id } }),
  ]);
  // Un comprobante rechazado ya no sirve: se borra el archivo privado
  for (const p of order.payments) if (p.comprobante) await unlink(proofPath(p.comprobante)).catch(() => {});
  // Los puntos canjeados en un pedido que ya no existe vuelven al cliente
  await syncOrderPointsSafe(order, { removed: true });
  emit("orders", "deleted");
}

/**
 * Caducidad: borra los pedidos que llevan más de ORDER_UNPAID_HOURS horas sin pagar y sin movimiento
 * en su pago (ni comprobante en revisión ni pago confirmado). Evita que los pedidos falsos se acumulen.
 */
export const expireUnpaidOrders = async (now = Date.now()) => {
  const hours = unpaidOrderHours();
  if (hours <= 0) return 0;
  const cutoff = new Date(now - hours * 60 * 60 * 1000);
  const orders = await getPrisma().order.findMany({
    where: {
      status: "PENDIENTE",
      creadoEn: { lt: cutoff },
      payments: {
        some: {},
        none: { OR: [{ estado: { in: ["EN_REVISION", "PAGADO"] } }, { actualizado: { gte: cutoff } }] },
      },
    },
    select: { id: true, numeroOrden: true, userId: true, status: true, total: true, payments: { select: { comprobante: true } } },
    take: 500,
  });
  for (const order of orders) {
    await deleteUnpaid(order).catch((err: unknown) => console.error(`[orders] No se pudo caducar ${order.numeroOrden}:`, (err as Error).message));
  }
  return orders.length;
};

export const create = async (data: {
  nombreCliente: string;
  /** Opcional en el checkout: si viene vacío se usa el correo de la cuenta (`accountEmail`). */
  email?: string;
  accountEmail?: string;
  telefono?: string;
  whatsappLink?: string;
  notas?: string;
  userId?: string;
  metodoPago?: MetodoPago;
  /** Puntos que el cliente quiere canjear como descuento */
  puntos?: number;
  /** Código de cupón */
  cupon?: string;
  /** `renuevaItemId` solo lo pone el módulo de suscripciones (ya validado): nunca llega del cliente */
  items: { planId: string; cantidad: number; renuevaItemId?: string }[];
}) => {
  if (!Array.isArray(data.items) || data.items.length === 0) {
    throw new BadRequestError("La orden debe tener al menos un item");
  }
  if (data.items.length > MAX_ITEMS) throw new BadRequestError(`Un pedido admite hasta ${MAX_ITEMS} productos distintos`);
  for (const item of data.items) {
    if (!item || typeof item.planId !== "string" || !Number.isInteger(item.cantidad) || item.cantidad < 1 || item.cantidad > MAX_QUANTITY) {
      throw new BadRequestError(`Cada producto necesita una cantidad entre 1 y ${MAX_QUANTITY}`);
    }
  }
  const nombreCliente = text(data.nombreCliente, 120);
  if (nombreCliente.length < 2) throw new BadRequestError("Escribe tu nombre completo");
  const telefono = normalizePhone(data.telefono);
  const email = (typeof data.email === "string" && data.email.trim()) || data.accountEmail?.trim() || "";
  if (!email) throw new BadRequestError("Falta el correo de la cuenta");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new BadRequestError("El correo no es válido");
  if (isDisposableEmail(email)) throw new BadRequestError(DISPOSABLE_MESSAGE);
  const metodoPago = data.metodoPago ?? "DIRECTO";
  await assertAvailable(metodoPago);

  // Una sola orden sin pagar por cuenta: primero se paga o se cancela la anterior.
  if (data.userId) {
    const unpaid = await getPrisma().order.findFirst({ where: unpaidWhere(data.userId), select: { numeroOrden: true, total: true } });
    if (unpaid) {
      const error = new ConflictError(`Ya tienes un pedido sin pagar (${unpaid.numeroOrden}). Págalo o cancélalo para hacer uno nuevo.`);
      error.data = { code: "PENDING_ORDER", numeroOrden: unpaid.numeroOrden, total: Number(unpaid.total) };
      throw error;
    }
  }

  let total = 0;
  const orderItems = [];
  // Ofertas vigentes de los planes del pedido: el precio lo decide el servidor
  const offers = await offersByPlan(data.items.map((i) => i.planId));

  for (const item of data.items) {
    const plan = await getPrisma().plan.findUnique({
      where: { id: item.planId },
      include: { product: { select: { nombre: true, disponible: true, stock: true } } },
    });

    if (!plan) {
      throw new NotFoundError(`Plan no encontrado: ${item.planId}`);
    }

    if (!plan.isActivo) {
      throw new BadRequestError(`Plan inactivo: ${plan.nombre}`);
    }

    // Disponibilidad del producto (se marca en el admin): agotado o sin unidades suficientes.
    const product = plan.product;
    if (product && (!product.disponible || product.stock === 0)) {
      throw new BadRequestError(`${product.nombre} está agotado por ahora`);
    }
    if (product?.stock != null && item.cantidad > product.stock) {
      throw new BadRequestError(`Solo quedan ${product.stock} disponibles de ${product.nombre}`);
    }

    const offer = offers.get(item.planId);
    if (offer && offer.vendidas + item.cantidad > offer.unidades) {
      const left = offer.unidades - offer.vendidas;
      throw new BadRequestError(`Solo ${left === 1 ? "queda 1 unidad" : `quedan ${left} unidades`} en oferta de ${product?.nombre ?? plan.nombre}. Baja la cantidad para continuar.`);
    }
    const precioUnitario = offer ? offer.precio : Number(plan.precio);
    total += precioUnitario * item.cantidad;

    orderItems.push({
      planId: item.planId,
      cantidad: item.cantidad,
      precioUnitario,
      ...(offer ? { offerId: offer.id } : {}),
      ...(item.renuevaItemId ? { renuevaItemId: item.renuevaItemId } : {}),
    });
  }

  const numeroOrden = `ORD-${Date.now()}`;

  // Packs: si el pedido trae todos los planes de un pack, ese grupo cuesta el precio del pack
  const packs = await packsForOrder(orderItems.map((i) => ({ planId: i.planId, cantidad: i.cantidad, precioUnitario: i.precioUnitario })));
  total = Math.round((total - packs.descuento) * 100) / 100;

  // Cupón: se descuenta primero; los puntos se canjean sobre lo que queda
  const cupon = await applyToOrder(data.userId, data.cupon, total);
  total = Math.round((total - cupon.descuento) * 100) / 100;

  // Canje de puntos: se reservan antes de crear la orden y se liberan si la orden no llega a crearse
  const canje = data.userId ? await reserveRedeem(data.userId, numeroOrden, total, data.puntos) : { puntos: 0, descuento: 0 };
  total = Math.round((total - canje.descuento) * 100) / 100;

  const order = await getPrisma().order.create({
    data: {
      numeroOrden,
      puntosUsados: canje.puntos,
      descuentoPuntos: canje.descuento,
      ...(packs.descuento > 0 ? { descuentoPacks: packs.descuento, packs: packs.packs.map((p) => (p.veces > 1 ? `${p.nombre} ×${p.veces}` : p.nombre)).join(", ").slice(0, 300) } : {}),
      ...(cupon.couponId ? { couponId: cupon.couponId, cuponCodigo: cupon.cuponCodigo, descuentoCupon: cupon.descuento } : {}),
      nombreCliente,
      email,
      telefono,
      whatsappLink: text(data.whatsappLink, 300) || undefined,
      notas: text(data.notas, 1000) || undefined,
      userId: data.userId,
      metodoPago,
      total,
      items: {
        create: orderItems,
      },
    },
    include: {
      items: {
        include: {
          plan: { select: { id: true, nombre: true, precio: true } },
        },
      },
    },
  }).catch(async (err: unknown) => {
    if (canje.puntos > 0) await releaseRedeem(numeroOrden).catch(() => {});
    throw err;
  });

  // Dos pedidos simultáneos con el mismo cupón: el segundo se deshace
  if (cupon.couponId && data.userId && (await overused(cupon.couponId, data.userId))) {
    await getPrisma().orderItem.deleteMany({ where: { orderId: order.id } });
    await getPrisma().order.delete({ where: { id: order.id } });
    if (canje.puntos > 0) await releaseRedeem(numeroOrden).catch(() => {});
    throw new BadRequestError("Ese cupón ya no está disponible. Quítalo e inténtalo de nuevo.");
  }

  await createPending(order.id, metodoPago, order.total);
  // Sin avisos al crearla: una orden sin pagar es solo una reserva del cliente. El admin recibe el
  // aviso cuando llega el comprobante o se confirma el pago (ver payments).

  return order;
};

export const updateStatus = async (
  id: string,
  status: "PENDIENTE" | "ENVIADO" | "COMPLETADO" | "CANCELADO"
) => {
  const order = await getPrisma().order.findUnique({ where: { id } });

  if (!order) {
    throw new NotFoundError("Orden no encontrada");
  }

  const updated = await getPrisma().order.update({
    where: { id },
    data: { status },
    include: {
      items: true,
    },
  });

  if (order.status !== status) {
    // Puntos: se ganan al entregar el pedido y se devuelven/revierten si se cancela
    await syncOrderPointsSafe(updated);
    const copy = STATUS_COPY[status];
    if (order.userId && copy) {
      await notifyUser(order.userId, {
        tipo: "PEDIDO",
        titulo: copy.titulo,
        mensaje: copy.mensaje(order.numeroOrden),
        href: `/account?orden=${order.numeroOrden}`,
        orderId: order.id,
      });
    }
    if (status === "COMPLETADO") {
      await notifyAdmins({
        tipo: "VENTA",
        titulo: "Venta completada",
        mensaje: `${order.numeroOrden} · ${order.nombreCliente} · ${money(order.total)}`,
        href: `/orders?q=${order.numeroOrden}`,
        orderId: order.id,
      });
    }
  }

  return updated;
};

export const remove = async (id: string) => {
  const order = await getPrisma().order.findUnique({ where: { id } });

  if (!order) {
    throw new NotFoundError("Orden no encontrada");
  }

  await getPrisma().orderItem.deleteMany({ where: { orderId: id } });
  await getPrisma().order.delete({ where: { id } });
  await syncOrderPointsSafe(order, { removed: true });

  return { message: "Orden eliminada exitosamente" };
};
