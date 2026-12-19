import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Invita y gana: programa de referidos y embajadores",
  description: "Comparte tu enlace: tú y tu amigo ganan Zcoins con su primera compra. Si creas contenido, sé embajador y gana comisión.",
  alternates: { canonical: "/referidos" },
};

export default function ReferralsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
