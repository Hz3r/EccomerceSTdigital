// DATOS DE DEMOSTRACIÓN (rama v2, etapa visual).
// Todo lo de este archivo es inventado para poder diseñar las pantallas sin backend.
// Cuando se conecte la funcionalidad real, las pantallas leerán lo mismo desde la API.

export const COIN = "Zcoins";

// ==================== Rangos de la temporada ====================
// Cada mes es una temporada: el rango sube con lo que el cliente compra ese mes y se reinicia al siguiente.

export interface Rank {
  id: string;
  nombre: string;
  /** Compras del mes (S/) para alcanzarlo */
  desde: number;
  /** Zcoins que regala al alcanzarlo */
  bono: number;
  /** Color de acento (se usa igual en claro y oscuro) */
  color: string;
  beneficio: string;
  /** Todo lo que desbloquea el rango (se muestra en su panel de beneficios) */
  ventajas: string[];
  /** Zcoins por cada sol comprado (con backend, el del panel) */
  porSol?: number;
}

export const RANKS: Rank[] = [
  { id: "bronce", nombre: "Bronce", desde: 1, bono: 200, color: "#c98a4b", beneficio: "Entras a la temporada", ventajas: ["Acceso a la tienda de canjes y a los sorteos", "Check-in diario con racha", "3 Zcoins por cada sol que compras"] },
  { id: "plata", nombre: "Plata", desde: 60, bono: 300, color: "#a9b6c4", beneficio: "1 giro de ruleta gratis", ventajas: ["Todo lo de Bronce", "1 giro gratis en la Ruleta épica", "Precio de miembro: 2% menos en todos los planes", "4 Zcoins por cada sol"] },
  { id: "oro", nombre: "Oro", desde: 150, bono: 500, color: "#f2b90c", beneficio: "Ofertas 24 h antes", ventajas: ["Todo lo de Plata", "Ofertas relámpago 24 horas antes que el resto", "Precio de miembro: 5% menos", "5 Zcoins por cada sol"] },
  { id: "platino", nombre: "Platino", desde: 300, bono: 700, color: "#2fc7e0", beneficio: "Soporte prioritario", ventajas: ["Todo lo de Oro", "Soporte prioritario por WhatsApp", "Precio de miembro: 7% menos", "1 caja mágica gratis al mes", "6 Zcoins por cada sol"] },
  { id: "diamante", nombre: "Diamante", desde: 600, bono: 900, color: "#9b7bff", beneficio: "Regalo sorpresa del mes", ventajas: ["Todo lo de Platino", "Regalo sorpresa cada temporada", "Precio de miembro: 10% menos", "Insignia exclusiva en tu perfil", "7 Zcoins por cada sol"] },
];

/** Rango actual (null si aún no compra este mes), el siguiente y cuánto falta. */
export function rankProgress(gastoMes: number) {
  let index = -1;
  RANKS.forEach((rank, i) => {
    if (gastoMes >= rank.desde) index = i;
  });
  const actual = index >= 0 ? RANKS[index] : null;
  const siguiente = RANKS[index + 1] ?? null;
  const base = actual?.desde ?? 0;
  const tramo = siguiente ? siguiente.desde - base : 1;
  return {
    index,
    actual,
    siguiente,
    falta: siguiente ? Math.max(0, Math.round((siguiente.desde - gastoMes) * 100) / 100) : 0,
    /** Avance dentro del tramo actual, de 0 a 1 */
    avance: siguiente ? Math.min(1, Math.max(0, (gastoMes - base) / tramo)) : 1,
  };
}

/** Temporada en curso: nombre del mes y días que quedan. */
export function currentSeason(now = new Date()) {
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const diasRestantes = Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 86_400_000));
  const mes = now.toLocaleDateString("es-PE", { month: "long" });
  return { mes, anio: now.getFullYear(), diasRestantes, cierre: new Date(end.getTime() - 1) };
}

// ==================== Tienda de canjes ====================

export type RewardKind = "sorteo" | "caja" | "raspa" | "ruleta" | "cupon" | "producto";

