import { createHash } from "crypto";
import { stat } from "fs/promises";
import { Prisma } from "@prisma/client";
import { getPrisma } from "../../config/database.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../errors/appError.js";
import { emit } from "../../realtime/events.js";
import { encrypt } from "../../utils/crypto.js";
import { avisarAccesosListos } from "../credentials/aviso.js";
import { parseClave, parseDatos, parseTitulo, parseVence, readDatos } from "../credentials/credential.service.js";
import { esDePrueba } from "../payments/payment.service.js";
import { proofPath } from "../payments/payment.storage.js";

// Lo que Zerg lee y pone en la tienda. Cada respuesta se arma campo por campo: nunca se copia una fila de la base,
// para que no salgan contraseñas, PIN, enlaces, indicaciones ni el correo del cliente.
export interface PedidoBot {
  id: string;
  numeroOrden: string;
  estado: "PENDIENTE" | "ENVIADO" | "COMPLETADO" | "CANCELADO";
  nombre: string;
  telefono: string | null;
  total: number;
  compradorId: string | null;
  creadoEn: string;
  actualizado: string;
  pagado: boolean;
  /** Del más nuevo al más viejo. */
  pagos: {
    id: string;
    metodo: "DIRECTO" | "IZIPAY" | "BINANCE_PAY";
    estado: "PENDIENTE" | "EN_REVISION" | "PAGADO" | "RECHAZADO";
    monto: number;
    medio: string | null;
    referencia: string | null;
    tieneComprobante: boolean;
    /** Cambia cuando el cliente sube otra captura sobre el mismo pago; null sin captura. */
    comprobanteId: string | null;
    dePrueba: boolean | null;
    actualizado: string;
  }[];
  productos: {
    id: string;
    slug: string;
    nombre: string;
    plan: string;
    duracion: string;
    perfiles: string | null;
    notaCantidad: string | null;
    cantidad: number;
    precio: number;
    accesos: {
      id: string;
      clave: string;
      titulo: string | null;
      origen: "PANEL" | "ZERG";
      usuario: string | null;
      venceEn: string | null;
      publicado: boolean;
      enviadoPorWhatsapp: boolean;
    }[];
  }[];
}

const MAX_IDS = 100;
const RECIENTES_MS = 48 * 60 * 60 * 1000;

const pedidoSelect = {
  id: true,
  numeroOrden: true,
  status: true,
  nombreCliente: true,
  telefono: true,
  total: true,
  userId: true,
  creadoEn: true,
  actualizado: true,
  payments: {
    orderBy: { creadoEn: "desc" },
    select: { id: true, metodo: true, estado: true, monto: true, referencia: true, comprobante: true, detalle: true, actualizado: true },
  },
  items: {
    orderBy: { creadoEn: "asc" },
    select: {
      id: true,
      cantidad: true,
      precioUnitario: true,
      plan: { select: { nombre: true, duracion: true, perfiles: true, product: { select: { nombre: true, slug: true, notaCantidad: true } } } },
      credentials: {
        orderBy: { creadoEn: "asc" },
        select: { id: true, clave: true, titulo: true, origen: true, datos: true, venceEn: true, publicadoEn: true, enviadoWhatsappEn: true },
      },
    },
  },
} as const;

/** Pagado = alguno de sus pagos está PAGADO (el último puede ser otro intento) y el pedido no está cancelado. */
export const pedidoPagado = (o: { status: string; payments: { estado: string }[] }) =>
  o.status !== "CANCELADO" && o.payments.some((p) => p.estado === "PAGADO");

function parseIds(value: unknown) {
  const ids = [value]
    .flat()
    .flatMap((v) => (typeof v === "string" ? v.split(",") : []))
    .map((id) => id.trim())
    .filter(Boolean);
  if (ids.length > MAX_IDS) throw new BadRequestError(`Máximo ${MAX_IDS} pedidos por consulta`);
  return ids;
}

// Una huella del nombre del archivo: distingue las capturas sin revelar el nombre, que es interno.
const comprobanteId = (archivo: string | null) => (archivo ? createHash("sha256").update(archivo).digest("hex").slice(0, 16) : null);

