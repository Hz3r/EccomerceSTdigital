import { getPrisma } from "../../config/database.js";
import { BadRequestError } from "../../errors/appError.js";
import { getRules, limaDate, season, week } from "../loyalty/loyalty.rules.js";
import { ranking } from "../loyalty/community.service.js";
import { activeOffers } from "../offers/offer.service.js";
import { weekPicks } from "../watch/watch.service.js";
import { slugify } from "./article.service.js";

// Novedades automáticas: la tienda redacta borradores con datos que ya tiene (series de la semana,
// productos nuevos, ofertas y ranking). Nacen ocultos: alguien del equipo los revisa y los publica.
// Cada borrador se crea una sola vez; si se borra, no vuelve a aparecer.

const KEY = "autoNews";
export const TYPES = ["semana", "producto", "ofertas", "ranking"] as const;
type Type = (typeof TYPES)[number];
interface Settings { semana: boolean; producto: boolean; ofertas: boolean; ranking: boolean; productoDesde: string | null; hechos: string[]; creados: string[] }
const DEFAULTS: Settings = { semana: false, producto: false, ofertas: false, ranking: false, productoDesde: null, hechos: [], creados: [] };

export interface Draft { clave: string; titulo: string; resumen: string; categoria: "Estrenos" | "Guías" | "Tienda" | "Ahorro"; cuerpo: string; productId: string | null }

async function settings(): Promise<Settings> {
  const row = await getPrisma().siteSetting.findUnique({ where: { key: KEY } });
  const v = (row?.value && typeof row.value === "object" ? row.value : {}) as Partial<Settings>;
  return { ...DEFAULTS, ...v, hechos: Array.isArray(v.hechos) ? v.hechos.map(String) : [], creados: Array.isArray(v.creados) ? v.creados.map(String) : [] };
}
const save = (value: Settings) => getPrisma().siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value: value as object }, update: { value: value as object } });

// ==================== Redacción ====================

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** "2027-01-04" → "4 de enero" */
const dayText = (iso: string) => `${Number(iso.slice(8, 10))} de ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const money = (n: number) => `S/ ${n.toFixed(2)}`;
const joinNames = (names: string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`);