export interface Reward {
  id: string;
  nombre: string;
  /** Línea corta bajo el nombre */
  detalle: string;
  descripcion: string;
  costo: number;
  tipo: RewardKind;
  /** Unidades que quedan este mes (0 = agotado, undefined = sin límite) */
  stock?: number;
  /** Rango mínimo para poder canjear */
  rangoMinimo?: string;
  destacado?: boolean;
  /** Con backend: clave del canje real (hoy solo los cupones) */
  clave?: string;
  /** Con backend: todavía no se puede canjear */
  pronto?: boolean;
}

export const REWARDS: Reward[] = [
  { id: "sorteo-diario", nombre: "Sorteo diario", detalle: "Cupón de S/ 20", descripcion: "Cada ticket es una opción en el sorteo de hoy. El ganador se anuncia a las 9:00 p. m.", costo: 60, tipo: "sorteo" },
  { id: "sorteo-semanal", nombre: "Sorteo semanal", detalle: "Netflix 3 meses", descripcion: "Un ganador cada domingo. Puedes comprar varios tickets para tener más opciones.", costo: 100, tipo: "sorteo" },
  { id: "caja-cupones", nombre: "Caja de cupones", detalle: "Cupón de S/ 3 a S/ 15", descripcion: "Ábrela y llévate un cupón al azar para tu próxima compra. Siempre ganas algo.", costo: 380, tipo: "caja" },
  { id: "caja-magica", nombre: "Caja mágica", detalle: "Zcoins, cupones o 1 mes gratis", descripcion: "Premios al azar: desde Zcoins hasta un mes gratis de streaming.", costo: 420, tipo: "caja", destacado: true },
  { id: "raspa", nombre: "Raspa y gana", detalle: "Hasta S/ 50 en cupones", descripcion: "Raspa las tres casillas. Si coinciden, el premio es tuyo.", costo: 700, tipo: "raspa" },
  { id: "ruleta", nombre: "Ruleta épica", detalle: "Premio mayor: 1 año de Spotify", descripcion: "Un giro en la ruleta con los premios más grandes de la temporada.", costo: 1200, tipo: "ruleta", rangoMinimo: "plata" },
  { id: "cupon-5", nombre: "Cupón S/ 5", detalle: "En cualquier compra", descripcion: "Descuento directo de S/ 5 en tu próximo pedido. Vence a los 30 días.", costo: 500, tipo: "cupon" },
  { id: "cupon-10", nombre: "Cupón S/ 10", detalle: "En compras desde S/ 40", descripcion: "Descuento de S/ 10 en pedidos desde S/ 40. Vence a los 30 días.", costo: 950, tipo: "cupon" },
  { id: "crunchyroll", nombre: "Crunchyroll 1 mes", detalle: "Perfil privado", descripcion: "Un mes de Crunchyroll con entrega inmediata en Mis accesos.", costo: 1500, tipo: "producto", stock: 12 },
  { id: "spotify", nombre: "Spotify 1 mes", detalle: "Cuenta individual", descripcion: "Un mes de Spotify Premium. Unidades limitadas por temporada.", costo: 1900, tipo: "producto", stock: 0 },
];

// ==================== Misiones ====================

export interface StreakGoal {
  dias: number;
  premio: number;
}

export const STREAK_GOALS: StreakGoal[] = [
  { dias: 7, premio: 60 },
  { dias: 14, premio: 120 },
  { dias: 21, premio: 200 },
  { dias: 30, premio: 400 },
];

/** Zcoins del check-in según el día de racha (el 7.º día paga más). */
const checkinTable = [5, 5, 15, 15, 15, 15, 50];
export const checkInReward = (dia: number) => checkinTable[(Math.max(1, dia) - 1) % checkinTable.length] ?? 0;

export interface Mission {
  id: string;
  titulo: string;
  meta: number;
  premio: number;
  href: string;
}

export const WEEKLY_MISSIONS: Mission[] = [
  { id: "resena", titulo: "Deja una reseña de un producto que compraste", meta: 1, premio: 100, href: "/account" },
  { id: "favoritos", titulo: "Guarda 3 productos en favoritos", meta: 3, premio: 20, href: "/products" },
  { id: "categorias", titulo: "Compra en 2 categorías distintas", meta: 2, premio: 200, href: "/products" },
  { id: "invita", titulo: "Invita a un amigo que haga su primera compra", meta: 1, premio: 500, href: "/account?tab=puntos" },
];

