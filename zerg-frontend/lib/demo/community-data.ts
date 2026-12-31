// DATOS DE DEMOSTRACIÓN de comunidad y contenido (rama v2, etapa visual).
import { mockProducts } from "@/lib/mock-data";
import type { Product } from "@/types";

const find = (slug: string): Product => mockProducts.find((p) => p.slug === slug) ?? mockProducts[0];
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

// ==================== Referidos ====================

export const REFERRAL_REWARD = { tu: 500, amigo: 300 };

/** Metas de la temporada: al llegar a cada una se desbloquea un premio extra */
export const REFERRAL_GOALS = [
  { amigos: 3, premio: "Caja mágica", zcoins: 0 },
  { amigos: 5, premio: "1 000 Zcoins extra", zcoins: 1000 },
  { amigos: 10, premio: "1 mes de Netflix", zcoins: 0 },
];

export interface Friend {
  nombre: string;
  estado: "registrado" | "compró";
  fecha: string;
  zcoins: number;
}

export interface ReferralState {
  codigo: string;
  amigos: Friend[];
  /** Con backend: amigos premiados este mes (lo que cuenta para las metas) y total ganado, metas incluidas */
  compraronMes?: number;
  ganado?: number;
}

export const DEMO_REFERRALS: Record<string, ReferralState> = {
  visitante: { codigo: "", amigos: [] },
  nuevo: { codigo: "ANA-4M9", amigos: [] },
  activo: {
    codigo: "BRUNO-7K2",
    amigos: [
      { nombre: "Diego", estado: "compró", fecha: daysAgo(5), zcoins: 500 },
      { nombre: "María", estado: "compró", fecha: daysAgo(12), zcoins: 500 },
      { nombre: "Luis", estado: "registrado", fecha: daysAgo(2), zcoins: 0 },
    ],
  },
  top: {
    codigo: "CARLA-2X8",
    amigos: [
      { nombre: "Diego", estado: "compró", fecha: daysAgo(3), zcoins: 500 },
      { nombre: "Sofía", estado: "compró", fecha: daysAgo(6), zcoins: 500 },
      { nombre: "Renzo", estado: "compró", fecha: daysAgo(9), zcoins: 500 },
      { nombre: "Valeria", estado: "compró", fecha: daysAgo(11), zcoins: 500 },
      { nombre: "Josué", estado: "compró", fecha: daysAgo(14), zcoins: 500 },
      { nombre: "Camila", estado: "compró", fecha: daysAgo(15), zcoins: 500 },
      { nombre: "Piero", estado: "registrado", fecha: daysAgo(1), zcoins: 0 },
    ],
  },
};

/** Embajadores: creadores de contenido con código propio y comisión */
export const AMBASSADOR_TIERS = [
  { nombre: "Embajador", desde: "Desde tu primera venta", comision: 8, extra: "Código propio y panel de ventas" },
  { nombre: "Embajador Pro", desde: "Desde 30 ventas al mes", comision: 12, extra: "Cupones exclusivos para tu audiencia" },
  { nombre: "Embajador Élite", desde: "Desde 100 ventas al mes", comision: 15, extra: "Productos gratis para tus reseñas" },
];

// ==================== Insignias ====================

export interface Badge {
  id: string;
  nombre: string;
  descripcion: string;
  icono: "clapperboard" | "flame" | "users" | "star" | "crown" | "heart" | "gift" | "medal";
  premio: number;
  color: string;
}

