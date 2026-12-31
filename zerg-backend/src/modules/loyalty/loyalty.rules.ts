import { getPrisma } from "../../config/database.js";
import { BadRequestError } from "../../errors/appError.js";

// Reglas del programa de puntos. Se guardan en site_settings (clave "loyalty") y se editan desde el
// panel; lo que no esté guardado usa estos valores por defecto.

export interface LoyaltyLevel {
  clave: string;
  nombre: string;
  /** Compras de la temporada (el mes en curso, S/) para alcanzar el rango */
  gastoMinimo: number;
  /** Puntos que regala al alcanzarlo, una vez por temporada */
  bono: number;
  /** Puntos que gana por cada sol pagado */
  puntosPorSol: number;
  beneficios: string[];
}

export interface CouponReward {
  clave: string;
  nombre: string;
  /** Puntos que cuesta */
  costo: number;
  /** Descuento del cupón (S/) */
  valor: number;
  /** Compra mínima para usarlo (S/) */
  minimo: number;
  /** Días que dura el cupón */
  dias: number;
}

export interface GamePrize {
  id: string;
  /** Texto corto para la ruleta o la casilla */
  etiqueta: string;
  sub?: string;
  nombre: string;
  /** Zcoins que suma al saldo (0 si el premio es un cupón) */
  zcoins: number;
  /** Valor en soles del cupón que entrega (0 si el premio son Zcoins) */
  cupon: number;
  /** Cuanto más alto, más probable */
  peso: number;
  color: string;
  mayor?: boolean;
}

export interface GameRule {
  clave: string;
  nombre: string;
  tipo: "ruleta" | "caja" | "raspa";
  detalle: string;
  descripcion: string;
  costo: number;
  /** Clave del rango mínimo para jugar (sin valor: cualquiera) */
  rangoMinimo?: string;
  premios: GamePrize[];
  /** Raspa y gana: % de partidas en que coinciden las tres casillas, y Zcoins de consuelo si no */
  probabilidad?: number;
  consuelo?: number;
}