// Con backend las misiones llegan con la cuenta (applyLiveMissions): mientras tanto no se enseñan las de ejemplo
if (process.env.NEXT_PUBLIC_USE_MOCKS !== "true" && process.env.NEXT_PUBLIC_API_URL) WEEKLY_MISSIONS.splice(0, WEEKLY_MISSIONS.length);

/** Misiones reales de la semana, con el avance de la cuenta. Devuelve ese avance por misión. */
export function applyLiveMissions(list: { id: string; titulo: string; meta: number; premio: number; href: string; progreso: number }[]) {
  WEEKLY_MISSIONS.splice(0, WEEKLY_MISSIONS.length, ...list.map((m) => ({ id: m.id, titulo: m.titulo, meta: m.meta, premio: m.premio, href: m.href })));
  return Object.fromEntries(list.map((m) => [m.id, m.progreso]));
}

// ==================== Reglas reales ====================
// Con backend, los rangos, el check-in, las metas de racha y los canjes salen de las reglas del panel.
// Se cambian estas mismas listas para que las pantallas no tengan que saber de dónde vienen.

interface LiveRules {
  niveles: { clave: string; nombre: string; gastoMinimo: number; puntosPorSol: number; bono?: number; beneficios: string[] }[];
  checkin?: number[];
  rachaMetas?: StreakGoal[];
  canjesCupon?: { clave: string; nombre: string; costo: number; valor: number; minimo: number; dias: number }[];
  juegos?: { clave: string; nombre: string; tipo: "ruleta" | "caja" | "raspa"; detalle: string; descripcion: string; costo: number; rangoMinimo?: string }[];
  sorteos?: { clave: string; nombre: string; frecuencia: "diario" | "semanal"; costo: number }[];
}

const RANK_COLORS = RANKS.map((r) => r.color);
const DEMO_PRODUCTS = REWARDS.filter((r) => r.tipo === "producto");

export function applyLiveRules(rules: LiveRules) {
  RANKS.splice(
    0,
    RANKS.length,
    ...rules.niveles.map((level, i) => {
      const earn = `${level.puntosPorSol} ${COIN} por cada sol que compras`;
      const bono = level.bono ?? 0;
      return {
        id: level.clave,
        nombre: level.nombre,
        desde: level.gastoMinimo,
        bono,
        porSol: level.puntosPorSol,
        color: RANK_COLORS[Math.min(i, RANK_COLORS.length - 1)],
        beneficio: level.beneficios[0] ?? earn,
        ventajas: [earn, ...(bono > 0 ? [`${bono} ${COIN} de bono al alcanzarlo`] : []), ...level.beneficios],
      };
    })
  );
  if (rules.checkin?.length) checkinTable.splice(0, checkinTable.length, ...rules.checkin);
  if (rules.rachaMetas) STREAK_GOALS.splice(0, STREAK_GOALS.length, ...rules.rachaMetas);
  REWARDS.splice(
    0,
    REWARDS.length,
    ...(rules.sorteos ?? []).map<Reward>((r) => ({
      id: r.clave,
      clave: r.clave,
      nombre: r.nombre,
      detalle: `Pozo de ${COIN}`,
      descripcion: r.frecuencia === "diario" ? "Cada ticket es una opción en el sorteo de hoy. Se sortea a las 9:00 p. m. y el ganador se lleva el pozo." : "Un ganador cada domingo a las 8:00 p. m. Más tickets, más opciones de llevarte el pozo.",
      costo: r.costo,
      tipo: "sorteo",
    })),
    ...(rules.juegos ?? []).map<Reward>((g) => ({ id: g.clave, clave: g.clave, nombre: g.nombre, detalle: g.detalle, descripcion: g.descripcion, costo: g.costo, tipo: g.tipo, rangoMinimo: g.rangoMinimo })),
    ...(rules.canjesCupon ?? []).map<Reward>((c) => ({
      id: c.clave,
      clave: c.clave,
      nombre: c.nombre,
      detalle: c.minimo > 0 ? `En compras desde S/ ${c.minimo}` : "En cualquier compra",
      descripcion: `Descuento de S/ ${c.valor} en tu próximo pedido${c.minimo > 0 ? ` desde S/ ${c.minimo}` : ""}. Vence a los ${c.dias} días.`,
      costo: c.costo,
      tipo: "cupon",
    })),
    // Productos por canje: aún no se pueden canjear de verdad
    ...DEMO_PRODUCTS.map((r) => ({ ...r, pronto: true, stock: undefined }))
  );
}

