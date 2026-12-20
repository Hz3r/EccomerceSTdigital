import type { Metadata } from "next";
import { CatalogSeed } from "@/components/catalog-seed";
import { getCatalogSnapshot } from "@/lib/catalog-server";

// La página se regenera como mucho cada 60 s con el catálogo al día
export const revalidate = 60;

export const metadata: Metadata = {
  title: "Todos los productos: streaming, música, IA y más",
  description: "Netflix, Spotify, Disney+, Max, ChatGPT, Canva y más servicios digitales al mejor precio. Paga con Yape, Plin o tarjeta y recibe tu acceso al instante.",
  alternates: { canonical: "/products" },
};

export default async function ProductsLayout({ children }: { children: React.ReactNode }) {
  const catalog = await getCatalogSnapshot();
  return (
    <>
      <CatalogSeed data={catalog} />
      {children}
    </>
  );
}
