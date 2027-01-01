import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Qué ver esta semana: series y estrenos",
  description: "Las series y estrenos de la semana, y con qué plan verlos.",
  alternates: { canonical: "/que-ver" },
};

export default function WhatToWatchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