// ==================== Perfiles de demostración ====================

export interface HistoryEntry {
  id: string;
  tipo: "canje" | "ganado";
  titulo: string;
  detalle: string;
  puntos: number;
  fecha: string;
}

export interface DemoProfile {
  id: string;
  etiqueta: string;
  /** null = visitante sin sesión */
  nombre: string | null;
  zcoins: number;
  gastoMes: number;
  racha: number;
  checkInHoy: boolean;
  misiones: Record<string, number>;
  historial: HistoryEntry[];
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

export const DEMO_PROFILES: DemoProfile[] = [
  { id: "visitante", etiqueta: "Visitante (sin sesión)", nombre: null, zcoins: 0, gastoMes: 0, racha: 0, checkInHoy: false, misiones: {}, historial: [] },
  { id: "nuevo", etiqueta: "Cliente nuevo", nombre: "Ana", zcoins: 0, gastoMes: 0, racha: 0, checkInHoy: false, misiones: {}, historial: [] },
  {
    id: "activo",
    etiqueta: "Cliente activo (Oro)",
    nombre: "Bruno",
    zcoins: 1840,
    gastoMes: 185,
    racha: 5,
    checkInHoy: false,
    misiones: { favoritos: 2, categorias: 1 },
    historial: [
      { id: "h1", tipo: "ganado", titulo: "Compra · Netflix 3 meses", detalle: "Pedido ORD-48213", puntos: 204, fecha: daysAgo(1) },
      { id: "h2", tipo: "ganado", titulo: "Alcanzaste el rango Oro", detalle: "Bono de temporada", puntos: 500, fecha: daysAgo(1) },
      { id: "h3", tipo: "canje", titulo: "Caja de cupones", detalle: "Ganaste un cupón de S/ 8", puntos: -380, fecha: daysAgo(3) },
      { id: "h4", tipo: "ganado", titulo: "Check-in · día 4", detalle: "Racha diaria", puntos: 15, fecha: daysAgo(1) },
      { id: "h5", tipo: "canje", titulo: "Sorteo diario", detalle: "1 ticket · no ganador", puntos: -60, fecha: daysAgo(4) },
      { id: "h6", tipo: "ganado", titulo: "Compra · Spotify 1 mes", detalle: "Pedido ORD-47990", puntos: 57, fecha: daysAgo(9) },
    ],
  },
  {
    id: "top",
    etiqueta: "Cliente top (Diamante)",
    nombre: "Carla",
    zcoins: 12450,
    gastoMes: 720,
    racha: 23,
    checkInHoy: true,
    misiones: { resena: 1, favoritos: 3, categorias: 2 },
    historial: [
      { id: "t1", tipo: "ganado", titulo: "Alcanzaste el rango Diamante", detalle: "Bono de temporada", puntos: 900, fecha: daysAgo(0) },
      { id: "t2", tipo: "canje", titulo: "Ruleta épica", detalle: "Ganaste 2 000 Zcoins", puntos: -1200, fecha: daysAgo(2) },
      { id: "t3", tipo: "ganado", titulo: "Premio de la ruleta", detalle: "Ruleta épica", puntos: 2000, fecha: daysAgo(2) },
      { id: "t4", tipo: "ganado", titulo: "Invitaste a Diego", detalle: "Referido con primera compra", puntos: 500, fecha: daysAgo(5) },
      { id: "t5", tipo: "canje", titulo: "Crunchyroll 1 mes", detalle: "Entregado en Mis accesos", puntos: -1500, fecha: daysAgo(6) },
      { id: "t6", tipo: "ganado", titulo: "Racha de 21 días", detalle: "Misión de racha", puntos: 200, fecha: daysAgo(2) },
      { id: "t7", tipo: "ganado", titulo: "Compra · Pack Streaming", detalle: "Pedido ORD-48102", puntos: 1260, fecha: daysAgo(7) },
    ],
  },
];
