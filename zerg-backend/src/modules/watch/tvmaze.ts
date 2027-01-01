// Cliente de TVmaze: qué series estrenan capítulos en las plataformas de streaming.
// No pide clave. Solo series, y dice la plataforma que las emite, no la disponibilidad por país.
// Licencia CC BY-SA: hay que acreditar a TVmaze con un enlace donde se muestren sus datos.

const BASE = () => (process.env.TVMAZE_API_URL || "https://api.tvmaze.com").replace(/\/$/, "");

const state: { ok: boolean | null; error: string; at: number } = { ok: null, error: "", at: 0 };
export const status = () => ({ activo: state.ok === true, error: state.error, probadoEn: state.at ? new Date(state.at).toISOString() : null });
/** Solo para las pruebas */
export const resetState = () => Object.assign(state, { ok: null, error: "", at: 0 });

export interface TvmazeEpisode {
  season?: number;
  number?: number | null;
  airdate?: string;
  _embedded?: {
    show?: {
      id: number;
      name?: string;
      genres?: string[];
      premiered?: string | null;
      weight?: number;
      rating?: { average?: number | null };
      image?: { medium?: string; original?: string } | null;
      webChannel?: { id: number; name: string } | null;
    };
  };
}

/** Capítulos que se estrenan en streaming ese día (AAAA-MM-DD), en todos los países. */
export async function webSchedule(date: string): Promise<TvmazeEpisode[]> {
  try {
    const res = await fetch(`${BASE()}/schedule/web?date=${date}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(res.status === 429 ? "TVmaze pidió esperar (429)" : `TVmaze respondió ${res.status}`);
    const value = (await res.json()) as TvmazeEpisode[];
    Object.assign(state, { ok: true, error: "", at: Date.now() });
    return Array.isArray(value) ? value : [];
  } catch (err) {
    const message = (err as Error).name === "TimeoutError" ? "TVmaze no respondió a tiempo" : (err as Error).message.startsWith("TVmaze") ? (err as Error).message : "No se pudo conectar con TVmaze";
    Object.assign(state, { ok: false, error: message, at: Date.now() });
    throw new Error(message);
  }
}
