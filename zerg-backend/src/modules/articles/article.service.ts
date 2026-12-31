import { randomUUID } from "node:crypto";
import { getPrisma } from "../../config/database.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../errors/appError.js";

// Contenido que el equipo carga desde el panel: las novedades (/novedades) y los estrenos de la
// semana de la portada. Es texto plano: la tienda lo pinta como texto, nunca como HTML.

export const CATEGORIES = ["Estrenos", "Guías", "Tienda", "Ahorro"] as const;
export const RELEASE_TYPES = ["Serie", "Película", "Anime", "Álbum", "Deporte"] as const;
const RELEASES_KEY = "releases";
const MAX_RELEASES = 12;

const productInclude = { category: { select: { id: true, nombre: true, slug: true } }, plans: { where: { isActivo: true }, orderBy: { precio: "asc" as const } } };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** "Qué ver esta semana" → "que-ver-esta-semana" */
export function slugify(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Minutos de lectura: unas 200 palabras por minuto, mínimo 1. */
export const readingMinutes = (text: string) => Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 200));

/** El cuerpo viaja como lista de párrafos; las líneas vacías no cuentan. */
const paragraphs = (cuerpo: string) => cuerpo.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

type Row = { id: string; slug: string; titulo: string; resumen: string; categoria: string; cuerpo: string; productId: string | null; isPublicado: boolean; publicadoEn: Date; product?: unknown };
const present = (a: Row) => ({
  id: a.id,
  slug: a.slug,
  titulo: a.titulo,
  resumen: a.resumen,
  categoria: a.categoria,
  fecha: a.publicadoEn,
  minutos: readingMinutes(a.cuerpo),
  cuerpo: paragraphs(a.cuerpo),
  producto: a.product ?? null,
});

// ==================== Tienda ====================

/** Publicaciones visibles: publicadas y con fecha ya cumplida, la más reciente primero. */
export async function published(now = new Date()) {
  const rows = await getPrisma().article.findMany({
    where: { isPublicado: true, publicadoEn: { lte: now } },
    orderBy: { publicadoEn: "desc" },
    take: 60,
    include: { product: { include: productInclude } },
  });
  // Un servicio apagado no se enlaza
  return rows.map((a) => present({ ...a, product: a.product?.isActivo ? a.product : null }));
}

// ==================== Panel ====================

export async function adminList() {
  const rows = await getPrisma().article.findMany({ orderBy: { publicadoEn: "desc" }, include: { product: { select: { id: true, nombre: true } } } });
  return rows.map((a) => ({ id: a.id, slug: a.slug, titulo: a.titulo, resumen: a.resumen, categoria: a.categoria, cuerpo: a.cuerpo, productId: a.productId, producto: a.product?.nombre ?? null, isPublicado: a.isPublicado, publicadoEn: a.publicadoEn, minutos: readingMinutes(a.cuerpo) }));
}

async function articleData(input: Record<string, unknown>) {
  const titulo = str(input.titulo, 120);
  const resumen = str(input.resumen, 240);
  const cuerpo = typeof input.cuerpo === "string" ? input.cuerpo.trim().slice(0, 20_000) : "";
  const categoria = str(input.categoria, 20);
  if (titulo.length < 5) throw new BadRequestError("Escribe un título de al menos 5 letras");
  if (resumen.length < 10) throw new BadRequestError("Escribe un resumen: es lo que se ve en la lista");
  if (paragraphs(cuerpo).length === 0) throw new BadRequestError("Escribe el texto del artículo");
  if (!(CATEGORIES as readonly string[]).includes(categoria)) throw new BadRequestError("Elige un tema: Estrenos, Guías, Tienda o Ahorro");

  const productId = str(input.productId, 60) || null;
  if (productId && !(await getPrisma().product.findUnique({ where: { id: productId }, select: { id: true } }))) throw new BadRequestError("Ese producto no existe");

  const date = input.publicadoEn ? new Date(String(input.publicadoEn)) : new Date();
  if (Number.isNaN(date.getTime())) throw new BadRequestError("La fecha de publicación no es válida");
  return { titulo, resumen, cuerpo, categoria, productId, publicadoEn: date, isPublicado: input.isPublicado !== false };
}