export const BADGES: Badge[] = [
  { id: "primera", nombre: "Primera compra", descripcion: "Hiciste tu primer pedido.", icono: "gift", premio: 50, color: "#0a9e78" },
  { id: "cinefilo", nombre: "Cinéfilo", descripcion: "Tienes 3 plataformas de streaming a la vez.", icono: "clapperboard", premio: 100, color: "#b3122b" },
  { id: "racha7", nombre: "Semana perfecta", descripcion: "7 días seguidos de check-in.", icono: "flame", premio: 60, color: "#ea580c" },
  { id: "critico", nombre: "Crítico", descripcion: "Dejaste 3 reseñas publicadas.", icono: "star", premio: 100, color: "#f2b90c" },
  { id: "embajador", nombre: "Embajador", descripcion: "5 amigos compraron con tu enlace.", icono: "users", premio: 300, color: "#0b5fa8" },
  { id: "fiel", nombre: "Fiel 1 año", descripcion: "Un año completo como cliente.", icono: "heart", premio: 500, color: "#be185d" },
  { id: "coleccionista", nombre: "Coleccionista", descripcion: "Ganaste 5 premios en los juegos.", icono: "medal", premio: 100, color: "#4b2fb8" },
  { id: "cima", nombre: "Cima de la temporada", descripcion: "Llegaste a Diamante en una temporada.", icono: "crown", premio: 400, color: "#9b7bff" },
];

export const DEMO_BADGES: Record<string, string[]> = {
  visitante: [],
  nuevo: [],
  activo: ["primera", "cinefilo", "critico"],
  top: ["primera", "cinefilo", "racha7", "critico", "embajador", "coleccionista", "cima"],
};

// ==================== Ranking de la temporada ====================

export interface RankingRow {
  nombre: string;
  puntos: number;
}

export const RANKING: RankingRow[] = [
  { nombre: "Carla V.", puntos: 4820 },
  { nombre: "Jorge L.", puntos: 4310 },
  { nombre: "Mónica R.", puntos: 3975 },
  { nombre: "Andrés P.", puntos: 3540 },
  { nombre: "Fiorella T.", puntos: 3120 },
];
export const RANKING_PRIZES = ["1 año de Spotify", "3 meses de Netflix", "2 000 Zcoins"];
/** Posición y puntos de cada perfil en el ranking (null = aún no participa) */
export const DEMO_RANKING: Record<string, { posicion: number; puntos: number } | null> = {
  visitante: null,
  nuevo: null,
  activo: { posicion: 37, puntos: 1420 },
  top: { posicion: 1, puntos: 4820 },
};

// ==================== Regalos por antigüedad ====================

export const MILESTONES = [
  { meses: 1, regalo: "100 Zcoins" },
  { meses: 3, regalo: "Cupón de S/ 5" },
  { meses: 6, regalo: "Caja mágica" },
  { meses: 12, regalo: "1 mes gratis a elegir" },
  { meses: 24, regalo: "Rango Oro asegurado" },
];
export const DEMO_TENURE: Record<string, number> = { visitante: 0, nuevo: 0, activo: 4, top: 14 };

// ==================== Novedades ====================

export type ArticleCategory = "Estrenos" | "Guías" | "Tienda" | "Ahorro";

export interface Article {
  slug: string;
  titulo: string;
  resumen: string;
  categoria: ArticleCategory;
  fecha: string;
  minutos: number;
  from: string;
  to: string;
  /** Párrafos del cuerpo. Uno que empieza con "## " es un subtítulo. */
  cuerpo: string[];
  producto?: Product;
}