// El medio (Yape, Plin, transferencia) solo lo elige el cliente en el pago directo.
function medioDe(p: { metodo: string; detalle: unknown }) {
  if (p.metodo !== "DIRECTO") return null;
  const medio = (p.detalle as { medio?: unknown } | null)?.medio;
  return typeof medio === "string" ? medio : null;
}

/**
 * Los pedidos con pago en revisión o pagado que cambiaron en las últimas 48 horas,
 * más los que Zerg pida por id (en cualquier estado).
 */
export async function orders(idsInput: unknown): Promise<PedidoBot[]> {
  const ids = parseIds(idsInput);
  const desde = new Date(Date.now() - RECIENTES_MS);
  const rows = await getPrisma().order.findMany({
    where: {
      OR: [
        ...(ids.length > 0 ? [{ id: { in: ids } }] : []),
        {
          payments: { some: { estado: { in: ["EN_REVISION", "PAGADO"] } } },
          OR: [{ actualizado: { gte: desde } }, { payments: { some: { actualizado: { gte: desde } } } }],
        },
      ],
    },
    select: pedidoSelect,
    orderBy: { creadoEn: "asc" },
  });

  return rows.map((o) => ({
    id: o.id,
    numeroOrden: o.numeroOrden,
    estado: o.status,
    nombre: o.nombreCliente,
    telefono: o.telefono,
    total: Number(o.total),
    compradorId: o.userId,
    creadoEn: o.creadoEn.toISOString(),
    actualizado: o.actualizado.toISOString(),
    pagado: pedidoPagado(o),
    pagos: o.payments.map((p) => ({
      id: p.id,
      metodo: p.metodo,
      estado: p.estado,
      monto: Number(p.monto),
      medio: medioDe(p),
      referencia: p.referencia,
      tieneComprobante: Boolean(p.comprobante),
      comprobanteId: comprobanteId(p.comprobante),
      dePrueba: esDePrueba(p),
      actualizado: p.actualizado.toISOString(),
    })),
    productos: o.items.map((item) => ({
      id: item.id,
      slug: item.plan.product.slug,
      nombre: item.plan.product.nombre,
      plan: item.plan.nombre,
      duracion: item.plan.duracion,
      perfiles: item.plan.perfiles,
      notaCantidad: item.plan.product.notaCantidad,
      cantidad: item.cantidad,
      precio: Number(item.precioUnitario),
      accesos: item.credentials.map((c) => ({
        id: c.id,
        clave: c.clave,
        titulo: c.titulo,
        origen: c.origen as "PANEL" | "ZERG",
        usuario: readDatos(c.datos)?.usuario ?? null,
        venceEn: c.venceEn?.toISOString() ?? null,
        publicado: Boolean(c.publicadoEn),
        enviadoPorWhatsapp: Boolean(c.enviadoWhatsappEn),
      })),
    })),
  }));
}

/** Ruta del archivo de la captura de un pago. */
export async function proof(paymentId: string) {
  const payment = await getPrisma().payment.findUnique({ where: { id: paymentId }, select: { comprobante: true } });
  if (!payment?.comprobante) throw new NotFoundError("Este pago no tiene comprobante");
  const file = proofPath(payment.comprobante);
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) throw new NotFoundError("No se encontró el archivo del comprobante");
  return file;
}

const sinPagar = () => new ConflictError("El pedido no está pagado o está cancelado", { motivo: "SIN_PAGAR" });

function parseVistos(value: unknown) {
  if (!Array.isArray(value) || !value.every((id) => typeof id === "string")) throw new BadRequestError("`vistos` debe ser una lista de ids");
  return value as string[];
}

/**
 * Zerg pone un acceso y queda publicado en el acto. Nunca pisa al panel: si ahí hay uno que Zerg no miró
 * (aunque sea borrador), o el de esta clave es del panel, no guarda nada.
 */
