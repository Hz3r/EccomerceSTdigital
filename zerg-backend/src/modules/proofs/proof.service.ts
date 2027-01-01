import { randomUUID } from "node:crypto";
import { getPrisma } from "../../config/database.js";
import { BadRequestError } from "../../errors/appError.js";
import { deleteFile } from "../upload/upload.service.js";

// Pagos de clientes: capturas de comprobantes que el equipo sube desde el panel para la portada.
// Nada se publica solo desde los pedidos: cada imagen la elige y la sube una persona, ya con los
// datos personales tapados.

const KEY = "paymentProofs";
export const MAX_PROOFS = 40;
// Solo imágenes subidas por el panel a esta tienda: no se aceptan direcciones externas
const IMAGE = /^\/api\/uploads\/general\/[A-Za-z0-9._-]{1,120}\.(webp|png|jpe?g)$/;

export interface Proof { id: string; imagen: string; productId: string | null; etiqueta: string; fecha: string }

async function stored(): Promise<Proof[]> {
  const row = await getPrisma().siteSetting.findUnique({ where: { key: KEY } });
  const list = (row?.value as { items?: unknown } | null)?.items;
  return Array.isArray(list) ? (list as Proof[]) : [];
}

/** Para la tienda: cada comprobante con el nombre del producto (o su etiqueta libre) y su fecha. */
export async function published() {
  const list = await stored();
  if (list.length === 0) return [];
  const ids = [...new Set(list.map((p) => p.productId).filter((id): id is string => Boolean(id)))];
  const products = ids.length > 0 ? await getPrisma().product.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true, slug: true, isActivo: true } }) : [];
  const byId = new Map(products.map((p) => [p.id, p]));
  return list.map((p) => {
    const product = p.productId ? byId.get(p.productId) : undefined;
    return { id: p.id, imagen: p.imagen, titulo: product?.nombre ?? p.etiqueta, slug: product?.isActivo ? product.slug : null, fecha: p.fecha };
  });
}

export const adminList = stored;

/** Reemplaza la lista completa, en el orden recibido (el primero sale primero). */
export async function adminSet(input: unknown) {
  if (!Array.isArray(input)) throw new BadRequestError("Envía la lista de comprobantes");
  if (input.length > MAX_PROOFS) throw new BadRequestError(`Como máximo ${MAX_PROOFS} comprobantes`);
  const seen = new Set<string>();
  const items: Proof[] = input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const imagen = typeof r.imagen === "string" ? r.imagen.trim() : "";
    if (!IMAGE.test(imagen)) throw new BadRequestError(`Comprobante ${i + 1}: sube la imagen desde el panel`);
    if (seen.has(imagen)) throw new BadRequestError(`Comprobante ${i + 1}: esa imagen ya está en la lista`);
    seen.add(imagen);
    const fecha = typeof r.fecha === "string" ? r.fecha.trim() : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) throw new BadRequestError(`Comprobante ${i + 1}: indica la fecha del pago`);
    if (Date.parse(fecha) > Date.now() + 86_400_000) throw new BadRequestError(`Comprobante ${i + 1}: la fecha no puede ser futura`);
    const productId = typeof r.productId === "string" && r.productId.trim() ? r.productId.trim().slice(0, 60) : null;
    // Texto plano: sin enlaces ni etiquetas
    const etiqueta = typeof r.etiqueta === "string" ? r.etiqueta.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) : "";
    if (/https?:|www\./i.test(etiqueta)) throw new BadRequestError(`Comprobante ${i + 1}: la etiqueta no lleva enlaces`);
    if (!productId && !etiqueta) throw new BadRequestError(`Comprobante ${i + 1}: elige el producto o escribe una etiqueta`);
    return { id: typeof r.id === "string" && /^[\w-]{8,40}$/.test(r.id) ? r.id : randomUUID(), imagen, productId, etiqueta, fecha };
  });
  const ids = [...new Set(items.map((p) => p.productId).filter((id): id is string => Boolean(id)))];
  if (ids.length > 0 && (await getPrisma().product.count({ where: { id: { in: ids } } })) !== ids.length) throw new BadRequestError("Uno de los productos elegidos ya no existe");
  const before = await stored();
  await getPrisma().siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value: { items } as object }, update: { value: { items } as object } });
  // Un comprobante retirado no debe seguir accesible por su dirección: se borra también el archivo
  for (const old of before) {
    if (seen.has(old.imagen) || !IMAGE.test(old.imagen)) continue;
    // Si el archivo ya no existe, no hay nada que borrar
    await deleteFile("general", old.imagen.split("/").pop()!).catch(() => undefined);
  }
  return items;
}
