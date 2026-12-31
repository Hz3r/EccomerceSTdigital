import { Prisma } from "@prisma/client";
import { getPrisma } from "../../config/database.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../errors/appError.js";
import { emit } from "../../realtime/events.js";
import { decrypt, encrypt } from "../../utils/crypto.js";
import { emailConfigured, escapeHtml, sendEmail } from "../../utils/email.js";
import { whatsappConfig } from "../whatsapp/whatsapp.client.js";
import * as whatsappService from "../whatsapp/whatsapp.service.js";
import { avisarAccesosListos } from "./aviso.js";

// Datos de acceso que el admin entrega por cada producto del pedido. Se guardan cifrados.
export const CAMPOS = [
  { key: "usuario", label: "Usuario / correo" },
  { key: "contrasena", label: "Contraseña" },
  { key: "perfil", label: "Perfil" },
  { key: "pin", label: "PIN" },
  { key: "enlace", label: "Enlace" },
  { key: "notas", label: "Indicaciones" },
] as const;

type Campo = (typeof CAMPOS)[number]["key"];
export type CredentialData = Partial<Record<Campo, string>>;

export const CANALES = ["WEB", "EMAIL", "WHATSAPP"] as const;
export type Canal = (typeof CANALES)[number];

// Un producto puede llevar varios accesos (un combo: uno por cuenta). Cada uno se distingue por su clave.
export const CLAVE_PRINCIPAL = "principal";
type Origen = "PANEL" | "ZERG";

const MAX_FIELD = 300;
const MAX_NOTES = 1000;
const MAX_TITULO = 80;

export function parseClave(clave: string) {
  if (!/^[a-z0-9-]{1,40}$/.test(clave)) throw new BadRequestError("Clave de acceso no válida");
  return clave;
}

// Sin el campo no se toca el título guardado (el panel anterior no lo manda); vacío lo quita.
export function parseTitulo(value: unknown) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") throw new BadRequestError("Título no es válido");
  const text = value.trim();
  if (text.length > MAX_TITULO) throw new BadRequestError(`Título: máximo ${MAX_TITULO} caracteres`);
  return text || null;
}

export function parseDatos(input: unknown): CredentialData {
  if (!input || typeof input !== "object") throw new BadRequestError("Escribe los datos de acceso");
  const datos: CredentialData = {};
  for (const { key, label } of CAMPOS) {
    const value = (input as Record<string, unknown>)[key];
    if (value == null || value === "") continue;
    if (typeof value !== "string") throw new BadRequestError(`${label} no es válido`);
    const text = value.trim();
    const max = key === "notas" ? MAX_NOTES : MAX_FIELD;
    if (text.length > max) throw new BadRequestError(`${label}: máximo ${max} caracteres`);
    if (text) datos[key] = text;
  }
  if (Object.keys(datos).length === 0) throw new BadRequestError("Completa al menos un dato de acceso");
  return datos;
}

export function parseVence(value: unknown) {
  if (value == null || value === "") return null;
  const text = String(value);
  // Una fecha sin hora sería medianoche de Londres, el día anterior en Perú: se guarda a mediodía de Lima.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T12:00:00-05:00` : text);
  if (Number.isNaN(date.getTime())) throw new BadRequestError("Fecha de vencimiento no válida");
  return date;
}

// Un dato que no se pueda descifrar (clave cambiada) no rompe la página: se muestra como no disponible.
export function readDatos(cipher: string): CredentialData | null {
  try {
    return JSON.parse(decrypt(cipher)) as CredentialData;
  } catch (err) {
    console.error("[credentials] No se pudo descifrar una credencial:", (err as Error).message);
    return null;
  }
}

const itemInclude = {
  plan: { select: { nombre: true, duracion: true, perfiles: true, product: { select: { nombre: true, slug: true, imagenUrl: true } } } },
  credentials: { orderBy: { creadoEn: "asc" } },
} as const;