export const ARTICLES: Article[] = [
  {
    slug: "estrenos-de-la-semana",
    titulo: "Estrenos de la semana: 6 títulos para no despegarte del sofá",
    resumen: "Ciencia ficción, anime en simultáneo y una final en vivo. Te contamos qué llega y dónde verlo.",
    categoria: "Estrenos",
    fecha: daysAgo(1),
    minutos: 4,
    from: "#7f1d1d",
    to: "#ef4444",
    cuerpo: [
      "Esta semana llega cargada. Reunimos los estrenos más esperados para que sepas qué ver sin pasarte media hora buscando.",
      "## Para maratonear",
      "La segunda temporada de La Última Frontera llega completa el viernes. Si te quedaste con ganas al final de la primera, aparta el fin de semana.",
      "## Para ver en vivo",
      "El domingo se juega la Final de Copa. Recuerda entrar unos minutos antes: las transmisiones en vivo suelen saturarse al inicio.",
      "## Un consejo",
      "Si vas a ver varios estrenos en plataformas distintas, revisa los packs: sale más barato que contratar cada una por separado.",
    ],
    producto: find("netflix-premium"),
  },
  {
    slug: "como-usar-tu-perfil-sin-problemas",
    titulo: "Cómo usar tu perfil sin que te lo bloqueen",
    resumen: "Cinco hábitos simples para que tu cuenta compartida funcione todo el plan.",
    categoria: "Guías",
    fecha: daysAgo(4),
    minutos: 3,
    from: "#0c4a6e",
    to: "#38bdf8",
    cuerpo: [
      "La mayoría de problemas con un perfil compartido se evitan con unos pocos hábitos.",
      "## Usa solo tu perfil",
      "Entra siempre al perfil que te asignamos y no cambies su nombre ni su PIN.",
      "## No cambies la contraseña",
      "La cuenta es compartida: si la cambias, los demás pierden el acceso y la plataforma puede bloquearla.",
      "## Si algo falla",
      "Escríbenos por WhatsApp. Tu plan tiene garantía y lo resolvemos el mismo día.",
    ],
  },
  {
    slug: "llegan-las-temporadas",
    titulo: "Llegan las temporadas: sube de rango cada mes y gana premios",
    resumen: "Estrenamos el centro de recompensas con rangos, misiones, ruleta y sorteos.",
    categoria: "Tienda",
    fecha: daysAgo(6),
    minutos: 2,
    from: "#14532d",
    to: "#22c55e",
    cuerpo: [
      "Desde este mes, cada compra te hace subir de rango en la temporada. Mientras más alto llegas, más Zcoins y beneficios ganas.",
      "## Qué puedes hacer con tus Zcoins",
      "Canjearlos por cupones, girar la ruleta, abrir cajas sorpresa o participar en los sorteos diarios y semanales.",
      "## Cómo empezar",
      "Entra a Recompensas, reclama tu check-in de hoy y revisa las misiones de la semana.",
    ],
  },
  {
    slug: "streaming-por-menos-de-50-soles",
    titulo: "Todo tu streaming por menos de S/ 50 al mes",
    resumen: "Hicimos las cuentas: así queda un mes completo de entretenimiento con packs.",
    categoria: "Ahorro",
    fecha: daysAgo(9),
    minutos: 3,
    from: "#7a4a12",
    to: "#f2b90c",
    cuerpo: [
      "Contratar cada plataforma por separado se siente barato hasta que sumas todo. Con un pack, el mismo contenido cuesta bastante menos.",
      "## El ejemplo",
      "Netflix, Disney+ y Max por separado suman S/ 60.70. En el Pack Maratón quedan en S/ 49.90.",
      "## Suma tus Zcoins",
      "Si además usas un cupón o canjeas Zcoins, el ahorro del mes es todavía mayor.",
    ],
    producto: find("disney-plus"),
  },
  {
    slug: "anime-de-temporada",
    titulo: "Anime de temporada: lo que se estrena este mes",
    resumen: "Los estrenos simultáneos con Japón que no te puedes perder.",
    categoria: "Estrenos",
    fecha: daysAgo(11),
    minutos: 4,
    from: "#7c2d12",
    to: "#fb923c",
    cuerpo: ["La temporada de invierno trae acción, comedia y un par de regresos muy esperados.", "## Los imperdibles", "Kaiju Academy abre la temporada con episodios semanales cada sábado."],
    producto: find("crunchyroll"),
  },
  {
    slug: "playlists-para-trabajar",
    titulo: "Cinco playlists para concentrarte mientras trabajas",
    resumen: "Lo-fi, instrumental y ruido ambiente: lo que mejor funciona según la tarea.",
    categoria: "Guías",
    fecha: daysAgo(13),
    minutos: 3,
    from: "#134e4a",
    to: "#2dd4bf",
    cuerpo: [
      "La música puede ayudarte a concentrarte o distraerte, según qué pongas y para qué.",
      "## Para escribir o leer",
      "Mejor sin letra: instrumental, lo-fi o bandas sonoras. La voz compite con el texto que tienes delante.",
      "## Para tareas repetitivas",
      "Aquí sí funciona la música con ritmo y con letra: mantiene el ánimo sin pedirte atención.",
    ],
    producto: find("spotify-premium"),
  },
  {
    slug: "ia-para-estudiar",
    titulo: "Cómo usar la IA para estudiar sin que haga la tarea por ti",
    resumen: "Tres formas de preguntar que te ayudan a entender, no solo a copiar.",
    categoria: "Guías",
    fecha: daysAgo(16),
    minutos: 5,
    from: "#312e81",
    to: "#818cf8",
    cuerpo: [
      "Un asistente de IA sirve más como profesor particular que como atajo.",
      "## Pide que te explique, no que resuelva",
      "Pega el ejercicio y pide una pista o que te explique el primer paso. Aprendes más y llegas tú a la respuesta.",
      "## Pide que te evalúe",
      "Explícale el tema con tus palabras y pídele que te marque los errores.",
    ],
    producto: find("chatgpt-plus"),
  },
  {
    slug: "regala-una-suscripcion",
    titulo: "Ya puedes regalar una suscripción desde la tienda",
    resumen: "Elige el plan, escribe un mensaje y lo enviamos por WhatsApp con una tarjeta.",
    categoria: "Tienda",
    fecha: daysAgo(19),
    minutos: 2,
    from: "#831843",
    to: "#f472b6",
    cuerpo: [
      "Desde hoy, cualquier plan de la tienda se puede comprar como regalo.",
      "## Cómo funciona",
      "En la ficha del producto elige Regalar este plan, escoge la tarjeta y escribe a quién va.",
      "## Cuándo llega",
      "Al confirmar el pago, la persona recibe su tarjeta y sus accesos por WhatsApp.",
    ],
  },
];

