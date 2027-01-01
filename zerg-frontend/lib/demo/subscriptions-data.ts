// DATOS DE DEMOSTRACIÓN de suscripciones y renovación (rama v2, etapa visual).
import { mockProducts } from "@/lib/mock-data";
import type { Plan, Product } from "@/types";

export interface DemoSubscription {
  id: string;
  productSlug: string;
  /** Posición del plan contratado dentro de los planes del producto */
  planIndex: number;
  perfil: string;
  /** Días que faltan para vencer (negativo = venció hace N días) */
  diasRestantes: number;
  /** Renovaciones seguidas sin dejarla vencer */
  racha: number;
  // ---- Solo con backend (suscripciones reales de la cuenta) ----
  /** El producto con sus planes, tal como está en la tienda */
  product?: Product;
  /** Pedido de renovación ya hecho y aún sin entregar */
  renovacion?: string | null;
  /** Zcoins que da renovar con cada plan (id del plan → base y bono por hacerlo a tiempo) */
  opciones?: Record<string, { base: number; bono: number }>;
}

export const DEMO_SUBSCRIPTIONS: Record<string, DemoSubscription[]> = {
  visitante: [],
  nuevo: [],
  activo: [
    { id: "s1", productSlug: "netflix-premium", planIndex: 0, perfil: "Perfil 3 · PIN 4821", diasRestantes: 3, racha: 4 },
    { id: "s2", productSlug: "spotify-premium", planIndex: 1, perfil: "Cuenta individual", diasRestantes: 41, racha: 1 },
    { id: "s3", productSlug: "disney-plus", planIndex: 0, perfil: "Perfil 2", diasRestantes: -2, racha: 0 },
  ],
  top: [
    { id: "t1", productSlug: "max-hbo", planIndex: 0, perfil: "Perfil 1", diasRestantes: 0, racha: 7 },
    { id: "t2", productSlug: "netflix-premium", planIndex: 2, perfil: "Perfil 1 · PIN 1190", diasRestantes: 96, racha: 2 },
    { id: "t3", productSlug: "youtube-premium", planIndex: 1, perfil: "Cuenta individual", diasRestantes: 6, racha: 3 },
    { id: "t4", productSlug: "spotify-premium", planIndex: 2, perfil: "Cuenta individual", diasRestantes: 210, racha: 1 },
    { id: "t5", productSlug: "crunchyroll", planIndex: 0, perfil: "Perfil 4", diasRestantes: 18, racha: 5 },
  ],
};

export const productOf = (sub: DemoSubscription): Product => sub.product ?? mockProducts.find((p) => p.slug === sub.productSlug) ?? mockProducts[0];
export const planOf = (sub: DemoSubscription): Plan => {
  const plans = productOf(sub).plans ?? [];
  return plans[sub.planIndex] ?? plans[0];
};

/** "3 meses" → 3 */
export const monthsOf = (plan: Pick<Plan, "duracion">) => Math.max(1, parseInt(plan.duracion, 10) || 1);
export const DAYS_PER_MONTH = 30;

export type SubStatus = "vencido" | "hoy" | "urgente" | "pronto" | "activo";

export function statusOf(dias: number): SubStatus {
  if (dias < 0) return "vencido";
  if (dias === 0) return "hoy";
  if (dias <= 3) return "urgente";
  if (dias <= 7) return "pronto";
  return "activo";
}

// Con la renovación ya pedida no hay nada que recordarle al cliente
export const needsAttention = (sub: DemoSubscription) => !sub.renovacion && statusOf(sub.diasRestantes) !== "activo";

export function statusText(dias: number) {
  if (dias < -1) return `Venció hace ${-dias} días`;
  if (dias === -1) return "Venció ayer";
  if (dias === 0) return "Vence hoy";
  if (dias === 1) return "Vence mañana";
  return `Vence en ${dias} días`;
}

export const dateIn = (dias: number) => new Date(Date.now() + dias * 86_400_000);
export const formatDate = (date: Date) => date.toLocaleDateString("es-PE", { day: "numeric", month: "long", year: "numeric" });

// Reglas de ejemplo de la renovación
/** Zcoins por cada sol pagado */
export const COINS_PER_SOL = 3;
/** Bono por renovar antes de que venza */
export let EARLY_BONUS = 0.5;
/** Con backend: el bono por renovar a tiempo es el del panel. */
export const applyLiveRenewalBonus = (pct: number | undefined) => {
  if (typeof pct === "number") EARLY_BONUS = pct / 100;
};
/** Renovaciones seguidas para el precio de cliente fiel, y su descuento */
export const LOYAL_STREAK = 6;
export const LOYAL_DISCOUNT = 0.05;

/** Lo que cuesta y lo que da renovar con un plan. */
export function renewalQuote(sub: DemoSubscription, plan: Plan) {
  const meses0 = monthsOf(plan);
  // Suscripción real: el precio es el del plan y los Zcoins los calcula el backend
  if (sub.opciones) {
    const { base = 0, bono = 0 } = sub.opciones[plan.id] ?? {};
    return { precio: plan.precio, descuentoFiel: 0, meses: meses0, aTiempo: sub.diasRestantes >= 0, base, bono, zcoins: base + bono, nuevosDias: Math.max(0, sub.diasRestantes) + meses0 * DAYS_PER_MONTH, mensual: plan.precio / meses0 };
  }
  const fiel = sub.racha >= LOYAL_STREAK;
  const precio = Math.round(plan.precio * (fiel ? 1 - LOYAL_DISCOUNT : 1) * 100) / 100;
  const meses = monthsOf(plan);
  const aTiempo = sub.diasRestantes >= 0;
  const base = Math.floor(precio * COINS_PER_SOL);
  const bono = aTiempo ? Math.floor(base * EARLY_BONUS) : 0;
  // Los días que aún le quedan no se pierden: se suman al nuevo periodo
  const nuevosDias = Math.max(0, sub.diasRestantes) + meses * DAYS_PER_MONTH;
  const mensual = plan.precio / meses;
  return { precio, descuentoFiel: fiel ? Math.round((plan.precio - precio) * 100) / 100 : 0, meses, aTiempo, base, bono, zcoins: base + bono, nuevosDias, mensual };
}

/** Avisos que el backend envía de verdad hoy (web y correo). */
export const LIVE_REMINDERS = [
  { cuando: "7 días antes", canal: "Correo", texto: "Un aviso con el botón para renovar, también en tus notificaciones de la tienda." },
  { cuando: "3 días antes", canal: "Correo", texto: "El recordatorio con tu bono por renovar a tiempo." },
  { cuando: "El último día", canal: "Correo", texto: "El último aviso antes de que venza." },
];

// Cómo avisamos antes del vencimiento (para explicarlo en la página)
export const REMINDERS = [
  { cuando: "7 días antes", canal: "Correo", texto: "Un resumen de lo que vence y el botón para renovar." },
  { cuando: "3 días antes", canal: "WhatsApp", texto: "Un mensaje con tu enlace de renovación en 1 clic." },
  { cuando: "El último día", canal: "WhatsApp y web", texto: "El último aviso, con el bono por renovar a tiempo." },
  { cuando: "Si venció", canal: "Correo", texto: "Una oferta para reactivarla durante 7 días." },
];
