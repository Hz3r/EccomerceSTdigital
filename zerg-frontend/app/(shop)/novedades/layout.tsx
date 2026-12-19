import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Novedades: estrenos, guías y noticias",
  description: "Estrenos de la semana, guías para aprovechar tus servicios y las novedades de la tienda.",
  alternates: { canonical: "/novedades" },
};

export default function NewsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