type Pick = { titulo: string; tipo: string; genero: string; anio: string; etiqueta: string; fuente: string; product: { id: string; nombre: string } };
/** Series y películas de la semana, agrupadas por el producto con que se ven. */
export function weekDraft(picks: Pick[], monday: string): Draft | null {
  if (picks.length < 3) return null;
  const groups = new Map<string, { nombre: string; id: string; items: Pick[] }>();
  for (const p of picks) {
    const g = groups.get(p.product.id) ?? { nombre: p.product.nombre, id: p.product.id, items: [] };
    g.items.push(p);
    groups.set(p.product.id, g);
  }
  const sorted = [...groups.values()].sort((a, b) => b.items.length - a.items.length);
  const sunday = new Date(Date.parse(`${monday}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
  const label = (p: Pick) => (p.etiqueta === "Estreno" ? "se estrena esta semana" : p.etiqueta.startsWith("Temporada") ? `vuelve con su ${p.etiqueta.toLowerCase()}` : p.etiqueta ? "tiene capítulos nuevos" : "está entre lo más visto");
  const lines = [`Esta es la selección de la semana del ${dayText(monday)} al ${dayText(sunday)}, ordenada por la plataforma donde se ve.`];
  for (const g of sorted) {
    lines.push(`## En ${g.nombre}`);
    for (const p of g.items) lines.push(`${p.titulo} (${[p.tipo, p.genero, p.anio].filter(Boolean).join(", ")}) ${label(p)}.`);
  }
  const tvmaze = picks.some((p) => p.fuente === "tvmaze");
  lines.push(tvmaze ? "La disponibilidad puede variar según el país. Datos de TVmaze (tvmaze.com), licencia CC BY-SA." : "La disponibilidad puede variar. Datos de TMDB; plataformas según JustWatch.");
  return {
    clave: `semana:${monday}`,
    titulo: `Qué ver esta semana: ${picks.slice(0, 2).map((p) => p.titulo).join(", ")} y más`.slice(0, 120),
    resumen: `${picks.length} títulos para la semana del ${dayText(monday)}, y con qué plan ver cada uno.`,
    categoria: "Estrenos",
    cuerpo: lines.join("\n"),
    productId: sorted[0]!.id,
  };
}

type NewProduct = { id: string; nombre: string; descripcion: string | null; category?: { nombre: string } | null; plans: { duracion: string; perfiles?: string | null; precio: unknown }[] };
export function productDraft(p: NewProduct): Draft | null {
  if (p.plans.length === 0) return null;
  const plans = [...p.plans].sort((a, b) => Number(a.precio) - Number(b.precio));
  const desde = money(Number(plans[0]!.precio));
  const lines = [
    p.descripcion?.trim() || `${p.nombre} se suma al catálogo${p.category ? ` de ${p.category.nombre}` : ""}.`,
    "## Planes y precios",
    ...plans.map((pl) => `${[pl.duracion, pl.perfiles].filter(Boolean).join(" · ")}: ${money(Number(pl.precio))}.`),
    "## Cómo comprarlo",
    "Elige tu plan, paga y sube tu comprobante. Cuando el pedido se entrega, tus accesos aparecen en Mis accesos dentro de tu cuenta.",
  ];
  return { clave: `producto:${p.id}`, titulo: `Ya está disponible ${p.nombre} en la tienda`.slice(0, 120), resumen: `Nuevo${p.category ? ` en ${p.category.nombre}` : ""}: ${p.nombre}, desde ${desde}.`.slice(0, 240), categoria: "Tienda", cuerpo: lines.join("\n"), productId: p.id };
}

type ActiveOffer = { precio: number; terminaEn: Date; plan: { duracion: string; precio: unknown; product: { id: string; nombre: string } } };
export function offersDraft(offers: ActiveOffer[], monday: string): Draft | null {
  if (offers.length === 0) return null;
  const rows = offers.map((o) => ({ ...o, normal: Number(o.plan.precio), pct: Math.round((1 - o.precio / Number(o.plan.precio)) * 100) })).sort((a, b) => b.pct - a.pct);
  const best = rows[0]!;
  const lines = [
    `Estas son las ofertas vigentes en la semana del ${dayText(monday)}. Tienen unidades limitadas: cuando se agotan, el precio vuelve al normal.`,
    "## Ofertas activas",
    ...rows.map((o) => `${o.plan.product.nombre}, plan de ${o.plan.duracion}: ${money(o.precio)} en lugar de ${money(o.normal)} (−${o.pct}%). Termina el ${dayText(limaDate(o.terminaEn))}.`),
    "El precio final se confirma al crear el pedido.",
  ];
  return {
    clave: `ofertas:${monday}`,
    titulo: rows.length === 1 ? `Oferta de la semana: ${best.plan.product.nombre} con −${best.pct}%` : `Ofertas de la semana: hasta −${best.pct}% en ${rows.length} planes`,
    resumen: `${joinNames(rows.slice(0, 3).map((o) => o.plan.product.nombre))}${rows.length > 3 ? " y más" : ""}, con precio rebajado por tiempo limitado.`.slice(0, 240),
    categoria: "Ahorro",
    cuerpo: lines.join("\n"),
    productId: best.plan.product.id,
  };
}

export function rankingDraft(top: { posicion: number; nombre: string; puntos: number }[], premios: number[], moneda: string, clave: string): Draft | null {
  if (top.length === 0) return null;
  const month = `${MONTHS[Number(clave.slice(5, 7)) - 1]} de ${clave.slice(0, 4)}`;
  const podium = top.slice(0, premios.length || 3);
  const lines = [
    `Cerró el ranking de ${month}. Cuenta solo los ${moneda} ganados por compras durante el mes.`,
    "## Los primeros puestos",
    ...podium.map((r, i) => `${r.posicion}.º ${r.nombre}, con ${r.puntos.toLocaleString("en-US")} ${moneda}${premios[i] ? `. Premio: +${premios[i]!.toLocaleString("en-US")} ${moneda}` : ""}.`),
    "## Empieza una temporada nueva",
    "El ranking y los rangos se reinician el día 1. Tu saldo no se pierde: solo vuelve a contar lo que compres este mes.",
  ];
  return { clave: `ranking:${clave}`, titulo: `Ranking de ${month}: estos fueron los primeros puestos`, resumen: `${podium[0]!.nombre} lideró ${month}. Ya empezó una temporada nueva.`, categoria: "Tienda", cuerpo: lines.join("\n"), productId: null };
}

// ==================== Generación ====================

const productInclude = { category: { select: { nombre: true } }, plans: { where: { isActivo: true }, select: { duracion: true, perfiles: true, precio: true } } };

async function candidates(config: Settings, now: number): Promise<Draft[]> {
  const done = new Set(config.hechos);
  const monday = week(now).clave;
  const out: (Draft | null)[] = [];
  if (config.semana && !done.has(`semana:${monday}`)) out.push(weekDraft(await weekPicks(now).catch(() => []), monday));
  if (config.ofertas && !done.has(`ofertas:${monday}`)) out.push(offersDraft(await activeOffers(new Date(now)), monday));
  if (config.ranking) {
    const anterior = season(season(now).inicio.getTime() - 86_400_000);
    if (!done.has(`ranking:${anterior.clave}`)) {
      const [rules, result] = await Promise.all([getRules(), ranking(null, anterior.inicio.getTime())]);
      out.push(rules.activo ? rankingDraft(result.top, rules.rankingPremios, rules.nombreMoneda, anterior.clave) : null);
    }
  }
  if (config.producto && config.productoDesde) {
    const fresh = await getPrisma().product.findMany({ where: { isActivo: true, creadoEn: { gte: new Date(config.productoDesde) } }, orderBy: { creadoEn: "asc" }, take: 40, include: productInclude });
    out.push(...fresh.filter((p) => !done.has(`producto:${p.id}`)).slice(0, 5).map(productDraft));
  }
  return out.filter((d): d is Draft => d !== null);
}

let running: Promise<number> | null = null;
/** Crea los borradores que toquen. Se puede llamar las veces que sea: cada uno nace una sola vez. */
export function generate(now = Date.now()): Promise<number> {
  running ??= (async () => {
    const config = await settings();
    if (!TYPES.some((t) => config[t])) return 0;
    const drafts = await candidates(config, now);
    let created = 0;
    for (const d of drafts) {
      const base = slugify(d.titulo).slice(0, 64);
      const slug = (await getPrisma().article.findUnique({ where: { slug: base }, select: { id: true } })) ? `${base}-${slugify(d.clave.split(":")[1] ?? "").slice(0, 12)}` : base;
      if (await getPrisma().article.findUnique({ where: { slug }, select: { id: true } })) {
        config.hechos.push(d.clave);
        continue;
      }
      const article = await getPrisma().article.create({ data: { slug, titulo: d.titulo, resumen: d.resumen, categoria: d.categoria, cuerpo: d.cuerpo, productId: d.productId, isPublicado: false, publicadoEn: new Date(now) } });
      config.hechos.push(d.clave);
      config.creados.push(article.id);
      created++;
    }
    if (drafts.length > 0) await save({ ...config, hechos: config.hechos.slice(-400), creados: config.creados.slice(-100) });
    return created;
  })().finally(() => (running = null));
  return running;
}

// ==================== Panel ====================

export async function adminState() {
  const { hechos: _hechos, ...config } = await settings();
  return config;
}

export async function adminUpdate(input: unknown, now = Date.now()) {
  const body = (input ?? {}) as Record<string, unknown>;
  const config = await settings();
  for (const type of TYPES) {
    if (body[type] === undefined) continue;
    if (typeof body[type] !== "boolean") throw new BadRequestError("Valor inválido");
    // Los productos que ya existían no generan borrador: solo los que se agreguen desde ahora
    if (type === "producto" && body[type] && !config.producto) config.productoDesde = new Date(now).toISOString();
    config[type as Type] = body[type] as boolean;
  }
  await save(config);
  return adminState();
}
