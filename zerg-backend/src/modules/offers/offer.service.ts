import { getPrisma } from "../../config/database.js";
import { BadRequestError, NotFoundError } from "../../errors/appError.js";

// Ofertas (precio rebajado por tiempo y unidades), packs (varios planes juntos a menor precio)
// y el código del día. El precio que se cobra lo decide siempre este módulo al crear el pedido.

const round = (n: number) => Math.round(n * 100) / 100;
const planInclude = { product: { include: { category: { select: { id: true, nombre: true, slug: true } } } } } as const;

// ==================== Ofertas ====================

/** Unidades ya vendidas de cada oferta (los pedidos cancelados no cuentan). */
async function soldByOffer(ids: string[]) {
  if (ids.length === 0) return new Map<string, number>();
  const rows = await getPrisma().orderItem.groupBy({ by: ["offerId"], where: { offerId: { in: ids }, order: { status: { not: "CANCELADO" } } }, _sum: { cantidad: true } });
  return new Map(rows.map((r) => [r.offerId as string, r._sum.cantidad ?? 0]));
}

/** Ofertas vigentes: activas, dentro de su horario, con el plan a la venta y por debajo de su precio normal. */
export async function activeOffers(now = new Date()) {
  const offers = await getPrisma().offer.findMany({
    where: { isActivo: true, iniciaEn: { lte: now }, terminaEn: { gt: now }, plan: { isActivo: true } },
    include: { plan: { include: planInclude } },
    orderBy: [{ destacada: "desc" }, { terminaEn: "asc" }],
  });
  const sold = await soldByOffer(offers.map((o) => o.id));
  return offers
    .map((o) => ({ ...o, precio: Number(o.precio), vendidas: sold.get(o.id) ?? 0 }))
    .filter((o) => o.precio < Number(o.plan.precio));
}

/** La mejor oferta vigente con unidades para cada plan. */
export async function offersByPlan(planIds: string[], now = new Date()) {
  const byPlan = new Map<string, Awaited<ReturnType<typeof activeOffers>>[number]>();
  for (const offer of await activeOffers(now)) {
    if (!planIds.includes(offer.planId) || offer.vendidas >= offer.unidades) continue;
    const current = byPlan.get(offer.planId);
    if (!current || offer.precio < current.precio) byPlan.set(offer.planId, offer);
  }
  return byPlan;
}

// ==================== Packs ====================

export interface PricedLine {
  planId: string;
  cantidad: number;
  precioUnitario: number;
}

/**
 * Ahorro por packs de un pedido: cada vez que el pedido trae todos los planes de un pack,
 * ese grupo cuesta el precio del pack. Un mismo producto no cuenta para dos packs.
 */
export function packSavings(lines: PricedLine[], packs: { id: string; nombre: string; precio: number; planIds: string[] }[]) {
  const left = new Map(lines.map((l) => [l.planId, l.cantidad]));
  const price = new Map(lines.map((l) => [l.planId, l.precioUnitario]));
  const saving = (p: { precio: number; planIds: string[] }) => round(p.planIds.reduce((sum, id) => sum + (price.get(id) ?? 0), 0) - p.precio);
  const applied: { id: string; nombre: string; veces: number; ahorro: number }[] = [];
  // Primero el pack que más ahorra
  for (const pack of [...packs].filter((p) => p.planIds.length >= 2).sort((a, b) => saving(b) - saving(a))) {
    const veces = Math.min(...pack.planIds.map((id) => left.get(id) ?? 0));
    const each = saving(pack);
    if (veces < 1 || each <= 0) continue;
    for (const id of pack.planIds) left.set(id, (left.get(id) ?? 0) - veces);
    applied.push({ id: pack.id, nombre: pack.nombre, veces, ahorro: round(each * veces) });
  }
  return { descuento: round(applied.reduce((sum, p) => sum + p.ahorro, 0)), packs: applied };
}

export async function activePacks() {
  const packs = await getPrisma().pack.findMany({
    where: { isActivo: true },
    include: { items: { include: { plan: { include: planInclude } } } },
    orderBy: [{ orden: "asc" }, { creadoEn: "asc" }],
  });
  // Un pack con un plan fuera de venta no se ofrece
  return packs.filter((p) => p.items.length >= 2 && p.items.every((i) => i.plan.isActivo));
}

/** Ahorro por packs para las líneas de un pedido (con sus precios ya decididos). */
export async function packsForOrder(lines: PricedLine[]) {
  const packs = await activePacks();
  return packSavings(lines, packs.map((p) => ({ id: p.id, nombre: p.nombre, precio: Number(p.precio), planIds: p.items.map((i) => i.planId) })));
}