type CredentialRow = {
  id: string;
  clave: string;
  titulo: string | null;
  origen: string;
  datos: string;
  venceEn: Date | null;
  publicadoEn: Date | null;
  enviadoCorreoEn: Date | null;
  enviadoWhatsappEn: Date | null;
  vistoEn: Date | null;
  actualizado: Date;
};

const present = (c: CredentialRow) => ({
  id: c.id,
  clave: c.clave,
  titulo: c.titulo,
  origen: c.origen as Origen,
  datos: readDatos(c.datos),
  venceEn: c.venceEn,
  publicadoEn: c.publicadoEn,
  enviadoCorreoEn: c.enviadoCorreoEn,
  enviadoWhatsappEn: c.enviadoWhatsappEn,
  vistoEn: c.vistoEn,
  actualizado: c.actualizado,
});

// ==================== Admin ====================

async function findOrder(orderId: string) {
  const order = await getPrisma().order.findUnique({ where: { id: orderId }, include: { items: { include: itemInclude } } });
  if (!order) throw new NotFoundError("Orden no encontrada");
  return order;
}

/** Productos del pedido con sus credenciales y los canales disponibles para enviarlas. */
export async function getForOrder(orderId: string) {
  const order = await findOrder(orderId);
  return {
    items: order.items.map((item) => ({
      id: item.id,
      cantidad: item.cantidad,
      producto: item.plan.product.nombre,
      plan: item.plan.nombre,
      duracion: item.plan.duracion,
      perfiles: item.plan.perfiles,
      credentials: item.credentials.map(present),
      // El panel anterior solo conoce un acceso por producto: el principal
      credential: item.credentials.filter((c) => c.clave === CLAVE_PRINCIPAL).map(present)[0] ?? null,
    })),
    canales: {
      WEB: { disponible: Boolean(order.userId), motivo: order.userId ? null : "El pedido no está asociado a una cuenta" },
      EMAIL: {
        disponible: emailConfigured() && Boolean(order.email),
        motivo: !emailConfigured() ? "Configura RESEND_API_KEY y EMAIL_FROM en el backend" : order.email ? null : "El pedido no tiene correo",
      },
      WHATSAPP: {
        disponible: Boolean(whatsappConfig()) && Boolean(order.telefono),
        motivo: !whatsappConfig() ? "Conecta WhatsApp Business en Contenido del sitio → WhatsApp" : order.telefono ? null : "El pedido no tiene teléfono",
      },
    },
    destino: { email: order.email, telefono: order.telefono },
  };
}

export async function save(itemId: string, input: Record<string, unknown>, clave: string = CLAVE_PRINCIPAL) {
  parseClave(clave);
  const item = await getPrisma().orderItem.findUnique({ where: { id: itemId }, select: { id: true } });
  if (!item) throw new NotFoundError("Producto del pedido no encontrado");
  // Lo que guarda un admin queda como suyo (PANEL), aunque antes lo haya cargado Zerg
  const origen: Origen = "PANEL";
  const data = { datos: encrypt(JSON.stringify(parseDatos(input.datos))), venceEn: parseVence(input.venceEn), titulo: parseTitulo(input.titulo), origen };
  const nuevo = { orderItemId: itemId, clave, ...data };
  // `nuevo`: el panel no vio ningún acceso con esta clave, así que solo se crea y nunca se pisa lo que haya
  const credential =
    input.nuevo === true
      ? await getPrisma()
          .credential.create({ data: nuevo })
          .catch((err: unknown) => {
            if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
              throw new ConflictError("Zerg acaba de poner un acceso aquí. Actualizamos la lista: revisa y vuelve a guardar");
            }
            throw err;
          })
      : await getPrisma().credential.upsert({ where: { orderItemId_clave: { orderItemId: itemId, clave } }, create: nuevo, update: data });
  emit("orders");
  return present(credential);
}

export async function remove(itemId: string, clave: string = CLAVE_PRINCIPAL) {
  await getPrisma().credential.deleteMany({ where: { orderItemId: itemId, clave: parseClave(clave) } });
  emit("orders");
  return { orderItemId: itemId };
}

