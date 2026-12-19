import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Ofertas: relámpago, oferta del día y packs",
  description: "Ofertas relámpago con tiempo limitado, la oferta del día y packs de streaming, música e IA con descuento.",
  alternates: { canonical: "/ofertas" },
};

export default function OffersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
