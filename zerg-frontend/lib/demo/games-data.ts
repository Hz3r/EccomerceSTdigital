// DATOS DE DEMOSTRACIÓN de los juegos (rama v2, etapa visual).
// Los premios y sus probabilidades son de ejemplo: en la versión real los decide el servidor.

export interface Prize {
  id: string;
  /** Texto corto para la ruleta o la casilla */
  etiqueta: string;
  /** Texto completo para el resultado */
  nombre: string;
  /** Zcoins que suma al saldo (0 si el premio es un cupón o producto) */
  zcoins: number;
  /** Cuanto más alto, más probable */
  peso: number;
  color: string;
  /** Premio mayor: se celebra distinto */
  mayor?: boolean;
  /** Segunda línea en la ruleta (ej. "Zcoins", "cupón") */
  sub?: string;
}

export const ROULETTE_PRIZES: Prize[] = [
  { id: "z300", etiqueta: "300", sub: "Zcoins", nombre: "300 Zcoins", zcoins: 300, peso: 26, color: "#0a9e78" },
  { id: "c5", etiqueta: "S/ 5", sub: "cupón", nombre: "Cupón de S/ 5", zcoins: 0, peso: 18, color: "#0b5fa8" },
  { id: "z800", etiqueta: "800", sub: "Zcoins", nombre: "800 Zcoins", zcoins: 800, peso: 16, color: "#b45309" },
  { id: "c15", etiqueta: "S/ 15", sub: "cupón", nombre: "Cupón de S/ 15", zcoins: 0, peso: 10, color: "#8a1c7c" },
  { id: "z2000", etiqueta: "2 000", sub: "Zcoins", nombre: "2 000 Zcoins", zcoins: 2000, peso: 9, color: "#0a7a9e" },
  { id: "netflix", etiqueta: "Netflix", sub: "1 mes", nombre: "Netflix 1 mes", zcoins: 0, peso: 4, color: "#b3122b", mayor: true },
  { id: "z500", etiqueta: "500", sub: "Zcoins", nombre: "500 Zcoins", zcoins: 500, peso: 15, color: "#4b2fb8" },
  { id: "spotify", etiqueta: "Spotify", sub: "1 año", nombre: "Spotify 1 año", zcoins: 0, peso: 2, color: "#15803d", mayor: true },
];

export const BOX_PRIZES: Record<string, Prize[]> = {
  "caja-cupones": [
    { id: "c3", etiqueta: "S/ 3", nombre: "Cupón de S/ 3", zcoins: 0, peso: 40, color: "#0a9e78" },
    { id: "c5", etiqueta: "S/ 5", nombre: "Cupón de S/ 5", zcoins: 0, peso: 30, color: "#0b5fa8" },
    { id: "c8", etiqueta: "S/ 8", nombre: "Cupón de S/ 8", zcoins: 0, peso: 20, color: "#7a4a12" },
    { id: "c15", etiqueta: "S/ 15", nombre: "Cupón de S/ 15", zcoins: 0, peso: 10, color: "#8a1c7c", mayor: true },
  ],
  "caja-magica": [
    { id: "z200", etiqueta: "200", nombre: "200 Zcoins", zcoins: 200, peso: 34, color: "#0a9e78" },
    { id: "z600", etiqueta: "600", nombre: "600 Zcoins", zcoins: 600, peso: 26, color: "#4b2fb8" },
    { id: "c8", etiqueta: "S/ 8", nombre: "Cupón de S/ 8", zcoins: 0, peso: 22, color: "#0b5fa8" },
    { id: "z1500", etiqueta: "1 500", nombre: "1 500 Zcoins", zcoins: 1500, peso: 12, color: "#7a4a12" },
    { id: "mes", etiqueta: "1 mes", nombre: "1 mes de Disney+", zcoins: 0, peso: 6, color: "#b3122b", mayor: true },
  ],
};

// Raspa y gana: tres casillas. Si las tres coinciden gana ese premio; si no, un premio de consuelo en Zcoins.
export const SCRATCH_PRIZES: Prize[] = [
  { id: "c10", etiqueta: "S/ 10", nombre: "Cupón de S/ 10", zcoins: 0, peso: 22, color: "#0b5fa8" },
  { id: "c20", etiqueta: "S/ 20", nombre: "Cupón de S/ 20", zcoins: 0, peso: 12, color: "#8a1c7c" },
  { id: "c50", etiqueta: "S/ 50", nombre: "Cupón de S/ 50", zcoins: 0, peso: 4, color: "#b3122b", mayor: true },
];
// Con backend lo fija el servidor (applyLiveGames)
export let SCRATCH_CONSOLATION = 150;
/** Probabilidad (0 a 1) de que las tres casillas coincidan */
export const SCRATCH_WIN_RATE = 0.4;

