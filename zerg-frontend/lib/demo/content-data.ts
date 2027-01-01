// DATOS DE DEMOSTRACIÓN de contenido (rama v2, etapa visual): estrenos y primeros pasos.
import { mockProducts } from "@/lib/mock-data";
import type { Product } from "@/types";

const find = (slug: string): Product => mockProducts.find((p) => p.slug === slug) ?? mockProducts[0];

// ==================== Qué ver esta semana ====================
// Títulos inventados para el diseño: en la versión real los carga el equipo desde el panel.

export interface Release {
  id: string;
  titulo: string;
  tipo: "Serie" | "Película" | "Anime" | "Álbum" | "Deporte";
  genero: string;
  /** Día de estreno, tal como se muestra */
  dia: string;
  nota: string;
  product: Product;
  /** Colores del póster */
  from: string;
  to: string;
  /** Póster real (estrenos automáticos de TMDB) */
  poster?: string | null;
}

/** Con backend: si el buscador "¿Dónde verlo?" está disponible y si los estrenos vienen de TMDB. */
export const WATCH: { active: boolean; auto: boolean; source: "" | "tmdb" | "tvmaze" } = { active: false, auto: false, source: "" };

const release = (id: string, titulo: string, tipo: Release["tipo"], genero: string, dia: string, nota: string, slug: string, from: string, to: string): Release => ({
  id, titulo, tipo, genero, dia, nota, product: find(slug), from, to,
});

export const RELEASES: Release[] = [
  release("r1", "La Última Frontera", "Serie", "Ciencia ficción", "Viernes", "Temporada 2 completa", "netflix-premium", "#7f1d1d", "#ef4444"),
  release("r2", "Reino de Ceniza", "Serie", "Fantasía", "Domingo", "Nuevo episodio cada semana", "max-hbo", "#3b0764", "#a855f7"),
  release("r3", "Guardianes del Alba", "Película", "Aventura", "Miércoles", "Estreno exclusivo", "disney-plus", "#0c4a6e", "#38bdf8"),
  release("r4", "Kaiju Academy", "Anime", "Acción", "Sábado", "Estreno simultáneo con Japón", "crunchyroll", "#7c2d12", "#fb923c"),
  release("r5", "Noches de Lima", "Álbum", "Pop urbano", "Jueves", "Álbum completo sin anuncios", "spotify-premium", "#14532d", "#22c55e"),
  release("r6", "Final de Copa", "Deporte", "Fútbol en vivo", "Domingo", "Transmisión en vivo", "prime-video", "#1e3a8a", "#60a5fa"),
];

// ==================== Primeros pasos (cliente nuevo) ====================

export interface OnboardingStep {
  id: string;
  titulo: string;
  premio: number;
  href: string;
}

export const ONBOARDING: OnboardingStep[] = [
  { id: "cuenta", titulo: "Crea tu cuenta", premio: 0, href: "/register" },
  { id: "checkin", titulo: "Reclama tu primer check-in", premio: 5, href: "/recompensas#misiones-title" },
  { id: "compra", titulo: "Haz tu primera compra", premio: 200, href: "/products" },
  { id: "whatsapp", titulo: "Verifica tu WhatsApp", premio: 100, href: "/account" },
  { id: "resena", titulo: "Deja tu primera reseña", premio: 100, href: "/account" },
];
/** Premio por completar todos los pasos en la primera semana */
export let ONBOARDING_PRIZE = "Caja mágica gratis";

// ==================== Pedido de ejemplo (pantalla de pedido confirmado) ====================
export const SAMPLE_ORDER = {
  numero: "ORD-48291",
  items: [
    { product: find("netflix-premium"), plan: (find("netflix-premium").plans ?? [])[1] },
    { product: find("spotify-premium"), plan: (find("spotify-premium").plans ?? [])[0] },
  ],
  total: 82.8,
  zcoins: 248,
  referido: "BRUNO-7K2",
};

// ==================== Estrenos reales ====================
// Con backend los carga el equipo en el panel: se cambia esta misma lista.

if (process.env.NEXT_PUBLIC_USE_MOCKS !== "true" && !!process.env.NEXT_PUBLIC_API_URL) RELEASES.splice(0, RELEASES.length);

const TYPE_COLORS: Record<Release["tipo"], [string, string]> = {
  Serie: ["#7f1d1d", "#ef4444"],
  Película: ["#0c4a6e", "#38bdf8"],
  Anime: ["#7c2d12", "#fb923c"],
  Álbum: ["#14532d", "#22c55e"],
  Deporte: ["#1e3a8a", "#60a5fa"],
};

export function applyLiveReleases(list: { id: string; titulo: string; tipo: string; genero: string; dia: string; nota: string; product: Product; poster?: string | null; fuente?: string }[], dondeVer = false) {
  WATCH.active = dondeVer;
  WATCH.source = list.some((r) => r.fuente === "tmdb") ? "tmdb" : list.some((r) => r.fuente === "tvmaze") ? "tvmaze" : "";
  WATCH.auto = WATCH.source !== "";
  RELEASES.splice(
    0,
    RELEASES.length,
    ...list.map((r): Release => {
      const tipo = (r.tipo in TYPE_COLORS ? r.tipo : "Serie") as Release["tipo"];
      const [from, to] = TYPE_COLORS[tipo];
      return { id: r.id, titulo: r.titulo, tipo, genero: r.genero, dia: r.dia, nota: r.nota, product: r.product, from, to, poster: r.poster ?? null };
    }),
  );
}

/** Con backend: los Zcoins de cada primer paso salen de las reglas; el premio extra por completarlos no existe. */
export function applyLiveOnboarding(rules: { checkin?: number[]; bonos?: { primeraCompra: number; whatsapp: number; resena: number } }) {
  const premio: Record<string, number> = { cuenta: 0, checkin: rules.checkin?.[0] ?? 0, compra: rules.bonos?.primeraCompra ?? 0, whatsapp: rules.bonos?.whatsapp ?? 0, resena: rules.bonos?.resena ?? 0 };
  for (const step of ONBOARDING) step.premio = premio[step.id] ?? 0;
  ONBOARDING_PRIZE = "";
}