export const ARTICLE_CATEGORIES: ArticleCategory[] = ["Estrenos", "Guías", "Tienda", "Ahorro"];
export const articleDate = (iso: string) => new Date(iso).toLocaleDateString("es-PE", { day: "numeric", month: "long" });

// ==================== Novedades reales ====================
// Con backend las escribe el equipo en el panel: se cambia esta misma lista.

const HAS_BACKEND = process.env.NEXT_PUBLIC_USE_MOCKS !== "true" && !!process.env.NEXT_PUBLIC_API_URL;
/** false mientras las novedades reales aún no llegan (para no decir "no existe" antes de tiempo) */
export const LIVE_ARTICLES = { ready: !HAS_BACKEND };
if (HAS_BACKEND) ARTICLES.splice(0, ARTICLES.length);

const CATEGORY_COLORS: Record<ArticleCategory, [string, string]> = {
  Estrenos: ["#7f1d1d", "#ef4444"],
  Guías: ["#0c4a6e", "#38bdf8"],
  Tienda: ["#064e3b", "#10b981"],
  Ahorro: ["#713f12", "#eab308"],
};

export interface LiveArticle {
  slug: string;
  titulo: string;
  resumen: string;
  categoria: string;
  fecha: string;
  minutos: number;
  cuerpo: string[];
  producto: Product | null;
}

export function applyLiveArticles(list: LiveArticle[]) {
  ARTICLES.splice(
    0,
    ARTICLES.length,
    ...list.map((a): Article => {
      const categoria = (ARTICLE_CATEGORIES as string[]).includes(a.categoria) ? (a.categoria as ArticleCategory) : "Tienda";
      const [from, to] = CATEGORY_COLORS[categoria];
      return { slug: a.slug, titulo: a.titulo, resumen: a.resumen, categoria, fecha: a.fecha, minutos: a.minutos, from, to, cuerpo: a.cuerpo, producto: a.producto ?? undefined };
    }),
  );
  LIVE_ARTICLES.ready = true;
}

