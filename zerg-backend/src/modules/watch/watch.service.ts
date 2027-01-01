import { getPrisma } from "../../config/database.js";
import { BadRequestError } from "../../errors/appError.js";
import { REGION, configured, image, status as tmdbStatus, tmdb } from "./tmdb.js";
import { status as tvmazeStatus, webSchedule } from "./tvmaze.js";

// "¿Dónde verlo?" y estrenos automáticos. Cada plataforma se enlaza con el producto de la tienda que la vende.
// - Con clave de TMDB: películas y series más vistas, con su disponibilidad en la región (JustWatch), y el buscador.
// - Sin clave: TVmaze, gratis. Solo las series con capítulos nuevos esta semana y la plataforma que las emite.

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
interface SnapshotItem { id: string; media: Media; titulo: string; genero: string; anio: string; nota: number; poster: string | null; proveedores: Provider[]; etiqueta?: string }
type Source = "tmdb" | "tvmaze";
/** De dónde salen los estrenos automáticos: TMDB si hay clave; si no, TVmaze. */
export const source = (): Source => (configured() ? "tmdb" : "tvmaze");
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
const snapshot = () => read<{ items: SnapshotItem[]; actualizadoEn: string | null; fuente?: Source }>(SNAPSHOT_KEY, { items: [], actualizadoEn: null });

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

// TVmaze da los géneros en inglés
const GENRES: Record<string, string> = { Action: "Acción", Adventure: "Aventura", Anime: "Anime", Children: "Infantil", Comedy: "Comedia", Crime: "Crimen", Drama: "Drama", Family: "Familiar", Fantasy: "Fantasía", History: "Historia", Horror: "Terror", Music: "Música", Mystery: "Misterio", Romance: "Romance", "Science-Fiction": "Ciencia ficción", Sports: "Deportes", Supernatural: "Sobrenatural", Thriller: "Suspenso", War: "Bélico", Western: "Western" };
// Los ids de plataforma de TVmaze van aparte de los de TMDB en el mapa del panel
const TVMAZE_OFFSET = 1_000_000;
const MAX_SNAPSHOT = 60;

/** Series con capítulos nuevos en los últimos 7 días, las más populares primero y los estrenos por delante. */
async function refreshTvmaze(now = Date.now()) {
  const shows = new Map<number, { item: SnapshotItem; score: number }>();
  let failures = 0;
  for (let back = 0; back < 7; back++) {
    const date = new Date(now - back * DAY).toISOString().slice(0, 10);
    const episodes = await webSchedule(date).catch((err) => {
      // Un día suelto que falle no invalida la semana; si no llega ninguno, sí
      if (++failures === 7) throw err;
      return [];
    });
    for (const ep of episodes) {
      const show = ep._embedded?.show;
      // YouTube es gratis: sus series no se ven "con" YouTube Premium
      if (!show?.webChannel?.name || !show.name || /^youtube/i.test(show.webChannel.name)) continue;
      const first = ep.number === 1;
      const etiqueta = first && ep.season === 1 ? "Estreno" : first ? `Temporada ${ep.season}` : "Nuevos capítulos";
      // Empujón pequeño: un estreno sube, pero no pasa por delante de una serie mucho más vista
      const bonus = etiqueta === "Estreno" ? 8 : first ? 5 : 0;
      const known = shows.get(show.id);
      if (known && known.score >= (show.weight ?? 0) + bonus) continue;
      shows.set(show.id, {
        score: (show.weight ?? 0) + bonus,
        item: {
          id: `tvm-${show.id}`,
          media: "tv",
          titulo: show.name.slice(0, 80),
          genero: GENRES[show.genres?.[0] ?? ""] ?? "",
          anio: (show.premiered ?? "").slice(0, 4),
          nota: Math.round((show.rating?.average ?? 0) * 10) / 10,
          poster: show.image?.medium?.startsWith("https://") ? show.image.medium : null,
          proveedores: [{ id: TVMAZE_OFFSET + show.webChannel.id, nombre: cleanProvider(show.webChannel.name), logo: null }],
          etiqueta,
        },
      });
    }
  }
  const items = [...shows.values()].sort((a, b) => b.score - a.score).slice(0, MAX_SNAPSHOT).map((s) => s.item);
  await write(SNAPSHOT_KEY, { items, actualizadoEn: new Date().toISOString(), fuente: "tvmaze" });
  return items.length;
}

let refreshing: Promise<number> | null = null;
/** Guarda los títulos de la semana con sus plataformas. Si la fuente falla, queda lo último guardado. */
export function refreshTrending(): Promise<number> {
  refreshing ??= (async () => {
    if (source() === "tvmaze") return refreshTvmaze();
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
    await write(SNAPSHOT_KEY, { items, actualizadoEn: new Date().toISOString(), fuente: "tmdb" });
    return items.length;
  })().finally(() => (refreshing = null));
  return refreshing;
}

