import { getPrisma } from "../../config/database.js";
import { BadRequestError } from "../../errors/appError.js";
import { REGION, configured, image, status as tmdbStatus, tmdb } from "./tmdb.js";

// "¿Dónde verlo?" y estrenos automáticos. Los datos vienen de TMDB; las plataformas, de JustWatch
// (a través de TMDB). Cada plataforma se enlaza con el producto de la tienda que la vende.

const SETTINGS_KEY = "watch";
const SNAPSHOT_KEY = "watchSnapshot";
const MAX_RELEASES = 12;
const DAY = 24 * 3_600_000;

const productInclude = { category: { select: { id: true, nombre: true, slug: true } }, plans: { where: { isActivo: true }, orderBy: { precio: "asc" as const } } };

type Media = "movie" | "tv";
interface TmdbTitle { id: number; media_type?: string; title?: string; name?: string; overview?: string; poster_path?: string | null; genre_ids?: number[]; release_date?: string; first_air_date?: string; vote_average?: number }
interface TmdbProvider { provider_id: number; provider_name: string; logo_path?: string | null }
interface TmdbProviders { results?: Record<string, { link?: string; flatrate?: TmdbProvider[]; free?: TmdbProvider[]; ads?: TmdbProvider[]; rent?: TmdbProvider[]; buy?: TmdbProvider[] }> }

export interface Provider { id: number; nombre: string; logo: string | null }
interface SnapshotItem { id: string; media: Media; titulo: string; genero: string; anio: string; nota: number; poster: string | null; proveedores: Provider[] }
interface Settings { modo: "manual" | "auto"; ocultos: string[]; mapa: Record<string, string> }

// ==================== Ajustes ====================

async function read<T>(key: string, fallback: T): Promise<T> {
  const row = await getPrisma().siteSetting.findUnique({ where: { key } });
  return row?.value && typeof row.value === "object" ? ({ ...fallback, ...(row.value as object) } as T) : fallback;
}
const write = (key: string, value: object) => getPrisma().siteSetting.upsert({ where: { key }, create: { key, value }, update: { value } });

export async function settings(): Promise<Settings> {
  const s = await read<Settings>(SETTINGS_KEY, { modo: "manual", ocultos: [], mapa: {} });
  return { modo: s.modo === "auto" ? "auto" : "manual", ocultos: Array.isArray(s.ocultos) ? s.ocultos.map(String) : [], mapa: s.mapa && typeof s.mapa === "object" ? s.mapa : {} };
}
const snapshot = () => read<{ items: SnapshotItem[]; actualizadoEn: string | null }>(SNAPSHOT_KEY, { items: [], actualizadoEn: null });

// ==================== Plataforma → producto ====================

/** "Disney+" y "Disney Plus" → "disney plus"; sin tildes ni signos. */
export const norm = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\+/g, " plus ").replace(/[^a-z0-9]+/g, " ").trim();

/** "Netflix Standard with Ads" y "Paramount Plus Apple TV Channel" son la misma plataforma que la principal. */
export const cleanProvider = (name: string) =>
  name.replace(/\s+(basic|standard|premium)?\s*with ads$/i, "").replace(/\s+(amazon|apple tv|roku premium)\s+channels?$/i, "").replace(/\s+plus$/i, "+").trim();

// Cómo puede llamarse el producto de la tienda para cada plataforma
const ALIASES: Record<string, string[]> = {
  "amazon prime video": ["prime video", "amazon prime"],
  "hbo max": ["max"],
  max: ["hbo max"],
  "apple tv plus": ["apple tv"],
  "apple tv": ["apple tv plus"],
  "youtube premium": ["youtube"],
};

type StoreProduct = { id: string; nombre: string };
/** Producto que vende una plataforma: el elegido en el panel o, si no, el que empieza con su nombre. */
export function matchProduct<P extends StoreProduct>(provider: Provider, products: P[], mapa: Record<string, string>): P | null {
  const chosen = mapa[String(provider.id)];
  if (chosen === "none") return null;
  if (chosen) return products.find((p) => p.id === chosen) ?? null;
  const name = norm(cleanProvider(provider.nombre));
  const keys = [name, ...(ALIASES[name] ?? [])];
  // El más corto primero: "Netflix" gana a "Netflix + Disney"
  return [...products].sort((a, b) => a.nombre.length - b.nombre.length).find((p) => keys.some((k) => norm(p.nombre) === k || norm(p.nombre).startsWith(`${k} `))) ?? null;
}