export interface RaffleRule {
  clave: string;
  nombre: string;
  frecuencia: "diario" | "semanal";
  /** Zcoins por ticket */
  costo: number;
  /** Zcoins que pone la tienda en cada pozo */
  pozoBase: number;
  /** % de lo pagado en tickets que va al pozo */
  pozoPorcentaje: number;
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
  /** Puntos del check-in diario según el día de la racha (posición 0 = día 1; se repite cada 7 días) */
  checkin: number[];
  /** Premios por mantener la racha de check-in */
  rachaMetas: { dias: number; premio: number }[];
  /** Misiones de la semana (lunes a domingo): cuánto hay que hacer y qué pagan. Con premio 0 no se muestran */
  misiones: Record<string, { meta: number; premio: number }>;
  /** Zcoins para el 1.º, 2.º y 3.º del ranking al cerrar cada mes */
  rankingPremios: number[];
  /** Zcoins que da cada insignia la primera vez que se consigue (0 = sin premio) */
  insignias: Record<string, number>;
  /** Regalos por antigüedad: meses desde la primera compra recibida → Zcoins */
  antiguedad: { meses: number; premio: number }[];
  /** Metas de invitados del mes: al llegar a `amigos` con su primera compra recibida, `premio` extra */
  referidosMetas: { amigos: number; premio: number }[];
  /** Cupones que se canjean con puntos */
  canjesCupon: CouponReward[];
  juegos: GameRule[];
  sorteos: RaffleRule[];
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
  checkin: [5, 5, 15, 15, 15, 15, 50],
  rachaMetas: [
    { dias: 7, premio: 60 },
    { dias: 14, premio: 120 },
    { dias: 21, premio: 200 },
    { dias: 30, premio: 400 },
  ],
  misiones: { checkin: { meta: 5, premio: 40 }, compra: { meta: 1, premio: 100 }, categorias: { meta: 2, premio: 200 }, resena: { meta: 1, premio: 50 }, invita: { meta: 1, premio: 150 } },
  rankingPremios: [2000, 1000, 500],
  insignias: { primera: 50, cinefilo: 100, racha7: 60, critico: 100, embajador: 300, fiel: 500, coleccionista: 100, cima: 400 },
  antiguedad: [
    { meses: 1, premio: 100 },
    { meses: 3, premio: 150 },
    { meses: 6, premio: 300 },
    { meses: 12, premio: 600 },
    { meses: 24, premio: 1000 },
  ],
  referidosMetas: [
    { amigos: 3, premio: 300 },
    { amigos: 5, premio: 700 },
    { amigos: 10, premio: 1500 },
  ],
  canjesCupon: [
    { clave: "cupon-5", nombre: "Cupón S/ 5", costo: 500, valor: 5, minimo: 20, dias: 30 },
    { clave: "cupon-10", nombre: "Cupón S/ 10", costo: 950, valor: 10, minimo: 40, dias: 30 },
  ],
  // Premios en Zcoins o cupones; lo que se espera ganar siempre es menos de lo que cuesta jugar
  juegos: [
    {
      clave: "caja-cupones", nombre: "Caja de cupones", tipo: "caja", costo: 380,
      detalle: "Cupón de S/ 2 a S/ 8", descripcion: "Ábrela y llévate un cupón al azar para tu próxima compra. Siempre ganas algo.",
      premios: [
        { id: "c2", etiqueta: "S/ 2", nombre: "Cupón de S/ 2", zcoins: 0, cupon: 2, peso: 45, color: "#0a9e78" },
        { id: "c3", etiqueta: "S/ 3", nombre: "Cupón de S/ 3", zcoins: 0, cupon: 3, peso: 30, color: "#0b5fa8" },
        { id: "c5", etiqueta: "S/ 5", nombre: "Cupón de S/ 5", zcoins: 0, cupon: 5, peso: 18, color: "#7a4a12" },
        { id: "c8", etiqueta: "S/ 8", nombre: "Cupón de S/ 8", zcoins: 0, cupon: 8, peso: 7, color: "#8a1c7c", mayor: true },
      ],
    },
    {
      clave: "caja-magica", nombre: "Caja mágica", tipo: "caja", costo: 420,
      detalle: "Zcoins o cupones", descripcion: "Premios al azar: Zcoins o un cupón para tu próxima compra.",
      premios: [
        { id: "z100", etiqueta: "100", nombre: "100 Zcoins", zcoins: 100, cupon: 0, peso: 36, color: "#0a9e78" },
        { id: "z250", etiqueta: "250", nombre: "250 Zcoins", zcoins: 250, cupon: 0, peso: 28, color: "#4b2fb8" },
        { id: "c3", etiqueta: "S/ 3", nombre: "Cupón de S/ 3", zcoins: 0, cupon: 3, peso: 20, color: "#0b5fa8" },
        { id: "z600", etiqueta: "600", nombre: "600 Zcoins", zcoins: 600, cupon: 0, peso: 12, color: "#7a4a12" },
        { id: "z1500", etiqueta: "1 500", nombre: "1 500 Zcoins", zcoins: 1500, cupon: 0, peso: 4, color: "#b3122b", mayor: true },
      ],
    },
    {
      clave: "raspa", nombre: "Raspa y gana", tipo: "raspa", costo: 700, probabilidad: 35, consuelo: 150,
      detalle: "Hasta S/ 20 en cupones", descripcion: "Raspa las tres casillas. Si coinciden, el premio es tuyo.",
      premios: [
        { id: "c5", etiqueta: "S/ 5", nombre: "Cupón de S/ 5", zcoins: 0, cupon: 5, peso: 60, color: "#0b5fa8" },
        { id: "c10", etiqueta: "S/ 10", nombre: "Cupón de S/ 10", zcoins: 0, cupon: 10, peso: 30, color: "#8a1c7c" },
        { id: "c20", etiqueta: "S/ 20", nombre: "Cupón de S/ 20", zcoins: 0, cupon: 20, peso: 10, color: "#b3122b", mayor: true },
      ],
    },
    {
      clave: "ruleta", nombre: "Ruleta épica", tipo: "ruleta", costo: 1200, rangoMinimo: "plata",
      detalle: "Premio mayor: 2 000 Zcoins", descripcion: "Un giro en la ruleta con los premios más grandes de la temporada.",
      premios: [
        { id: "z300", etiqueta: "300", sub: "Zcoins", nombre: "300 Zcoins", zcoins: 300, cupon: 0, peso: 26, color: "#0a9e78" },
        { id: "c5", etiqueta: "S/ 5", sub: "cupón", nombre: "Cupón de S/ 5", zcoins: 0, cupon: 5, peso: 18, color: "#0b5fa8" },
        { id: "z800", etiqueta: "800", sub: "Zcoins", nombre: "800 Zcoins", zcoins: 800, cupon: 0, peso: 16, color: "#b45309" },
        { id: "c10", etiqueta: "S/ 10", sub: "cupón", nombre: "Cupón de S/ 10", zcoins: 0, cupon: 10, peso: 10, color: "#8a1c7c" },
        { id: "z2000", etiqueta: "2 000", sub: "Zcoins", nombre: "2 000 Zcoins", zcoins: 2000, cupon: 0, peso: 6, color: "#0a7a9e", mayor: true },
        { id: "z1000", etiqueta: "1 000", sub: "Zcoins", nombre: "1 000 Zcoins", zcoins: 1000, cupon: 0, peso: 7, color: "#b3122b" },
        { id: "z500", etiqueta: "500", sub: "Zcoins", nombre: "500 Zcoins", zcoins: 500, cupon: 0, peso: 15, color: "#4b2fb8" },
        { id: "c20", etiqueta: "S/ 20", sub: "cupón", nombre: "Cupón de S/ 20", zcoins: 0, cupon: 20, peso: 2, color: "#15803d", mayor: true },
      ],
    },
  ],
  // El premio es el pozo: lo que pone la tienda más una parte de los tickets vendidos
  sorteos: [
    { clave: "sorteo-diario", nombre: "Sorteo diario", frecuencia: "diario", costo: 60, pozoBase: 300, pozoPorcentaje: 80 },
    { clave: "sorteo-semanal", nombre: "Sorteo semanal", frecuencia: "semanal", costo: 100, pozoBase: 1500, pozoPorcentaje: 80 },
  ],
  // Rangos de la temporada: se reinician cada mes
  niveles: [
    { clave: "bronce", nombre: "Bronce", gastoMinimo: 0, puntosPorSol: 3, bono: 0, beneficios: ["Check-in diario con racha", "Canje de puntos por cupones"] },
    { clave: "plata", nombre: "Plata", gastoMinimo: 60, puntosPorSol: 4, bono: 300, beneficios: [] },
    { clave: "oro", nombre: "Oro", gastoMinimo: 150, puntosPorSol: 5, bono: 500, beneficios: [] },
    { clave: "platino", nombre: "Platino", gastoMinimo: 300, puntosPorSol: 6, bono: 700, beneficios: [] },
    { clave: "diamante", nombre: "Diamante", gastoMinimo: 600, puntosPorSol: 7, bono: 900, beneficios: [] },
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

const slug = (value: unknown, fallback: string) => str(value, fallback, 30).toLowerCase().replace(/[^a-z0-9]+/g, "-");

function parseGame(value: unknown): GameRule | null {
  const g = value as Record<string, unknown> | null;
  if (!g || typeof g.costo !== "number" || g.costo < 1 || (g.tipo !== "ruleta" && g.tipo !== "caja" && g.tipo !== "raspa") || !Array.isArray(g.premios)) return null;
  const premios = g.premios
    .slice(0, 12)
    .map((v, i): GamePrize | null => {
      const p = v as Record<string, unknown> | null;
      if (!p || typeof p.peso !== "number" || p.peso <= 0) return null;
      const zcoins = int(p.zcoins, 0, 0, 10_000_000);
      const cupon = num(p.cupon, 0, 0, 10_000);
      if ((zcoins > 0) === (cupon > 0)) return null;
      const nombre = str(p.nombre, zcoins > 0 ? `${zcoins} Zcoins` : `Cupón de S/ ${cupon}`, 40);
      return {
        id: slug(p.id, `p${i + 1}`),
        etiqueta: str(p.etiqueta, nombre, 12),
        ...(typeof p.sub === "string" && p.sub.trim() ? { sub: p.sub.trim().slice(0, 12) } : {}),
        nombre,
        zcoins,
        cupon,
        peso: num(p.peso, 1, 0.01, 10_000),
        color: typeof p.color === "string" && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#0a9e78",
        ...(p.mayor === true ? { mayor: true } : {}),
      };
    })
    .filter((p): p is GamePrize => p !== null);
  if (premios.length < 2) return null;
  const nombre = str(g.nombre, "Juego", 40);
  return {
    clave: slug(g.clave, nombre),
    nombre,
    tipo: g.tipo,
    detalle: str(g.detalle, "", 60),
    descripcion: str(g.descripcion, "", 200),
    costo: Math.min(10_000_000, Math.round(g.costo)),
    ...(typeof g.rangoMinimo === "string" && g.rangoMinimo ? { rangoMinimo: g.rangoMinimo.slice(0, 30) } : {}),
    premios,
    ...(g.tipo === "raspa" ? { probabilidad: int(g.probabilidad, 35, 0, 100), consuelo: int(g.consuelo, 0, 0, 1_000_000) } : {}),
  };
}

/** Zcoins que se espera ganar en una partida, contando cada cupón a su valor en puntos. */
export function expectedPrize(rules: LoyaltyRules, game: GameRule) {
  const total = game.premios.reduce((sum, p) => sum + p.peso, 0);
  const average = game.premios.reduce((sum, p) => sum + (p.peso / total) * (p.zcoins + p.cupon * rules.puntosPorSolDescuento), 0);
  if (game.tipo !== "raspa") return average;
  const win = (game.probabilidad ?? 0) / 100;
  return win * average + (1 - win) * (game.consuelo ?? 0);
}

/** Lista guardada, ya validada; si falta, viene vacía o (con `exact`) no tiene ese tamaño, la de por defecto. */
function list<T>(value: unknown, fallback: T[], max: number, parse: (item: unknown) => T | null, exact?: number): T[] {
  if (!Array.isArray(value)) return fallback;
  const parsed = value.slice(0, max).map(parse).filter((item): item is T => item !== null);
  return parsed.length === 0 || (exact && parsed.length !== exact) ? fallback : parsed;
}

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
          bono: int(n.bono, 0, 0, 1_000_000),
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
    checkin: list(input.checkin, d.checkin, 7, (v) => (typeof v === "number" && Number.isFinite(v) ? Math.min(100_000, Math.max(0, Math.round(v))) : null), 7),
    rachaMetas: list(input.rachaMetas, d.rachaMetas, 8, (v) => {
      const m = v as { dias?: unknown; premio?: unknown } | null;
      return m && typeof m.dias === "number" && typeof m.premio === "number" && m.dias >= 2 && m.dias <= 365 && m.premio >= 0 ? { dias: Math.round(m.dias), premio: Math.min(1_000_000, Math.round(m.premio)) } : null;
    }).sort((a, b) => a.dias - b.dias),
    misiones: Object.fromEntries(
      Object.entries(d.misiones).map(([id, base]) => {
        const m = (input.misiones as Record<string, { meta?: unknown; premio?: unknown }> | undefined)?.[id];
        return [id, { meta: int(m?.meta, base.meta, 1, id === "checkin" ? 7 : 50), premio: int(m?.premio, base.premio, 0, 1_000_000) }];
      }),
    ),
    rankingPremios: list(input.rankingPremios, d.rankingPremios, 3, (v) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1_000_000, Math.max(0, Math.round(v))) : null), 3),
    insignias: Object.fromEntries(
      Object.entries(d.insignias).map(([id, premio]) => {
        const v = (input.insignias as Record<string, unknown> | undefined)?.[id];
        return [id, typeof v === "number" && Number.isFinite(v) ? Math.min(1_000_000, Math.max(0, Math.round(v))) : premio];
      }),
    ),
    antiguedad: list(input.antiguedad, d.antiguedad, 5, (v) => {
      const m = v as { meses?: unknown; premio?: unknown } | null;
      return m && typeof m.meses === "number" && typeof m.premio === "number" && m.meses >= 1 && m.meses <= 240 && m.premio >= 0 ? { meses: Math.round(m.meses), premio: Math.min(1_000_000, Math.round(m.premio)) } : null;
    }, 5).sort((a, b) => a.meses - b.meses),
    referidosMetas: list(input.referidosMetas, d.referidosMetas, 6, (v) => {
      const m = v as { amigos?: unknown; premio?: unknown } | null;
      return m && typeof m.amigos === "number" && typeof m.premio === "number" && m.amigos >= 1 && m.amigos <= 1000 && m.premio >= 1 ? { amigos: Math.round(m.amigos), premio: Math.min(1_000_000, Math.round(m.premio)) } : null;
    }).sort((a, b) => a.amigos - b.amigos),
    juegos: list(input.juegos, d.juegos, 12, parseGame),
    sorteos: list(input.sorteos, d.sorteos, 6, (v) => {
      const r = v as Record<string, unknown> | null;
      if (!r || typeof r.costo !== "number" || r.costo < 1 || (r.frecuencia !== "diario" && r.frecuencia !== "semanal")) return null;
      const nombre = str(r.nombre, "Sorteo", 40);
      return { clave: slug(r.clave, nombre), nombre, frecuencia: r.frecuencia, costo: Math.round(r.costo), pozoBase: int(r.pozoBase, 0, 0, 10_000_000), pozoPorcentaje: int(r.pozoPorcentaje, 80, 0, 100) };
    }),
    canjesCupon: list(input.canjesCupon, d.canjesCupon, 12, (v) => {
      const c = v as Record<string, unknown> | null;
      if (!c || typeof c.costo !== "number" || typeof c.valor !== "number" || c.costo < 1 || c.valor <= 0) return null;
      const nombre = str(c.nombre, `Cupón S/ ${c.valor}`, 40);
      return {
        clave: str(c.clave, nombre, 30).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        nombre,
        costo: Math.min(10_000_000, Math.round(c.costo)),
        valor: num(c.valor, 1, 0.01, 10_000),
        minimo: num(c.minimo, 0, 0, 100_000),
        dias: int(c.dias, 30, 1, 365),
      };
    }),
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
  // Un juego nunca puede devolver, en promedio, tanto o más de lo que cuesta: sería regalar Zcoins sin límite
  for (const game of rules.juegos) {
    const expected = expectedPrize(rules, game);
    if (expected >= game.costo) {
      throw new BadRequestError(`${game.nombre} devolvería en promedio ${Math.round(expected)} ${rules.nombreMoneda} y cuesta ${game.costo}: sube el costo o baja los premios`);
    }
  }
  await getPrisma().siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value: rules as object }, update: { value: rules as object } });
  cache = { rules, at: Date.now() };
  return rules;
}

