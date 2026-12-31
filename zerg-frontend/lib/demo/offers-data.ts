// DATOS DE DEMOSTRACIÓN de ofertas y cupones (rama v2, etapa visual).
import { mockProducts } from "@/lib/mock-data";
import type { Plan, Product } from "@/types";

const find = (slug: string): Product => mockProducts.find((p) => p.slug === slug) ?? mockProducts[0];
const HOUR = 3_600_000;

// ==================== Ofertas relámpago ====================

export interface FlashSale {
  id: string;
  product: Product;
  plan: Plan;
  precio: number;
  /** Horas que le quedan desde que se abre la página */
  horas: number;
  unidades: number;
  vendidas: number;
  /** Con backend: instante exacto en que termina */
  termina?: string;
}

const flash = (id: string, slug: string, planIndex: number, precio: number, horas: number, unidades: number, vendidas: number): FlashSale => {
  const product = find(slug);
  const plans = product.plans ?? [];
  return { id, product, plan: plans[planIndex] ?? plans[0], precio, horas, unidades, vendidas };
};

export const FLASH_SALES: FlashSale[] = [
  flash("f1", "netflix-premium", 1, 54.9, 2.2, 40, 31),
  flash("f2", "spotify-premium", 0, 9.9, 5.5, 60, 22),
  flash("f3", "disney-plus", 1, 37.9, 9, 30, 27),
  flash("f4", "youtube-premium", 1, 69.9, 20, 25, 6),
];

/** Fin de una oferta, contado desde `desde` (el momento en que se abrió la página). */
export const endsAt = (horas: number, desde: number) => new Date(desde + horas * HOUR);

/** Fin del día de hoy (la oferta del día cambia a medianoche). */
export const endOfToday = () => {
  const date = new Date();
  date.setHours(23, 59, 59, 999);
  return date;
};

export type Deal = FlashSale & { titulo: string; motivo: string };
// Con backend la fija el servidor (applyLiveOffers); null = hoy no hay oferta del día
export let DEAL_OF_DAY: Deal | null = { ...flash("dia", "max-hbo", 1, 79.9, 0, 50, 36), titulo: "Oferta del día", motivo: "Estreno de temporada: 6 meses de Max al precio más bajo del mes." };

export const percentOff = (precio: number, antes: number) => Math.max(0, Math.round((1 - precio / antes) * 100));

// ==================== Packs ====================

export interface Pack {
  id: string;
  nombre: string;
  descripcion: string;
  items: { product: Product; plan: Plan }[];
  precio: number;
  etiqueta?: string;
}

const pack = (id: string, nombre: string, descripcion: string, slugs: string[], precio: number, etiqueta?: string): Pack => ({
  id,
  nombre,
  descripcion,
  items: slugs.map((slug) => ({ product: find(slug), plan: (find(slug).plans ?? [])[0] })),
  precio,
  etiqueta,
});

export const PACKS: Pack[] = [
  pack("p1", "Pack Maratón", "Todo el streaming que necesitas para el fin de semana.", ["netflix-premium", "disney-plus", "max-hbo"], 49.9, "Más vendido"),
  pack("p2", "Pack Música + Video", "Tu música sin anuncios y YouTube sin interrupciones.", ["spotify-premium", "youtube-premium"], 25.9),
  pack("p3", "Pack Anime", "Anime en estreno simultáneo y las series del momento.", ["crunchyroll", "netflix-premium"], 31.9, "Nuevo"),
];

export const packFullPrice = (p: Pack) => p.items.reduce((sum, i) => sum + i.plan.precio, 0);

// ==================== Cupones ====================

export interface Coupon {
  id: string;
  codigo: string;
  titulo: string;
  tipo: "monto" | "porcentaje";
  valor: number;
  /** Tope del descuento cuando es porcentaje */
  tope?: number;
  /** Compra mínima (S/) */
  minimo: number;
  /** Días que faltan para que venza (negativo = vencido) */
  dias: number;
  origen: string;
  estado: "disponible" | "usado";
}