const toProviders = (list: TmdbProvider[] | undefined): Provider[] => {
  const seen = new Set<string>();
  return (list ?? []).flatMap((p) => {
    const nombre = cleanProvider(p.provider_name);
    if (seen.has(norm(nombre))) return [];
    seen.add(norm(nombre));
    return [{ id: p.provider_id, nombre, logo: image(p.logo_path, "w92") }];
  });
};

/** Dónde está un título en la región: incluido en una suscripción y, aparte, en alquiler o compra. */
async function providersOf(media: Media, id: number) {
  const data = await tmdb<TmdbProviders>(`/${media}/${id}/watch/providers`);
  const region = data.results?.[REGION()];
  const incluido = toProviders([...(region?.flatrate ?? []), ...(region?.free ?? []), ...(region?.ads ?? [])]);
  const extra = toProviders([...(region?.rent ?? []), ...(region?.buy ?? [])]).filter((p) => !incluido.some((i) => norm(i.nombre) === norm(p.nombre)));
  return { incluido, alquiler: extra, enlace: region?.link ?? null };
}

const activeProducts = () => getPrisma().product.findMany({ where: { isActivo: true }, include: productInclude });

// ==================== Estrenos automáticos ====================

let refreshing: Promise<number> | null = null;
/** Guarda lo más visto de la semana con sus plataformas. Si TMDB falla, queda lo último guardado. */
export function refreshTrending(): Promise<number> {
  refreshing ??= (async () => {
    const [week, movieGenres, tvGenres] = await Promise.all([
      tmdb<{ results: TmdbTitle[] }>("/trending/all/week", {}, 3_600_000),
      tmdb<{ genres: { id: number; name: string }[] }>("/genre/movie/list", {}, 7 * DAY),
      tmdb<{ genres: { id: number; name: string }[] }>("/genre/tv/list", {}, 7 * DAY),
    ]);
    const genres = new Map([...movieGenres.genres, ...tvGenres.genres].map((g) => [g.id, g.name]));
    const titles = week.results.filter((t) => t.media_type === "movie" || t.media_type === "tv").slice(0, 20);
    const items: SnapshotItem[] = [];
    for (const t of titles) {
      const media = t.media_type as Media;
      const { incluido } = await providersOf(media, t.id).catch(() => ({ incluido: [] as Provider[] }));
      items.push({
        id: `${media}-${t.id}`,
        media,
        titulo: (t.title ?? t.name ?? "").slice(0, 80),
        genero: genres.get(t.genre_ids?.[0] ?? -1) ?? "",
        anio: (t.release_date ?? t.first_air_date ?? "").slice(0, 4),
        nota: Math.round((t.vote_average ?? 0) * 10) / 10,
        poster: image(t.poster_path),
        proveedores: incluido,
      });
    }
    await write(SNAPSHOT_KEY, { items, actualizadoEn: new Date().toISOString() });
    return items.length;
  })().finally(() => (refreshing = null));
  return refreshing;
}

/** Para el trabajo periódico: actualiza si lo guardado tiene más de 20 horas. */
export async function refreshIfStale(now = Date.now()) {
  if (!configured()) return 0;
  const { actualizadoEn } = await snapshot();
  if (actualizadoEn && now - new Date(actualizadoEn).getTime() < 20 * 3_600_000) return 0;
  return refreshTrending();
}

/** Estrenos automáticos para la portada: solo títulos que se ven con algo que la tienda vende. null = usar los manuales. */
export async function autoReleases() {
  const config = await settings();
  if (config.modo !== "auto" || !configured()) return null;
  const { items } = await snapshot();
  if (items.length === 0) return null;
  const products = await activeProducts();
  const hidden = new Set(config.ocultos);
  const list = items.flatMap((item) => {
    if (hidden.has(item.id)) return [];
    const product = item.proveedores.map((p) => matchProduct(p, products, config.mapa)).find(Boolean);
    if (!product) return [];
    return [{ id: item.id, titulo: item.titulo, tipo: item.media === "movie" ? "Película" : "Serie", genero: item.genero, dia: "", nota: [item.anio, item.nota > 0 ? `★ ${item.nota.toFixed(1)}` : ""].filter(Boolean).join(" · "), poster: item.poster, fuente: "tmdb", product }];
  });
  // La portada los muestra de seis en seis: con 7 u 11 quedaría una fila a medias
  const count = list.length >= MAX_RELEASES ? MAX_RELEASES : list.length >= 6 ? 6 : list.length;
  return list.length > 0 ? list.slice(0, count).map((r, i) => ({ ...r, dia: `Top ${i + 1}` })) : null;
}

// ==================== Buscador ====================