export function pickPrize(prizes: Prize[]): Prize {
  const total = prizes.reduce((sum, p) => sum + p.peso, 0);
  let roll = Math.random() * total;
  for (const prize of prizes) {
    roll -= prize.peso;
    if (roll <= 0) return prize;
  }
  return prizes[prizes.length - 1];
}

/** Las tres casillas del raspa y gana y el premio que resulta. */
export function pickScratch(): { casillas: Prize[]; premio: Prize | null } {
  if (Math.random() < SCRATCH_WIN_RATE) {
    const premio = pickPrize(SCRATCH_PRIZES);
    return { casillas: [premio, premio, premio], premio };
  }
  // Sin coincidencia: dos iguales y una distinta (el clásico "casi")
  const a = pickPrize(SCRATCH_PRIZES);
  const others = SCRATCH_PRIZES.filter((p) => p.id !== a.id);
  const b = others[Math.floor(Math.random() * others.length)];
  const casillas = [a, a, b];
  const swap = Math.floor(Math.random() * 3);
  [casillas[swap], casillas[2]] = [casillas[2], casillas[swap]];
  return { casillas, premio: null };
}

// ==================== Sorteos ====================

export interface Raffle {
  premio: string;
  /** Hora local a la que se sortea (hoy o el próximo domingo) */
  cierra: () => Date;
  participantes: number;
  ticketsVendidos: number;
  ultimoGanador: string;
  /** Con backend: números del cliente en este sorteo (ya contados en ticketsVendidos) */
  misTickets?: string[];
}

const tonight = () => {
  const date = new Date();
  date.setHours(21, 0, 0, 0);
  if (date.getTime() < Date.now()) date.setDate(date.getDate() + 1);
  return date;
};
const nextSunday = () => {
  const date = new Date();
  date.setDate(date.getDate() + ((7 - date.getDay()) % 7 || 7));
  date.setHours(20, 0, 0, 0);
  return date;
};

export const RAFFLES: Record<string, Raffle> = {
  "sorteo-diario": { premio: "Cupón de S/ 20", cierra: tonight, participantes: 184, ticketsVendidos: 412, ultimoGanador: "Lucía M. · ayer" },
  "sorteo-semanal": { premio: "Netflix 3 meses", cierra: nextSunday, participantes: 638, ticketsVendidos: 2140, ultimoGanador: "Diego R. · domingo pasado" },
};

export const TICKET_PACKS = [1, 3, 5, 10];

// ==================== Juegos y sorteos reales ====================
// Con backend, los premios y los sorteos salen del servidor: se cambian estas mismas listas.

interface LiveGame {
  clave: string;
  tipo: "ruleta" | "caja" | "raspa";
  premios: Prize[];
  consuelo?: number;
}

export function applyLiveGames(games: LiveGame[]) {
  for (const key of Object.keys(BOX_PRIZES)) delete BOX_PRIZES[key];
  for (const game of games) {
    if (game.tipo === "caja") BOX_PRIZES[game.clave] = game.premios;
    if (game.tipo === "ruleta") ROULETTE_PRIZES.splice(0, ROULETTE_PRIZES.length, ...game.premios);
    if (game.tipo === "raspa") {
      SCRATCH_PRIZES.splice(0, SCRATCH_PRIZES.length, ...game.premios);
      SCRATCH_CONSOLATION = game.consuelo ?? 0;
    }
  }
}

export interface LiveRaffle {
  clave: string;
  cierra: string;
  pozo: number;
  ticketsVendidos: number;
  participantes: number;
  misTickets: number[];
  ultimoGanador: { nombre: string; pozo: number; soyYo: boolean } | null;
}

const coins = (n: number) => new Intl.NumberFormat("es-PE").format(n);

export function applyLiveRaffles(list: LiveRaffle[]) {
  for (const key of Object.keys(RAFFLES)) delete RAFFLES[key];
  for (const raffle of list) {
    const closes = new Date(raffle.cierra);
    RAFFLES[raffle.clave] = {
      premio: `Pozo de ${coins(raffle.pozo)} Zcoins`,
      cierra: () => closes,
      participantes: raffle.participantes,
      ticketsVendidos: raffle.ticketsVendidos,
      ultimoGanador: raffle.ultimoGanador ? `${raffle.ultimoGanador.soyYo ? "¡tú!" : raffle.ultimoGanador.nombre} · ${coins(raffle.ultimoGanador.pozo)} Zcoins` : "aún no hay",
      misTickets: raffle.misTickets.map(String),
    };
  }
}