/** Para el trabajo periódico: actualiza si lo guardado tiene más de 20 horas. */
export async function refreshIfStale(now = Date.now()) {
  // TVmaze solo se consulta si la portada lo usa
  if (source() === "tvmaze" && (await settings()).modo !== "auto") return 0;
  const { actualizadoEn, fuente } = await snapshot();
  if (fuente === source() && actualizadoEn && now - new Date(actualizadoEn).getTime() < 20 * 3_600_000) return 0;
  return refreshTrending();
}

/** Títulos de lo guardado que se ven con algo que la tienda vende, sin los ocultos. */
async function picks(config: Settings) {
  const { items, fuente = "tmdb" } = await snapshot();
  if (items.length === 0) return [];
  const products = await activeProducts();
  const hidden = new Set(config.ocultos);
  return items.flatMap((item) => {
    if (hidden.has(item.id)) return [];
    const product = item.proveedores.map((p) => matchProduct(p, products, config.mapa)).find(Boolean);
    if (!product) return [];
    return [{ id: item.id, titulo: item.titulo, tipo: item.media === "movie" ? "Película" : "Serie", genero: item.genero, dia: "", anio: item.anio, nota: [item.anio, item.nota > 0 ? `★ ${item.nota.toFixed(1)}` : ""].filter(Boolean).join(" · "), poster: item.poster, fuente, etiqueta: item.etiqueta, product }];
  });
}

/** Estrenos automáticos para la portada: solo títulos que se ven con algo que la tienda vende. null = usar los manuales. */
export async function autoReleases() {
  const config = await settings();
  if (config.modo !== "auto") return null;
  const list = await picks(config);
  // La portada los muestra de seis en seis: con 7 u 11 quedaría una fila a medias
  const count = list.length >= MAX_RELEASES ? MAX_RELEASES : list.length >= 6 ? 6 : list.length;
  return list.length > 0 ? list.slice(0, count).map(({ etiqueta, anio: _anio, ...r }, i) => ({ ...r, dia: etiqueta ?? `Top ${i + 1}` })) : null;
}

/** Para el artículo semanal: los títulos de la semana, trayéndolos si lo guardado es viejo (aunque la portada esté en manual). */
export async function weekPicks(now = Date.now()) {
  const { actualizadoEn, fuente } = await snapshot();
  if (fuente !== source() || !actualizadoEn || now - new Date(actualizadoEn).getTime() > 20 * 3_600_000) await refreshTrending().catch(() => 0);
  return (await picks(await settings())).slice(0, MAX_RELEASES).map((r) => ({ titulo: r.titulo, tipo: r.tipo, genero: r.genero, anio: r.anio, etiqueta: r.etiqueta ?? "", fuente: r.fuente, product: { id: r.product.id, nombre: r.product.nombre, desde: r.product.plans?.[0] ? Number(r.product.plans[0].precio) : null } }));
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
  const rows = snap.items.map((item) => ({ item, product: item.proveedores.map((p) => matchProduct(p, products, config.mapa)).find(Boolean) }));
  // Primero lo que se vende; de lo demás, una muestra para poder enlazar su plataforma
  const listed = [...rows.filter((r) => r.product), ...rows.filter((r) => !r.product).slice(0, 12)];
  return {
    ...(await checkedStatus()),
    fuente: source(),
    series: tvmazeStatus(),
    region: REGION(),
    modo: config.modo,
    actualizadoEn: snap.fuente === undefined || snap.fuente === source() ? snap.actualizadoEn : null,
    items: listed.map(({ item, product }) => {
      return { id: item.id, titulo: item.titulo, tipo: item.media === "movie" ? "Película" : "Serie", poster: item.poster, plataformas: item.proveedores.map((p) => p.nombre), producto: product ? product.nombre : null, oculto: config.ocultos.includes(item.id) };
    }),
    proveedores: [...new Map(listed.flatMap(({ item }) => item.proveedores.map((p) => [p.id, p] as const))).values()]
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
    next.modo = body.modo;
  }
  if (body.ocultos !== undefined) {
    if (!Array.isArray(body.ocultos)) throw new BadRequestError("Lista de ocultos inválida");
    next.ocultos = [...new Set(body.ocultos.map(String).filter((id) => /^(movie|tv|tvm)-\d+$/.test(id)))].slice(0, 200);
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
  // Al pasar a automático sin nada guardado de la fuente actual, se trae ya
  if (next.modo === "auto" && current.modo !== "auto") {
    const snap = await snapshot();
    if (snap.items.length === 0 || snap.fuente !== source()) await refreshTrending().catch(() => 0);
  }
  return adminState();
}