export async function search(raw: unknown) {
  const q = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  if (q.length < 2) throw new BadRequestError("Escribe al menos 2 letras");
  if (!configured()) throw new BadRequestError("El buscador no está disponible");
  const [found, products, config] = await Promise.all([
    tmdb<{ results: TmdbTitle[] }>("/search/multi", { query: q.toLowerCase(), include_adult: "false", region: REGION(), page: 1 }),
    activeProducts(),
    settings(),
  ]);
  const titles = found.results.filter((t) => (t.media_type === "movie" || t.media_type === "tv") && (t.title ?? t.name)).slice(0, 8);
  return Promise.all(
    titles.map(async (t) => {
      const media = t.media_type as Media;
      const where = await providersOf(media, t.id).catch(() => ({ incluido: [] as Provider[], alquiler: [] as Provider[], enlace: null }));
      return {
        id: `${media}-${t.id}`,
        tipo: media === "movie" ? "Película" : "Serie",
        titulo: t.title ?? t.name ?? "",
        anio: (t.release_date ?? t.first_air_date ?? "").slice(0, 4),
        sinopsis: (t.overview ?? "").slice(0, 220),
        poster: image(t.poster_path),
        plataformas: where.incluido.map((p) => ({ nombre: p.nombre, logo: p.logo, producto: matchProduct(p, products, config.mapa) })),
        alquiler: where.alquiler.map((p) => p.nombre),
        enlace: where.enlace,
      };
    }),
  );
}

// ==================== Panel ====================

export const status = tmdbStatus;

/** Estado de la conexión; si hay clave y aún no se probó, hace la primera llamada. */
export async function checkedStatus() {
  if (configured() && tmdbStatus().probadoEn === null) await refreshTrending().catch(() => 0);
  return tmdbStatus();
}

/**
 * Estado para la tienda, sin esperar a TMDB. Si la última llamada falló hace más de 5 minutos,
 * lanza un reintento en segundo plano: así el buscador vuelve solo cuando TMDB se recupera.
 */
export function storeStatus(now = Date.now()) {
  const current = tmdbStatus();
  if (current.configurado && !current.activo && (!current.probadoEn || now - new Date(current.probadoEn).getTime() > 5 * 60_000)) {
    void tmdb("/genre/movie/list", {}, 0).catch(() => undefined);
  }
  return current;
}

export async function adminState() {
  const [config, snap, products] = await Promise.all([settings(), snapshot(), activeProducts()]);
  const proveedores = new Map<number, Provider>();
  for (const item of snap.items) for (const p of item.proveedores) proveedores.set(p.id, p);
  return {
    ...(await checkedStatus()),
    region: REGION(),
    modo: config.modo,
    actualizadoEn: snap.actualizadoEn,
    items: snap.items.map((item) => {
      const product = item.proveedores.map((p) => matchProduct(p, products, config.mapa)).find(Boolean);
      return { id: item.id, titulo: item.titulo, tipo: item.media === "movie" ? "Película" : "Serie", poster: item.poster, plataformas: item.proveedores.map((p) => p.nombre), producto: product ? product.nombre : null, oculto: config.ocultos.includes(item.id) };
    }),
    proveedores: [...proveedores.values()]
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
      .map((p) => ({ ...p, elegido: config.mapa[String(p.id)] ?? "", automatico: matchProduct(p, products, {})?.nombre ?? null })),
  };
}

export async function adminUpdate(input: unknown) {
  const body = (input ?? {}) as Record<string, unknown>;
  const current = await settings();
  const next: Settings = { ...current };
  if (body.modo !== undefined) {
    if (body.modo !== "manual" && body.modo !== "auto") throw new BadRequestError("Elige el modo manual o automático");
    if (body.modo === "auto" && !configured()) throw new BadRequestError("Falta la clave de TMDB (TMDB_API_KEY) para el modo automático");
    next.modo = body.modo;
  }
  if (body.ocultos !== undefined) {
    if (!Array.isArray(body.ocultos)) throw new BadRequestError("Lista de ocultos inválida");
    next.ocultos = [...new Set(body.ocultos.map(String).filter((id) => /^(movie|tv)-\d+$/.test(id)))].slice(0, 200);
  }
  if (body.mapa !== undefined) {
    if (!body.mapa || typeof body.mapa !== "object") throw new BadRequestError("Mapa de plataformas inválido");
    const ids = new Set((await getPrisma().product.findMany({ select: { id: true } })).map((p) => p.id));
    next.mapa = Object.fromEntries(
      Object.entries(body.mapa as Record<string, unknown>)
        .filter(([provider, product]) => /^\d+$/.test(provider) && typeof product === "string" && (product === "none" || ids.has(product)))
        .slice(0, 300) as [string, string][],
    );
  }
  await write(SETTINGS_KEY, next);
  return adminState();
}
