import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Programa de recompensas: gana puntos en cada compra",
  description: "Gana puntos con cada compra, sube de nivel y canjéalos como descuento en tus servicios de streaming, música e IA.",
  alternates: { canonical: "/recompensas" },
};

export default function RewardsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
