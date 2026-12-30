import { stat } from "fs/promises";
import { getPrisma } from "../../config/database.js";
import { BadRequestError, NotFoundError } from "../../errors/appError.js";
import { readDatos } from "../credentials/credential.service.js";
import { esDePrueba } from "../payments/payment.service.js";
import { proofPath } from "../payments/payment.storage.js";

// Lo que Zerg lee de la tienda. Cada respuesta se arma campo por campo: nunca se copia una fila de la base,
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