// ==================== Referidos reales ====================

/** Con backend: premios y metas de invitados según las reglas del programa. */
export function applyLiveReferralRules(rules: { bonos?: { referidor: number; referido: number }; referidosMetas?: { amigos: number; premio: number }[] }) {
  if (rules.bonos) {
    REFERRAL_REWARD.tu = rules.bonos.referidor;
    REFERRAL_REWARD.amigo = rules.bonos.referido;
  }
  if (rules.referidosMetas) {
    REFERRAL_GOALS.splice(0, REFERRAL_GOALS.length, ...rules.referidosMetas.map((m) => ({ amigos: m.amigos, premio: `${m.premio.toLocaleString("es-PE")} Zcoins extra`, zcoins: m.premio })));
  }
}

export interface LiveReferrals {
  activo: boolean;
  codigo: string;
  completadosMes: number;
  puntosGanados: number;
  lista: { nombre: string; desde: string; puntos: number }[];
}

export const toReferralState = (data: LiveReferrals): ReferralState => ({
  codigo: data.codigo,
  amigos: data.lista.map((f) => ({ nombre: f.nombre, estado: f.puntos > 0 ? "compró" : "registrado", fecha: f.desde, zcoins: f.puntos })),
  compraronMes: data.completadosMes,
  ganado: data.puntosGanados,
});

// ==================== Ranking, insignias y antigüedad reales ====================

export interface CommunityState {
  ranking: { top: (RankingRow & { yo?: boolean })[]; mio: { posicion: number; puntos: number } | null };
  insignias: string[];
  meses: number;
}

/** Sin backend: lo del perfil de ejemplo. */
export const demoCommunity = (profileId: string): CommunityState => {
  const mio = DEMO_RANKING[profileId] ?? null;
  return { ranking: { top: RANKING.map((row, i) => ({ ...row, yo: mio?.posicion === i + 1 })), mio }, insignias: DEMO_BADGES[profileId] ?? [], meses: DEMO_TENURE[profileId] ?? 0 };
};
export const EMPTY_COMMUNITY: CommunityState = { ranking: { top: [], mio: null }, insignias: [], meses: 0 };

const zcoins = (n: number) => `${n.toLocaleString("es-PE")} Zcoins`;

/** Con backend: premios del ranking, de las insignias y de la antigüedad según las reglas del programa. */
export function applyLiveCommunityRules(rules: { rankingPremios?: number[]; insignias?: Record<string, number>; antiguedad?: { meses: number; premio: number }[] }) {
  if (rules.rankingPremios) RANKING_PRIZES.splice(0, RANKING_PRIZES.length, ...rules.rankingPremios.map(zcoins));
  if (rules.insignias) for (const badge of BADGES) badge.premio = rules.insignias[badge.id] ?? 0;
  if (rules.antiguedad) MILESTONES.splice(0, MILESTONES.length, ...rules.antiguedad.map((m) => ({ meses: m.meses, regalo: zcoins(m.premio) })));
}

export interface LiveCommunity {
  ranking?: { top: { nombre: string; puntos: number; yo: boolean }[]; mio: { posicion: number; puntos: number } | null };
  top?: { nombre: string; puntos: number; yo: boolean }[];
  mio?: { posicion: number; puntos: number } | null;
  insignias?: string[];
  meses?: number;
  ganado?: number;
}

/** Acepta la respuesta de la cuenta (/loyalty/community) o la pública (/loyalty/ranking). */
export const toCommunityState = (data: LiveCommunity): CommunityState => ({
  ranking: { top: data.ranking?.top ?? data.top ?? [], mio: data.ranking?.mio ?? data.mio ?? null },
  insignias: data.insignias ?? [],
  meses: data.meses ?? 0,
});