// ==================== Código del día ====================

const PROMO_KEY = "promo";

async function codeOfDay() {
  const row = await getPrisma().siteSetting.findUnique({ where: { key: PROMO_KEY } });
  const codigo = (row?.value as { codigoDia?: unknown } | null)?.codigoDia;
  if (typeof codigo !== "string" || !codigo) return null;
  const coupon = await getPrisma().coupon.findUnique({ where: { codigo } });
  // Solo se anuncia un cupón público, activo y sin vencer
  if (!coupon || !coupon.isActivo || coupon.userId || (coupon.venceEn && coupon.venceEn < new Date())) return null;
  return { codigo: coupon.codigo, titulo: coupon.titulo, tipo: coupon.tipo, valor: Number(coupon.valor), tope: coupon.tope === null ? null : Number(coupon.tope), minimo: Number(coupon.minimo), venceEn: coupon.venceEn };
}

// ==================== Tienda ====================

const publicPlan = (plan: { id: string; nombre: string; slug: string; duracion: string; perfiles: string | null; precio: unknown; precioOriginal: unknown; productId: string }) => ({
  id: plan.id,
  nombre: plan.nombre,
  slug: plan.slug,
  duracion: plan.duracion,
  perfiles: plan.perfiles,
  precio: Number(plan.precio),
  precioOriginal: plan.precioOriginal === null ? null : Number(plan.precioOriginal),
  productId: plan.productId,
});

/** Lo que la tienda muestra: ofertas con unidades, packs y el código del día. */
export async function storefront(now = new Date()) {
  const [offers, packs, codigoDia] = await Promise.all([activeOffers(now), activePacks(), codeOfDay()]);
  return {
    ofertas: offers
      .filter((o) => o.vendidas < o.unidades)
      .map((o) => ({ id: o.id, titulo: o.titulo, motivo: o.motivo, destacada: o.destacada, precio: o.precio, terminaEn: o.terminaEn, unidades: o.unidades, vendidas: o.vendidas, plan: publicPlan(o.plan), product: o.plan.product })),
    packs: packs.map((p) => ({ id: p.id, nombre: p.nombre, descripcion: p.descripcion, etiqueta: p.etiqueta, precio: Number(p.precio), items: p.items.map((i) => ({ plan: publicPlan(i.plan), product: i.plan.product })) })),
    codigoDia,
  };
}

// ==================== Admin ====================

const str = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const money = (value: unknown, label: string) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 100_000) throw new BadRequestError(`${label} no es válido`);
  return round(value);
};
const date = (value: unknown, label: string) => {
  const parsed = new Date(typeof value === "string" || typeof value === "number" ? value : NaN);
  if (Number.isNaN(parsed.getTime())) throw new BadRequestError(`${label} no es una fecha válida`);
  return parsed;
};

async function offerData(input: Record<string, unknown>) {
  const planId = str(input.planId, 60);
  const plan = planId ? await getPrisma().plan.findUnique({ where: { id: planId }, select: { precio: true, nombre: true } }) : null;
  if (!plan) throw new BadRequestError("Elige el plan en oferta");
  const precio = money(input.precio, "El precio de oferta");
  if (precio >= Number(plan.precio)) throw new BadRequestError(`El precio de oferta debe ser menor que el normal (S/ ${Number(plan.precio).toFixed(2)})`);
  const iniciaEn = input.iniciaEn ? date(input.iniciaEn, "El inicio") : new Date();
  const terminaEn = date(input.terminaEn, "El fin");
  if (terminaEn <= iniciaEn) throw new BadRequestError("La oferta debe terminar después de empezar");
  if (typeof input.unidades !== "number" || !Number.isInteger(input.unidades) || input.unidades < 1 || input.unidades > 100_000) throw new BadRequestError("Indica cuántas unidades tiene la oferta");
  return {
    planId,
    precio,
    iniciaEn,
    terminaEn,
    unidades: input.unidades,
    destacada: input.destacada === true,
    titulo: str(input.titulo, 60) || null,
    motivo: str(input.motivo, 200) || null,
    isActivo: input.isActivo !== false,
  };
}

export async function adminOffers() {
  const offers = await getPrisma().offer.findMany({ include: { plan: { select: { nombre: true, duracion: true, precio: true, product: { select: { nombre: true } } } } }, orderBy: { creadoEn: "desc" }, take: 200 });
  const sold = await soldByOffer(offers.map((o) => o.id));
  const now = new Date();
  return offers.map((o) => {
    const vendidas = sold.get(o.id) ?? 0;
    const estado = !o.isActivo ? "apagada" : o.terminaEn <= now ? "terminada" : o.iniciaEn > now ? "programada" : vendidas >= o.unidades ? "agotada" : "vigente";
    return { ...o, precio: Number(o.precio), plan: { ...o.plan, precio: Number(o.plan.precio) }, vendidas, estado };
  });
}

