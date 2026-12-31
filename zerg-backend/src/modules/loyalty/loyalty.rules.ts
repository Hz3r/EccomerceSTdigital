import { getPrisma } from "../../config/database.js";
import { BadRequestError } from "../../errors/appError.js";

// Reglas del programa de puntos. Se guardan en site_settings (clave "loyalty") y se editan desde el
// panel; lo que no esté guardado usa estos valores por defecto.

export interface LoyaltyLevel {
  clave: string;
  nombre: string;
  /** Gasto mínimo (S/) en los últimos 12 meses para estar en el nivel */
  gastoMinimo: number;
  /** Puntos que gana por cada sol pagado */
  puntosPorSol: number;
  beneficios: string[];
}

export interface LoyaltyRules {
  activo: boolean;
  nombreMoneda: string;
  /** Cuántos puntos equivalen a S/ 1 de descuento */
  puntosPorSolDescuento: number;
  /** Mínimo de puntos para poder canjear */
  canjeMinimo: number;
  /** Tope del pedido que se puede pagar con puntos (%) */
  canjeMaxPorcentaje: number;
  /** Meses sin comprar tras los que vence el saldo (0 = no vencen) */
  mesesVencimiento: number;
  bonos: {
    primeraCompra: number;
    resena: number;
    whatsapp: number;
    /** Para quien invita, cuando su invitado recibe su primera compra */
    referidor: number;
    /** Para el invitado, al recibir su primera compra */
    referido: number;
  };
  /** Máximo de referidos premiados por cliente al mes (0 = sin límite) */
  referidosMaxMes: number;
  /** Puntos extra (%) por renovar una suscripción antes de que venza (0 = sin bono) */
  renovacionBonoPct: number;
  niveles: LoyaltyLevel[];
}

export const DEFAULT_RULES: LoyaltyRules = {
  activo: true,
  nombreMoneda: "Zcoins",
  puntosPorSolDescuento: 100,
  canjeMinimo: 500,
  canjeMaxPorcentaje: 30,
  mesesVencimiento: 6,
  bonos: { primeraCompra: 200, resena: 100, whatsapp: 100, referidor: 500, referido: 300 },
  referidosMaxMes: 10,
  renovacionBonoPct: 50,
  niveles: [
    { clave: "bronce", nombre: "Bronce", gastoMinimo: 0, puntosPorSol: 3, beneficios: ["Puntos en cada compra", "Bonos por reseñas verificadas"] },
    { clave: "plata", nombre: "Plata", gastoMinimo: 150, puntosPorSol: 4, beneficios: ["Más puntos por cada sol", "Acceso anticipado a ofertas"] },
    { clave: "oro", nombre: "Oro", gastoMinimo: 400, puntosPorSol: 5, beneficios: ["Aún más puntos por cada sol", "Soporte prioritario"] },
    { clave: "diamante", nombre: "Diamante", gastoMinimo: 900, puntosPorSol: 7, beneficios: ["El máximo de puntos por cada sol", "Regalos y precios preferentes"] },
  ],
};

const KEY = "loyalty";
const CACHE_MS = 30_000;
let cache: { rules: LoyaltyRules; at: number } | null = null;

const int = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
const num = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value * 100) / 100)) : fallback;
const str = (value: unknown, fallback: string, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : fallback);

