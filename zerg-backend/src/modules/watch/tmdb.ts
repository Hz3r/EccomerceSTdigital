// Cliente de TMDB (The Movie Database): tendencias, búsqueda y en qué plataformas está cada título.
// Sin TMDB_API_KEY todo queda apagado y la tienda sigue con los estrenos cargados a mano.
// Condiciones de uso: hay que acreditar a TMDB y, para las plataformas, a JustWatch.

const BASE = () => (process.env.TMDB_API_URL || "https://api.themoviedb.org/3").replace(/\/$/, "");
const key = () => (process.env.TMDB_API_KEY || "").trim();
export const REGION = () => (process.env.TMDB_REGION || "PE").toUpperCase();
const LANGUAGE = () => process.env.TMDB_LANGUAGE || "es-PE";
export const IMAGE_BASE = () => (process.env.TMDB_IMAGE_URL || "https://image.tmdb.org/t/p").replace(/\/$/, "");

export const configured = () => key().length > 0;

// Última llamada: con ella se decide si el buscador se ofrece en la tienda
const state: { ok: boolean | null; error: string; at: number } = { ok: null, error: "", at: 0 };
export const status = () => ({ configurado: configured(), activo: configured() && state.ok === true, error: configured() ? state.error : "", probadoEn: state.at ? new Date(state.at).toISOString() : null });
/** Solo para las pruebas */
export const resetState = () => Object.assign(state, { ok: null, error: "", at: 0 });

// Caché en memoria con vencimiento: la misma consulta no vuelve a salir a TMDB en el día
const cache = new Map<string, { until: number; value: unknown }>();
const MAX_ENTRIES = 800;
export const clearCache = () => cache.clear();

export async function tmdb<T>(path: string, params: Record<string, string | number> = {}, ttlMs = 24 * 3_600_000): Promise<T> {
  if (!configured()) throw new Error("TMDB no está configurado");
  const query = new URLSearchParams({ language: LANGUAGE(), ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) });
  const id = `${path}?${query}`;
  const hit = cache.get(id);
  if (hit && hit.until > Date.now()) return hit.value as T;

  // La clave corta (v3) va como parámetro; el token largo (v4) va en la cabecera
  const token = key();
  const bearer = token.length > 60;
  if (!bearer) query.set("api_key", token);
  try {
    const res = await fetch(`${BASE()}${path}?${query}`, { headers: { accept: "application/json", ...(bearer ? { authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(7000) });
    if (!res.ok) throw new Error(res.status === 401 ? "TMDB rechazó la clave (401)" : res.status === 429 ? "TMDB pidió esperar (429)" : `TMDB respondió ${res.status}`);
    const value = (await res.json()) as T;
    Object.assign(state, { ok: true, error: "", at: Date.now() });
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
    cache.set(id, { until: Date.now() + ttlMs, value });
    return value;
  } catch (err) {
    const message = (err as Error).name === "TimeoutError" ? "TMDB no respondió a tiempo" : (err as Error).message.startsWith("TMDB") ? (err as Error).message : "No se pudo conectar con TMDB";
    Object.assign(state, { ok: false, error: message, at: Date.now() });
    throw new Error(message);
  }
}

export const image = (path: string | null | undefined, size: "w92" | "w342" | "w500" = "w342") => (path ? `${IMAGE_BASE()}/${size}${path}` : null);
