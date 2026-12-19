// DATOS DE DEMOSTRACIÓN de Mi cuenta (rama v2, etapa visual).
import { mockProducts } from "@/lib/mock-data";

const name = (slug: string) => mockProducts.find((p) => p.slug === slug)?.nombre ?? slug;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

export interface DemoOrder {
  numero: string;
  fecha: string;
  estado: "En revisión" | "Enviado" | "Completado";
  total: number;
  items: string[];
  zcoins: number;
}

export const DEMO_ORDERS: Record<string, DemoOrder[]> = {
  visitante: [],
  nuevo: [],
  activo: [
    { numero: "ORD-48213", fecha: daysAgo(1), estado: "Enviado", total: 67.9, items: [`${name("netflix-premium")} · 3 meses`], zcoins: 204 },
    { numero: "ORD-47990", fecha: daysAgo(9), estado: "Completado", total: 40.9, items: [`${name("spotify-premium")} · 3 meses`], zcoins: 123 },
    { numero: "ORD-47102", fecha: daysAgo(33), estado: "Completado", total: 41.8, items: [`${name("netflix-premium")} · 1 mes`, `${name("disney-plus")} · 1 mes`], zcoins: 125 },
  ],
  top: [
    { numero: "ORD-48291", fecha: daysAgo(0), estado: "En revisión", total: 82.8, items: [`${name("netflix-premium")} · 3 meses`, `${name("spotify-premium")} · 1 mes`], zcoins: 248 },
    { numero: "ORD-48102", fecha: daysAgo(7), estado: "Completado", total: 420, items: ["Pack Streaming anual"], zcoins: 1260 },
    { numero: "ORD-47755", fecha: daysAgo(16), estado: "Completado", total: 147.9, items: [`${name("spotify-premium")} · 12 meses`], zcoins: 1035 },
    { numero: "ORD-47410", fecha: daysAgo(24), estado: "Completado", total: 86.9, items: [`${name("youtube-premium")} · 6 meses`], zcoins: 608 },
  ],
};

export interface DemoAccount {
  email: string;
  whatsapp: string;
  whatsappVerificado: boolean;
  cumple: string;
  miembroDesde: string;
}

export const DEMO_ACCOUNTS: Record<string, DemoAccount> = {
  nuevo: { email: "ana@gmail.com", whatsapp: "", whatsappVerificado: false, cumple: "", miembroDesde: daysAgo(2) },
  activo: { email: "bruno@gmail.com", whatsapp: "987 654 321", whatsappVerificado: true, cumple: "", miembroDesde: daysAgo(124) },
  top: { email: "carla@gmail.com", whatsapp: "955 666 777", whatsappVerificado: true, cumple: "1994-03-18", miembroDesde: daysAgo(430) },
};

/** Avisos que el cliente puede encender o apagar, por tema y por canal */
export const NOTIFICATION_TOPICS = [
  { id: "vencimientos", titulo: "Vencimientos y renovaciones", texto: "Te avisamos antes de que se acabe un plan.", fijo: true },
  { id: "recompensas", titulo: "Recompensas", texto: "Zcoins ganados, premios y tu racha." },
  { id: "ofertas", titulo: "Ofertas y cupones", texto: "Ofertas relámpago y cupones por vencer." },
  { id: "novedades", titulo: "Novedades", texto: "Estrenos de la semana y noticias de la tienda." },
] as const;
export const NOTIFICATION_CHANNELS = ["WhatsApp", "Correo", "Web"] as const;