/** Dirección del artículo: la escrita o la que sale del título; no se repite. */
async function freeSlug(wanted: string, exceptId?: string) {
  const slug = slugify(wanted);
  if (slug.length < 3) throw new BadRequestError("La dirección del artículo necesita al menos 3 letras o números");
  const taken = await getPrisma().article.findUnique({ where: { slug }, select: { id: true } });
  if (taken && taken.id !== exceptId) throw new ConflictError("Ya hay un artículo con esa dirección: cambia el título o la dirección");
  return slug;
}

export async function adminCreate(input: Record<string, unknown>) {
  const data = await articleData(input ?? {});
  const slug = await freeSlug(str(input?.slug, 80) || data.titulo);
  return getPrisma().article.create({ data: { ...data, slug } });
}

export async function adminUpdate(id: string, input: Record<string, unknown>) {
  const current = await getPrisma().article.findUnique({ where: { id }, select: { slug: true } });
  if (!current) throw new NotFoundError("Ese artículo no existe");
  const data = await articleData(input ?? {});
  // La dirección no cambia sola al editar el título: los enlaces ya compartidos siguen funcionando
  const wanted = str(input?.slug, 80);
  const slug = wanted && slugify(wanted) !== current.slug ? await freeSlug(wanted, id) : current.slug;
  return getPrisma().article.update({ where: { id }, data: { ...data, slug } });
}

export async function adminDelete(id: string) {
  if (!(await getPrisma().article.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError("Ese artículo no existe");
  await getPrisma().article.delete({ where: { id } });
}

// ==================== Estrenos de la semana ====================

interface StoredRelease {
  id: string;
  titulo: string;
  tipo: string;
  genero: string;
  dia: string;
  nota: string;
  productId: string;
}

async function storedReleases(): Promise<StoredRelease[]> {
  const row = await getPrisma().siteSetting.findUnique({ where: { key: RELEASES_KEY } });
  const list = (row?.value as { items?: unknown } | null)?.items;
  return Array.isArray(list) ? (list as StoredRelease[]) : [];
}

/** Estrenos para la portada: solo los que apuntan a un producto a la venta. */
export async function releases() {
  const list = await storedReleases();
  if (list.length === 0) return [];
  const products = await getPrisma().product.findMany({ where: { id: { in: list.map((r) => r.productId) }, isActivo: true }, include: productInclude });
  const byId = new Map(products.map((p) => [p.id, p]));
  return list.filter((r) => byId.has(r.productId)).map((r) => ({ id: r.id, titulo: r.titulo, tipo: r.tipo, genero: r.genero, dia: r.dia, nota: r.nota, product: byId.get(r.productId) }));
}

export const adminReleases = storedReleases;

/** Reemplaza la lista completa, en el orden recibido. */
export async function adminSetReleases(input: unknown) {
  if (!Array.isArray(input)) throw new BadRequestError("Envía la lista de estrenos");
  if (input.length > MAX_RELEASES) throw new BadRequestError(`Como máximo ${MAX_RELEASES} estrenos`);
  const items: StoredRelease[] = input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const item = { id: str(r.id, 40) || randomUUID(), titulo: str(r.titulo, 60), tipo: str(r.tipo, 12), genero: str(r.genero, 40), dia: str(r.dia, 20), nota: str(r.nota, 60), productId: str(r.productId, 60) };
    if (!item.titulo) throw new BadRequestError(`Estreno ${i + 1}: falta el título`);
    if (!(RELEASE_TYPES as readonly string[]).includes(item.tipo)) throw new BadRequestError(`Estreno ${i + 1}: elige el tipo`);
    if (!item.dia) throw new BadRequestError(`Estreno ${i + 1}: falta el día`);
    if (!item.productId) throw new BadRequestError(`Estreno ${i + 1}: elige dónde se ve`);
    return item;
  });
  const ids = [...new Set(items.map((r) => r.productId))];
  const found = await getPrisma().product.count({ where: { id: { in: ids } } });
  if (found !== ids.length) throw new BadRequestError("Uno de los productos elegidos ya no existe");
  await getPrisma().siteSetting.upsert({ where: { key: RELEASES_KEY }, create: { key: RELEASES_KEY, value: { items } as object }, update: { value: { items } as object } });
  return items;
}