export async function ponerAcceso(itemId: string, clave: string, input: Record<string, unknown>) {
  parseClave(clave);
  const vistos = parseVistos(input.vistos);
  const venceEn = parseVence(input.venceEn);
  if (!venceEn) throw new BadRequestError("Falta la fecha de vencimiento");
  const datos = parseDatos(input.datos);
  // Zerg entrega cuentas: sin usuario o sin contraseña no hay acceso (el panel puede guardar otras cosas)
  if (!datos.usuario || !datos.contrasena) throw new BadRequestError("Faltan el usuario o la contraseña");
  const data = {
    datos: encrypt(JSON.stringify(datos)),
    venceEn,
    titulo: parseTitulo(input.titulo),
    origen: "ZERG",
    publicadoEn: new Date(),
  };
  const delPanel = () => new ConflictError("El panel ya puso un acceso en este producto", { motivo: "PANEL" });

  const id = await getPrisma().$transaction(async (tx) => {
    // Con el producto bloqueado, un acceso nuevo (del panel o de Zerg) espera a que esto termine
    await tx.$queryRaw`SELECT id FROM order_items WHERE id = ${itemId} FOR UPDATE`;
    const item = await tx.orderItem.findUnique({
      where: { id: itemId },
      select: {
        orderId: true,
        order: { select: { status: true, payments: { select: { estado: true } } } },
        credentials: { select: { id: true, clave: true, origen: true } },
      },
    });
    if (!item) throw new NotFoundError("Producto del pedido no encontrado");
    if (!pedidoPagado(item.order)) throw sinPagar();
    if (item.credentials.some((c) => c.origen === "PANEL" && (c.clave === clave || !vistos.includes(c.id)))) throw delPanel();

    // El panel no espera para cambiar uno que ya existe: solo se escribe si sigue siendo de Zerg
    const { count } = await tx.credential.updateMany({ where: { orderItemId: itemId, clave, origen: "ZERG" }, data });
    if (count > 0) return item.credentials.find((c) => c.clave === clave)!.id;

    const nuevo = await tx.credential.create({ data: { orderItemId: itemId, clave, ...data } }).catch((err: unknown) => {
      // La clave ya existe y no es de Zerg
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw delPanel();
      throw err;
    });
    // Llegó algo más: el aviso de "ya está todo" vuelve a quedar pendiente
    await tx.order.updateMany({ where: { id: item.orderId }, data: { accesosAvisadosEn: null } });
    return nuevo.id;
  });
  emit("orders");
  return { id, clave, publicado: true };
}

/** Da el pedido por entregado y avisa al cliente, una sola vez. */
export async function completar(orderId: string) {
  const prisma = getPrisma();
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      numeroOrden: true,
      userId: true,
      status: true,
      payments: { select: { estado: true } },
      items: { select: { credentials: { select: { publicadoEn: true } } } },
    },
  });
  if (!order) throw new NotFoundError("Orden no encontrada");
  if (!pedidoPagado(order)) throw sinPagar();
  if (!order.items.some((i) => i.credentials.some((c) => c.publicadoEn))) throw new BadRequestError("El pedido no tiene accesos publicados");

  // Solo desde Pendiente: nunca baja uno que Jair ya marcó Completado
  await prisma.order.updateMany({ where: { id: order.id, status: "PENDIENTE" }, data: { status: "ENVIADO" } });
  emit("orders");

  // Candado del aviso: solo quien lo toma avisa
  const ahora = new Date();
  const { count } = await prisma.order.updateMany({ where: { id: order.id, accesosAvisadosEn: null }, data: { accesosAvisadosEn: ahora } });
  if (count !== 1) return { avisado: false };
  try {
    await avisarAccesosListos(order);
  } catch (err) {
    // Se suelta el candado para que el reintento de Zerg sí avise
    await prisma.order
      .updateMany({ where: { id: order.id, accesosAvisadosEn: ahora }, data: { accesosAvisadosEn: null } })
      // Solo el id: si esto también falla, el error que sale sigue siendo el del aviso
      .catch(() => console.error(`[bot] No se pudo soltar el candado del aviso del pedido ${order.id}`));
    throw err;
  }
  // Sin cuenta en la tienda no hay a quién avisar
  return { avisado: Boolean(order.userId) };
}
