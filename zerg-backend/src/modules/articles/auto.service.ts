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

// Tono comercial, pero solo con datos reales: precios, descuentos y fechas salen de la tienda.
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Pick = { titulo: string; tipo: string; genero: string; anio: string; etiqueta: string; fuente: string; product: { id: string; nombre: string; desde?: number | null } };
/** Series y películas de la semana, agrupadas por el producto con que se ven. */
export function weekDraft(picks: Pick[], monday: string): Draft | null {
  if (picks.length < 3) return null;
  const groups = new Map<string, { nombre: string; id: string; desde: number | null; items: Pick[] }>();
  for (const p of picks) {
    const g = groups.get(p.product.id) ?? { nombre: p.product.nombre, id: p.product.id, desde: p.product.desde ?? null, items: [] };
    g.items.push(p);
    groups.set(p.product.id, g);
  }
  const sorted = [...groups.values()].sort((a, b) => b.items.length - a.items.length);
  const top = sorted[0]!;
  const sunday = new Date(Date.parse(`${monday}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
  const label = (p: Pick) => (p.etiqueta === "Estreno" ? "se estrena esta semana" : p.etiqueta.startsWith("Temporada") ? `vuelve con su ${p.etiqueta.toLowerCase()}` : p.etiqueta ? "tiene capítulos nuevos" : "está entre lo más visto");
  const prices = sorted.map((g) => g.desde).filter((n): n is number => typeof n === "number");
  const cheapest = prices.length > 0 ? Math.min(...prices) : null;
  const lines = [`¿No sabes qué ver? Esta es la selección de la semana del ${dayText(monday)} al ${dayText(sunday)}. Elige tu serie y actívala hoy con el plan que la incluye.`];
  for (const g of sorted) {
    lines.push(`## En ${g.nombre}${g.desde ? `, desde ${money(g.desde)}` : ""}`);
    for (const p of g.items) lines.push(`${p.titulo} (${[p.tipo, p.genero, p.anio].filter(Boolean).join(", ")}) ${label(p)}.`);
  }
  lines.push("## Actívalo hoy");
  lines.push(`Con ${top.nombre} ves ${count(top.items.length, "título", "títulos")} de esta lista${top.desde ? `, desde ${money(top.desde)}` : ""}. Compra tu plan y, cuando se entregue tu pedido, tus accesos aparecen en Mis accesos.`);
  const tvmaze = picks.some((p) => p.fuente === "tvmaze");
  lines.push(tvmaze ? "La disponibilidad puede variar según el país. Datos de TVmaze (tvmaze.com), licencia CC BY-SA." : "La disponibilidad puede variar. Datos de TMDB; plataformas según JustWatch.");
  return {
    clave: `semana:${monday}`,
    titulo: `${picks.slice(0, 2).map((p) => p.titulo).join(", ")} y ${picks.length - 2} más para ver esta semana`.slice(0, 120),
    resumen: `${picks.length} títulos para maratonear esta semana y el plan para ver cada uno${cheapest ? `, desde ${money(cheapest)}` : ""}.`,
    categoria: "Estrenos",
    cuerpo: lines.join("\n"),
    productId: top.id,
  };
}

type NewProduct = { id: string; nombre: string; descripcion: string | null; category?: { nombre: string } | null; plans: { duracion: string; perfiles?: string | null; precio: unknown }[] };
export function productDraft(p: NewProduct): Draft | null {
  if (p.plans.length === 0) return null;
  const plans = [...p.plans].sort((a, b) => Number(a.precio) - Number(b.precio));
  const desde = money(Number(plans[0]!.precio));
  const lines = [
    `${p.nombre} ya está en el catálogo${p.category ? ` de ${p.category.nombre}` : ""}, y puedes activarlo hoy desde ${desde}.`,
    ...(p.descripcion?.trim() ? [p.descripcion.trim()] : []),
    plans.length > 1 ? "## Elige tu plan" : "## Su plan",
    ...plans.map((pl) => `${[pl.duracion, pl.perfiles].filter(Boolean).join(" · ")}: ${money(Number(pl.precio))}.`),
    "## Actívalo hoy",
    "Elige tu plan, paga y sube tu comprobante. Cuando tu pedido se entrega, tus accesos aparecen en Mis accesos dentro de tu cuenta.",
  ];
  return { clave: `producto:${p.id}`, titulo: `Llegó ${p.nombre}: actívalo desde ${desde}`.slice(0, 120), resumen: `Nuevo${p.category ? ` en ${p.category.nombre}` : ""}: ${p.nombre} ya está disponible, con ${count(plans.length, "plan", "planes")} desde ${desde}.`.slice(0, 240), categoria: "Tienda", cuerpo: lines.join("\n"), productId: p.id };
}

type ActiveOffer = { precio: number; terminaEn: Date; plan: { duracion: string; precio: unknown; product: { id: string; nombre: string } } };
export function offersDraft(offers: ActiveOffer[], monday: string): Draft | null {
  if (offers.length === 0) return null;
  const rows = offers.map((o) => ({ ...o, normal: Number(o.plan.precio), ahorro: Number(o.plan.precio) - o.precio, pct: Math.round((1 - o.precio / Number(o.plan.precio)) * 100) })).sort((a, b) => b.pct - a.pct);
  const best = rows[0]!;
  const lines = [
    rows.length === 1
      ? `Esta semana ${best.plan.product.nombre} baja de precio: te ahorras ${money(best.ahorro)} en el plan de ${best.plan.duracion}.`
      : `Esta semana hay ${rows.length} planes con precio rebajado, con hasta ${best.pct}% de ahorro. Semana del ${dayText(monday)}.`,
    "## Ofertas activas",
    ...rows.map((o) => `${o.plan.product.nombre}, plan de ${o.plan.duracion}: ${money(o.precio)} en lugar de ${money(o.normal)}. Ahorras ${money(o.ahorro)} (−${o.pct}%). Hasta el ${dayText(limaDate(o.terminaEn))}.`),
    "## Aprovecha antes de que se agoten",
    "Las ofertas tienen unidades limitadas: cuando se agotan, el precio vuelve al normal. El precio final se confirma al crear tu pedido.",
  ];
  return {
    clave: `ofertas:${monday}`,
    titulo: (rows.length === 1 ? `${best.plan.product.nombre} a ${money(best.precio)}: ahorra ${money(best.ahorro)} esta semana` : `Ofertas de la semana: ahorra hasta ${best.pct}% en ${rows.length} planes`).slice(0, 120),
    resumen: `${joinNames(rows.slice(0, 3).map((o) => o.plan.product.nombre))}${rows.length > 3 ? " y más" : ""} con precio rebajado y unidades limitadas. Hasta el ${dayText(limaDate(best.terminaEn))}.`.slice(0, 240),
    categoria: "Ahorro",
    cuerpo: lines.join("\n"),
    productId: best.plan.product.id,
  };
}

export function rankingDraft(top: { posicion: number; nombre: string; puntos: number }[], premios: number[], moneda: string, clave: string): Draft | null {
  if (top.length === 0) return null;
  const month = `${MONTHS[Number(clave.slice(5, 7)) - 1]} de ${clave.slice(0, 4)}`;
  const podium = top.slice(0, premios.length || 3);
  const prizes = premios.filter((n) => n > 0).map((n) => n.toLocaleString("en-US"));
  const lines = [
    `${podium[0]!.nombre} ganó el ranking de ${month}. Ya empezó una temporada nueva, y el próximo puedes ser tú.`,
    "## Los primeros puestos",
    ...podium.map((r, i) => `${r.posicion}.º ${r.nombre}, con ${r.puntos.toLocaleString("en-US")} ${moneda}${premios[i] ? `. Premio: +${premios[i]!.toLocaleString("en-US")} ${moneda}` : ""}.`),
    "## Cómo ganar este mes",
    `Cada compra suma ${moneda} al ranking del mes.${prizes.length > 0 ? ` Los ${prizes.length === 1 ? "primeros" : `${prizes.length} primeros`} se llevan ${joinNames(prizes)} ${moneda} extra.` : ""} El ranking se reinicia el día 1; tu saldo no se pierde.`,
  ];
  return { clave: `ranking:${clave}`, titulo: `${podium[0]!.nombre} ganó el ranking de ${month}: así puedes ganar el siguiente`.slice(0, 120), resumen: `Estos fueron los primeros puestos de ${month} y sus premios. La temporada nueva ya empezó.`, categoria: "Tienda", cuerpo: lines.join("\n"), productId: null };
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