/** Completa y acota lo guardado: lo que falte o venga mal usa el valor por defecto. */
export function normalizeRules(raw: unknown): LoyaltyRules {
  const input = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const bonos = input.bonos && typeof input.bonos === "object" ? (input.bonos as Record<string, unknown>) : {};
  const d = DEFAULT_RULES;

  let niveles = d.niveles;
  if (Array.isArray(input.niveles) && input.niveles.length > 0) {
    const parsed = input.niveles
      .filter((n): n is Record<string, unknown> => Boolean(n) && typeof n === "object")
      .slice(0, 8)
      .map((n, i) => {
        const nombre = str(n.nombre, `Nivel ${i + 1}`, 30);
        return {
          clave: str(n.clave, nombre, 30).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          nombre,
          gastoMinimo: num(n.gastoMinimo, 0, 0, 1_000_000),
          puntosPorSol: num(n.puntosPorSol, 1, 0, 100),
          beneficios: Array.isArray(n.beneficios)
            ? n.beneficios.filter((b): b is string => typeof b === "string" && Boolean(b.trim())).map((b) => b.trim().slice(0, 120)).slice(0, 6)
            : [],
        };
      })
      .sort((a, b) => a.gastoMinimo - b.gastoMinimo);
    if (parsed.length > 0) {
      // Siempre hay un nivel de entrada (gasto 0) para los clientes nuevos
      parsed[0]!.gastoMinimo = 0;
      niveles = parsed;
    }
  }

  return {
    activo: typeof input.activo === "boolean" ? input.activo : d.activo,
    nombreMoneda: str(input.nombreMoneda, d.nombreMoneda, 20),
    puntosPorSolDescuento: int(input.puntosPorSolDescuento, d.puntosPorSolDescuento, 1, 100_000),
    canjeMinimo: int(input.canjeMinimo, d.canjeMinimo, 0, 10_000_000),
    canjeMaxPorcentaje: int(input.canjeMaxPorcentaje, d.canjeMaxPorcentaje, 0, 90),
    mesesVencimiento: int(input.mesesVencimiento, d.mesesVencimiento, 0, 120),
    bonos: {
      primeraCompra: int(bonos.primeraCompra, d.bonos.primeraCompra, 0, 1_000_000),
      resena: int(bonos.resena, d.bonos.resena, 0, 1_000_000),
      whatsapp: int(bonos.whatsapp, d.bonos.whatsapp, 0, 1_000_000),
      referidor: int(bonos.referidor, d.bonos.referidor, 0, 1_000_000),
      referido: int(bonos.referido, d.bonos.referido, 0, 1_000_000),
    },
    referidosMaxMes: int(input.referidosMaxMes, d.referidosMaxMes, 0, 10_000),
    renovacionBonoPct: int(input.renovacionBonoPct, d.renovacionBonoPct, 0, 500),
    niveles,
  };
}

export async function getRules(): Promise<LoyaltyRules> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.rules;
  let rules = DEFAULT_RULES;
  try {
    const row = await getPrisma().siteSetting.findUnique({ where: { key: KEY } });
    rules = normalizeRules(row?.value);
  } catch (err) {
    console.error("[loyalty] No se pudieron leer las reglas; se usan las de por defecto:", (err as Error).message);
  }
  cache = { rules, at: Date.now() };
  return rules;
}

export async function updateRules(input: unknown): Promise<LoyaltyRules> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new BadRequestError("Datos no válidos");
  const rules = normalizeRules({ ...(await getRules()), ...(input as Record<string, unknown>) });
  await getPrisma().siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value: rules as object }, update: { value: rules as object } });
  cache = { rules, at: Date.now() };
  return rules;
}

/** Para pruebas. */
export function resetRulesCache(rules?: LoyaltyRules) {
  cache = rules ? { rules, at: Date.now() } : null;
}

// ==================== Cálculos puros ====================

/** Nivel que corresponde a un gasto de 12 meses, y el siguiente (si hay). */
export function levelFor(rules: LoyaltyRules, gasto: number) {
  let index = 0;
  rules.niveles.forEach((n, i) => {
    if (gasto >= n.gastoMinimo) index = i;
  });
  const nivel = rules.niveles[index]!;
  const siguiente = rules.niveles[index + 1] ?? null;
  return { nivel, siguiente, falta: siguiente ? Math.max(0, Math.round((siguiente.gastoMinimo - gasto) * 100) / 100) : 0 };
}

/** Puntos que da un monto pagado en un nivel. */
export const pointsFor = (monto: number, puntosPorSol: number) => Math.max(0, Math.floor(monto * puntosPorSol));

export const pointsToMoney = (rules: LoyaltyRules, puntos: number) => Math.floor((puntos / rules.puntosPorSolDescuento) * 100) / 100;

/**
 * Cuántos puntos se pueden canjear en un pedido: no más que el saldo ni que el tope (% del subtotal),
 * y nada si el saldo no llega al mínimo. Devuelve los puntos a usar y el descuento en soles.
 */
export function quoteRedeem(rules: LoyaltyRules, saldo: number, subtotal: number, solicitados?: number) {
  const maxPorTope = Math.floor(((subtotal * rules.canjeMaxPorcentaje) / 100) * rules.puntosPorSolDescuento);
  const disponible = !rules.activo || saldo < rules.canjeMinimo || saldo <= 0 ? 0 : Math.max(0, Math.min(saldo, maxPorTope));
  const pedido = solicitados === undefined ? disponible : Math.max(0, Math.floor(solicitados));
  const puntos = Math.min(pedido, disponible);
  return { puntos, descuento: pointsToMoney(rules, puntos), maximo: disponible, descuentoMaximo: pointsToMoney(rules, disponible) };
}
