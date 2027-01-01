import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "¿Dónde verlo? Busca una película o serie",
  description: "Escribe el título y te decimos en qué plataforma está disponible en Perú y con qué plan verlo.",
  alternates: { canonical: "/donde-ver" },
};

export default function WhereToWatchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