const dateFormat = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeZone: "America/Lima" });

interface Delivery {
  titulo: string;
  datos: CredentialData;
  venceEn: Date | null;
}

const lines = (d: Delivery) => [
  ...CAMPOS.filter(({ key }) => d.datos[key]).map(({ key, label }) => `${label}: ${d.datos[key]}`),
  ...(d.venceEn ? [`Vence: ${dateFormat.format(d.venceEn)}`] : []),
];

const accountUrl = () => `${(process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "")}/account?tab=accesos`;

export function buildText(nombre: string, numeroOrden: string, deliveries: Delivery[]) {
  const blocks = deliveries.map((d) => [`*${d.titulo}*`, ...lines(d)].join("\n"));
  return [`Hola ${nombre} 👋`, `Tus accesos del pedido ${numeroOrden}:`, ...blocks, `También los tienes en tu cuenta: ${accountUrl()}`].join("\n\n");
}

export const buildDetail = (deliveries: Delivery[]) => deliveries.map((d) => `${d.titulo}: ${lines(d).join(" / ")}`).join(" | ");

function buildHtml(nombre: string, numeroOrden: string, deliveries: Delivery[]) {
  const cards = deliveries
    .map(
      (d) => `<div style="border:1px solid #e5e7eb;border-radius:12px;padding:16px;margin:12px 0">
  <p style="margin:0 0 8px;font-weight:700;font-size:15px">${escapeHtml(d.titulo)}</p>
  ${lines(d)
    .map((l) => {
      const [label, ...rest] = l.split(": ");
      return `<p style="margin:4px 0;font-size:14px"><span style="color:#6b7280">${escapeHtml(label ?? "")}:</span> <strong style="font-family:monospace">${escapeHtml(rest.join(": "))}</strong></p>`;
    })
    .join("\n  ")}
</div>`
    )
    .join("\n");
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111827">
<h2 style="margin:0 0 4px">¡Tus accesos están listos!</h2>
<p style="margin:0 0 12px;color:#4b5563">Hola ${escapeHtml(nombre)}, estos son los datos de tu pedido <strong>${escapeHtml(numeroOrden)}</strong>.</p>
${cards}
<p style="margin:16px 0"><a href="${accountUrl()}" style="background:#16a34a;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:700">Ver en mi cuenta</a></p>
<p style="font-size:12px;color:#6b7280">No compartas estos datos. Si algo no funciona, responde este correo o escríbenos por WhatsApp.</p>
</div>`;
}

export const parseCanales = (value: unknown): Canal[] => {
  const list = Array.isArray(value) ? value.filter((c): c is Canal => (CANALES as readonly string[]).includes(c)) : [];
  if (list.length === 0) throw new BadRequestError("Elige por dónde enviar los accesos");
  return [...new Set(list)];
};

/**
 * Envía las credenciales guardadas del pedido por los canales elegidos. Cada canal es independiente:
 * si el correo falla, la web y WhatsApp siguen. El pedido pendiente pasa a "Enviado".
 */
export async function send(orderId: string, canalesInput: unknown) {
  const canales = parseCanales(canalesInput);
  const order = await findOrder(orderId);
  const conAccesos = order.items.filter((i) => i.credentials.length > 0);
  if (conAccesos.length === 0) throw new BadRequestError("Primero guarda los datos de acceso de al menos un producto");

  const deliveries: Delivery[] = [];
  for (const item of conAccesos) {
    for (const credential of item.credentials) {
      const datos = readDatos(credential.datos);
      if (!datos) throw new BadRequestError(`No se pudieron leer los accesos de ${item.plan.product.nombre}. Vuelve a guardarlos.`);
      deliveries.push({ titulo: `${item.plan.product.nombre} · ${credential.titulo ?? item.plan.nombre}`, datos, venceEn: credential.venceEn });
    }
  }
  const ids = conAccesos.flatMap((i) => i.credentials.map((c) => c.id));
  const nombre = order.nombreCliente.split(" ")[0] || order.nombreCliente;
  const prisma = getPrisma();

  const results: { canal: Canal; ok: boolean; mensaje: string }[] = [];
  const run = async (canal: Canal, task: () => Promise<string>) => {
    try {
      results.push({ canal, ok: true, mensaje: await task() });
    } catch (err) {
      results.push({ canal, ok: false, mensaje: (err as Error).message });
    }
  };

  for (const canal of canales) {
    if (canal === "WEB") {
      await run("WEB", async () => {
        if (!order.userId) throw new BadRequestError("El pedido no está asociado a una cuenta");
        await prisma.credential.updateMany({ where: { id: { in: ids } }, data: { publicadoEn: new Date() } });
        // Los accesos ya están publicados: si el aviso falla, el envío vale igual
        const avisado = await avisarAccesosListos(order).then(
          () => true,
          (err) => {
            console.error("[credentials] No se pudo avisar al cliente:", (err as Error).message);
            return false;
          }
        );
        // Con todos los productos cubiertos, este fue el aviso final: Zerg no lo repite al completar
        if (avisado && conAccesos.length === order.items.length) {
          await prisma.order
            .updateMany({ where: { id: order.id, accesosAvisadosEn: null }, data: { accesosAvisadosEn: new Date() } })
            // El cliente ya fue avisado: no anotarlo no convierte el envío en un fallo
            .catch((err: Error) => console.error("[credentials] No se pudo anotar el aviso:", err.message));
        }
        return "Publicado en Mis accesos";
      });
    } else if (canal === "EMAIL") {
      await run("EMAIL", async () => {
        await sendEmail({
          to: order.email,
          subject: `Tus accesos del pedido ${order.numeroOrden}`,
          html: buildHtml(nombre, order.numeroOrden, deliveries),
          text: buildText(nombre, order.numeroOrden, deliveries).replace(/\*/g, ""),
        });
        await prisma.credential.updateMany({ where: { id: { in: ids } }, data: { enviadoCorreoEn: new Date() } });
        return `Enviado a ${order.email}`;
      });
    } else {
      await run("WHATSAPP", async () => {
        await whatsappService.sendCredentials(order.telefono, {
          nombre,
          numeroOrden: order.numeroOrden,
          detalle: buildDetail(deliveries),
          texto: buildText(nombre, order.numeroOrden, deliveries),
        });
        await prisma.credential.updateMany({ where: { id: { in: ids } }, data: { enviadoWhatsappEn: new Date() } });
        return `Enviado a ${order.telefono}`;
      });
    }
  }

  if (results.some((r) => r.ok) && order.status === "PENDIENTE") {
    await prisma.order.update({ where: { id: order.id }, data: { status: "ENVIADO" } });
  }
  emit("orders");
  return { results, pendientes: order.items.length - conAccesos.length };
}

// ==================== Cliente ====================

/** Accesos publicados de los pedidos del cliente, del más reciente al más antiguo. */
export async function mine(userId: string) {
  const credentials = await getPrisma().credential.findMany({
    where: { publicadoEn: { not: null }, orderItem: { order: { userId } } },
    orderBy: [{ publicadoEn: "desc" }, { creadoEn: "asc" }],
    include: { orderItem: { include: { plan: itemInclude.plan, order: { select: { numeroOrden: true, creadoEn: true } } } } },
  });
  return credentials.map((c) => ({
    ...present(c),
    producto: c.orderItem.plan.product,
    plan: c.orderItem.plan.nombre,
    duracion: c.orderItem.plan.duracion,
    perfiles: c.orderItem.plan.perfiles,
    numeroOrden: c.orderItem.order.numeroOrden,
    compradoEn: c.orderItem.order.creadoEn,
  }));
}

export async function markSeen(userId: string, id: string) {
  const { count } = await getPrisma().credential.updateMany({
    where: { id, vistoEn: null, publicadoEn: { not: null }, orderItem: { order: { userId } } },
    data: { vistoEn: new Date() },
  });
  return { id, updated: count };
}