/** Código público del día: lo puede usar cualquiera, aunque no lo tenga en "Mis cupones". */
export let CODE_OF_DAY: Coupon | null = { id: "dia", codigo: "ZERG10", titulo: "10% de descuento", tipo: "porcentaje", valor: 10, tope: 15, minimo: 30, dias: 0, origen: "Código del día", estado: "disponible" };

/** Códigos secretos que se pueden canjear en "Mis cupones" (se publican en redes). */
export const SECRET_CODES: Record<string, Coupon> = {
  TIKTOK5: { id: "tiktok5", codigo: "TIKTOK5", titulo: "S/ 5 de descuento", tipo: "monto", valor: 5, minimo: 25, dias: 7, origen: "Código de TikTok", estado: "disponible" },
  NAVIDAD15: { id: "navidad15", codigo: "NAVIDAD15", titulo: "15% de descuento", tipo: "porcentaje", valor: 15, tope: 25, minimo: 50, dias: 10, origen: "Campaña de Navidad", estado: "disponible" },
};

export const DEMO_COUPONS: Record<string, Coupon[]> = {
  visitante: [],
  nuevo: [{ id: "n1", codigo: "HOLA-ANA", titulo: "S/ 5 en tu primera compra", tipo: "monto", valor: 5, minimo: 20, dias: 14, origen: "Bienvenida", estado: "disponible" }],
  activo: [
    { id: "a1", codigo: "CAJA-8K2", titulo: "S/ 8 de descuento", tipo: "monto", valor: 8, minimo: 30, dias: 27, origen: "Caja de cupones", estado: "disponible" },
    { id: "a2", codigo: "VUELVE-12", titulo: "12% en tu próxima compra", tipo: "porcentaje", valor: 12, tope: 20, minimo: 40, dias: 2, origen: "Carrito pendiente", estado: "disponible" },
    { id: "a3", codigo: "RESENA-3", titulo: "S/ 3 de descuento", tipo: "monto", valor: 3, minimo: 15, dias: 20, origen: "Gracias por tu reseña", estado: "disponible" },
    { id: "a4", codigo: "ORO-NOV", titulo: "S/ 10 de descuento", tipo: "monto", valor: 10, minimo: 40, dias: 12, origen: "Rango Oro", estado: "usado" },
    { id: "a5", codigo: "CYBER-20", titulo: "20% de descuento", tipo: "porcentaje", valor: 20, tope: 30, minimo: 60, dias: -9, origen: "CyberWow", estado: "disponible" },
  ],
  top: [
    { id: "t1", codigo: "CUMPLE-CARLA", titulo: "S/ 15 por tu cumpleaños", tipo: "monto", valor: 15, minimo: 30, dias: 5, origen: "Cumpleaños", estado: "disponible" },
    { id: "t2", codigo: "RULETA-15", titulo: "S/ 15 de descuento", tipo: "monto", valor: 15, minimo: 45, dias: 22, origen: "Ruleta épica", estado: "disponible" },
    { id: "t3", codigo: "DIAMANTE-DIC", titulo: "20% en cualquier plan", tipo: "porcentaje", valor: 20, tope: 40, minimo: 0, dias: 12, origen: "Rango Diamante", estado: "disponible" },
    { id: "t4", codigo: "FIEL-1A", titulo: "S/ 20 por tu primer año", tipo: "monto", valor: 20, minimo: 50, dias: 40, origen: "Aniversario", estado: "usado" },
  ],
};

export const isExpired = (coupon: Coupon) => coupon.dias < 0;
export const couponUsable = (coupon: Coupon) => coupon.estado === "disponible" && !isExpired(coupon);

/** Descuento en soles que da un cupón sobre un subtotal (0 si no llega al mínimo). */
export function couponDiscount(coupon: Coupon, subtotal: number) {
  if (subtotal < coupon.minimo) return 0;
  const raw = coupon.tipo === "monto" ? coupon.valor : Math.min((subtotal * coupon.valor) / 100, coupon.tope ?? Infinity);
  return Math.round(Math.min(raw, subtotal) * 100) / 100;
}