export const adminCreateOffer = async (input: Record<string, unknown>) => getPrisma().offer.create({ data: await offerData(input ?? {}) });

export async function adminUpdateOffer(id: string, input: Record<string, unknown>) {
  if (!(await getPrisma().offer.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError("Oferta no encontrada");
  return getPrisma().offer.update({ where: { id }, data: await offerData(input ?? {}) });
}

export async function adminDeleteOffer(id: string) {
  if (!(await getPrisma().offer.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError("Oferta no encontrada");
  await getPrisma().offer.delete({ where: { id } });
}

async function packData(input: Record<string, unknown>) {
  const nombre = str(input.nombre, 60);
  if (nombre.length < 2) throw new BadRequestError("Ponle un nombre al pack");
  const planIds = [...new Set(Array.isArray(input.planIds) ? input.planIds.filter((id): id is string => typeof id === "string") : [])].slice(0, 6);
  if (planIds.length < 2) throw new BadRequestError("Un pack necesita al menos 2 planes");
  const plans = await getPrisma().plan.findMany({ where: { id: { in: planIds } }, select: { id: true, precio: true, productId: true } });
  if (plans.length !== planIds.length) throw new BadRequestError("Uno de los planes ya no existe");
  if (new Set(plans.map((p) => p.productId)).size !== plans.length) throw new BadRequestError("Un pack lleva un solo plan de cada producto");
  const precio = money(input.precio, "El precio del pack");
  const full = round(plans.reduce((sum, p) => sum + Number(p.precio), 0));
  if (precio >= full) throw new BadRequestError(`El pack debe costar menos que sus planes por separado (S/ ${full.toFixed(2)})`);
  return {
    planIds,
    data: { nombre, descripcion: str(input.descripcion, 200), etiqueta: str(input.etiqueta, 24) || null, precio, isActivo: input.isActivo !== false, orden: typeof input.orden === "number" && Number.isInteger(input.orden) ? Math.max(0, Math.min(999, input.orden)) : 0 },
  };
}

const adminPackInclude = { items: { include: { plan: { select: { id: true, nombre: true, duracion: true, precio: true, product: { select: { nombre: true } } } } } } } as const;

export async function adminPacks() {
  const packs = await getPrisma().pack.findMany({ include: adminPackInclude, orderBy: [{ orden: "asc" }, { creadoEn: "asc" }] });
  return packs.map((p) => ({ ...p, precio: Number(p.precio), items: p.items.map((i) => ({ ...i, plan: { ...i.plan, precio: Number(i.plan.precio) } })) }));
}

export async function adminCreatePack(input: Record<string, unknown>) {
  const { planIds, data } = await packData(input ?? {});
  return getPrisma().pack.create({ data: { ...data, items: { create: planIds.map((planId) => ({ planId })) } } });
}

export async function adminUpdatePack(id: string, input: Record<string, unknown>) {
  if (!(await getPrisma().pack.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError("Pack no encontrado");
  const { planIds, data } = await packData(input ?? {});
  return getPrisma().pack.update({ where: { id }, data: { ...data, items: { deleteMany: {}, create: planIds.map((planId) => ({ planId })) } } });
}

export async function adminDeletePack(id: string) {
  if (!(await getPrisma().pack.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError("Pack no encontrado");
  await getPrisma().pack.delete({ where: { id } });
}

/** Código que se anuncia en la tienda ("" para no anunciar ninguno). Debe ser un cupón público que exista. */
export async function adminSetCode(codigo: unknown) {
  const code = str(codigo, 40).toUpperCase();
  if (code) {
    const coupon = await getPrisma().coupon.findUnique({ where: { codigo: code }, select: { userId: true } });
    if (!coupon) throw new BadRequestError("Ese cupón no existe: créalo primero en Cupones");
    if (coupon.userId) throw new BadRequestError("Ese cupón es personal de un cliente: no se puede anunciar");
  }
  await getPrisma().siteSetting.upsert({ where: { key: PROMO_KEY }, create: { key: PROMO_KEY, value: { codigoDia: code } }, update: { value: { codigoDia: code } } });
  return { codigoDia: code };
}

export async function adminCode() {
  const row = await getPrisma().siteSetting.findUnique({ where: { key: PROMO_KEY } });
  const codigo = (row?.value as { codigoDia?: unknown } | null)?.codigoDia;
  return { codigoDia: typeof codigo === "string" ? codigo : "" };
}
