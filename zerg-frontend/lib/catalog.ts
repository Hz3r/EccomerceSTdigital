import type { Plan, Product } from "@/types";

const PEN = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Precios en soles peruanos: S/ 24.90
export function formatPrice(value: number) {
  return `S/ ${PEN.format(value)}`;
}

/** Duración y perfiles del plan para mostrar: "1 mes · 1 perfil" (sin perfiles: solo la duración). */
export function planLabel(plan?: { duracion?: string; perfiles?: string | null } | null) {
  return [plan?.duracion, plan?.perfiles].filter(Boolean).join(" · ");
}

/** Sin stock: marcado como no disponible en el admin o con stock 0. */
export function isSoldOut(product: Pick<Product, "disponible" | "stock">) {
  return product.disponible === false || product.stock === 0;
}

/** Texto del aviso de agotado (personalizable en el admin). */
export function soldOutLabel(product: Pick<Product, "mensajeAgotado">) {
  return product.mensajeAgotado?.trim() || "Agotado";
}

/** "12 disponibles" / "1 disponible" si el admin puso un número; si no, null. */
export function stockLabel(product: Pick<Product, "stock" | "disponible">) {
  if (isSoldOut(product) || product.stock == null) return null;
  return `${product.stock} ${product.stock === 1 ? "disponible" : "disponibles"}`;
}

export function activePlans(product: Product): Plan[] {
  return (product.plans ?? []).filter((p) => p.isActivo);
}

export function cheapestPlan(product: Product): Plan | undefined {
  return activePlans(product).reduce<Plan | undefined>(
    (min, p) => (!min || p.precio < min.precio ? p : min),
    undefined
  );
}

export function discountPercent(plan: Pick<Plan, "precio" | "precioOriginal">) {
  if (!plan.precioOriginal || plan.precioOriginal <= plan.precio) return 0;
  return Math.round(((plan.precioOriginal - plan.precio) / plan.precioOriginal) * 100);
}

export function bestDiscount(product: Product) {
  return Math.max(0, ...activePlans(product).map(discountPercent));
}

export function averageRating(product: Product) {
  const reviews = (product.reviews ?? []).filter((r) => r.isApproved);
  if (reviews.length === 0) return null;
  return {
    value: reviews.reduce((sum, r) => sum + r.puntuacion, 0) / reviews.length,
    count: reviews.length,
  };
}

// Colores de portada para productos sin imagen: se elige uno estable a partir del slug.
const COVERS = [
  { from: "#0c1f1a", to: "#17493c", accent: "#0be08f" },
  { from: "#12302a", to: "#1f5a4a", accent: "#ffd000" },
  { from: "#0d2420", to: "#1b4d40", accent: "#01f1c4" },
  { from: "#10261f", to: "#23604f", accent: "#0be08f" },
  { from: "#0e1513", to: "#26332f", accent: "#ffd000" },
  { from: "#0b1a22", to: "#173f5c", accent: "#01f1c4" },
];

export function coverFor(slug: string) {
  let hash = 0;
  for (const ch of slug) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return COVERS[hash % COVERS.length];
}

// Texto sin tildes ni mayúsculas: "musica" encuentra "Música".
export function normalizeText(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** El producto coincide con todas las palabras de la búsqueda (nombre, descripción o categoría). */
export function matchesQuery(product: Product, query: string) {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalizeText(`${product.nombre} ${product.descripcion ?? ""} ${product.category?.nombre ?? ""}`);
  return words.every((w) => haystack.includes(w));
}