export function couponRule(coupon: Coupon) {
  const parts = [coupon.minimo > 0 ? `Compra mínima S/ ${coupon.minimo}` : "Sin compra mínima"];
  if (coupon.tipo === "porcentaje" && coupon.tope) parts.push(`tope S/ ${coupon.tope}`);
  return parts.join(" · ");
}

export function couponExpiry(coupon: Coupon) {
  if (coupon.dias < 0) return `Venció hace ${-coupon.dias} ${coupon.dias === -1 ? "día" : "días"}`;
  if (coupon.dias === 0) return "Vence hoy";
  if (coupon.dias === 1) return "Vence mañana";
  return `Vence en ${coupon.dias} días`;
}

// ==================== Precio de miembro ====================
/** Descuento (%) en todos los planes según el rango de la temporada */
export const MEMBER_DISCOUNT: Record<string, number> = { plata: 2, oro: 5, platino: 7, diamante: 10 };

// ==================== Ofertas reales ====================
// Con backend, las ofertas, los packs y el código del día salen del panel: se cambian estas mismas listas.

/** Fin de una oferta: el real si viene del servidor; si no, contado desde que se abrió la página. */
export const saleEnd = (sale: FlashSale, desde: number) => (sale.termina ? new Date(sale.termina) : endsAt(sale.horas, desde));
export const dealEnd = () => (DEAL_OF_DAY?.termina ? new Date(DEAL_OF_DAY.termina) : endOfToday());

interface LiveOffer {
  id: string;
  titulo: string | null;
  motivo: string | null;
  destacada: boolean;
  precio: number;
  terminaEn: string;
  unidades: number;
  vendidas: number;
  plan: Plan;
  product: Product;
}
export interface LiveOffers {
  ofertas: LiveOffer[];
  packs: { id: string; nombre: string; descripcion: string; etiqueta: string | null; precio: number; items: { plan: Plan; product: Product }[] }[];
  codigoDia: { codigo: string; titulo: string; tipo: "MONTO" | "PORCENTAJE"; valor: number; tope: number | null; minimo: number; venceEn: string | null } | null;
}

/** Sin datos de ejemplo: lo que se ve mientras llegan las ofertas reales. */
function clearOffers() {
  FLASH_SALES.splice(0, FLASH_SALES.length);
  PACKS.splice(0, PACKS.length);
  DEAL_OF_DAY = null;
  CODE_OF_DAY = null;
}

// Con backend no se enseñan ofertas de ejemplo mientras llegan las reales (igual en el servidor y en el navegador)
if (process.env.NEXT_PUBLIC_USE_MOCKS !== "true" && process.env.NEXT_PUBLIC_API_URL) clearOffers();

export function applyLiveOffers(data: LiveOffers, now = Date.now()) {
  const toSale = (o: LiveOffer): FlashSale => ({ id: o.id, product: o.product, plan: o.plan, precio: o.precio, horas: Math.max(0, (new Date(o.terminaEn).getTime() - now) / HOUR), unidades: o.unidades, vendidas: o.vendidas, termina: o.terminaEn });
  const featured = data.ofertas.find((o) => o.destacada);
  DEAL_OF_DAY = featured ? { ...toSale(featured), titulo: featured.titulo || "Oferta del día", motivo: featured.motivo ?? "" } : null;
  FLASH_SALES.splice(0, FLASH_SALES.length, ...data.ofertas.filter((o) => o !== featured).map(toSale));
  PACKS.splice(0, PACKS.length, ...data.packs.map((p) => ({ id: p.id, nombre: p.nombre, descripcion: p.descripcion, items: p.items, precio: p.precio, etiqueta: p.etiqueta ?? undefined })));
  const code = data.codigoDia;
  CODE_OF_DAY = code
    ? {
        id: code.codigo,
        codigo: code.codigo,
        titulo: code.titulo,
        tipo: code.tipo === "MONTO" ? "monto" : "porcentaje",
        valor: code.valor,
        tope: code.tope ?? undefined,
        minimo: code.minimo,
        dias: code.venceEn ? Math.floor((new Date(code.venceEn).getTime() - now) / (24 * HOUR)) : 365,
        origen: "Código del día",
        estado: "disponible",
      }
    : null;
}