/** Para pruebas. */
export function resetRulesCache(rules?: LoyaltyRules) {
  cache = rules ? { rules, at: Date.now() } : null;
}

// ==================== Cálculos puros ====================

/** Puntos del check-in en el día `dia` de la racha (1 = primer día). */
export const checkinReward = (rules: LoyaltyRules, dia: number) => rules.checkin[(Math.max(1, dia) - 1) % rules.checkin.length] ?? 0;

// Temporada: el mes en curso, en hora de Perú (UTC−5)
const LIMA_OFFSET = 5 * 3_600_000;
/** Día de Perú de un instante, como "2027-01-15". */
export const limaDate = (at: number | Date = Date.now()) => new Date(new Date(at).getTime() - LIMA_OFFSET).toISOString().slice(0, 10);
/** Semana en curso (lunes a domingo, hora de Perú): su clave (la fecha del lunes) y cuándo empezó. */
export function week(at: number | Date = Date.now()) {
  const local = new Date(new Date(at).getTime() - LIMA_OFFSET);
  const sinceMonday = (local.getUTCDay() + 6) % 7;
  const monday = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - sinceMonday);
  return { clave: new Date(monday).toISOString().slice(0, 10), inicio: new Date(monday + LIMA_OFFSET), cierre: new Date(monday + 7 * 86_400_000 + LIMA_OFFSET - 1) };
}

/** Temporada en curso: su clave ("2027-01"), cuándo empezó y cuándo cierra. */
export function season(at: number | Date = Date.now()) {
  const clave = limaDate(at).slice(0, 7);
  const [year, month] = clave.split("-").map(Number) as [number, number];
  return { clave, inicio: new Date(Date.UTC(year, month - 1, 1) + LIMA_OFFSET), cierre: new Date(Date.UTC(year, month, 1) + LIMA_OFFSET - 1) };
}

/** Rango que corresponde a lo comprado en la temporada, y el siguiente (si hay). */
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
