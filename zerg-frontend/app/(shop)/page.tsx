import { CatalogSeed } from "@/components/catalog-seed";
import { HomePage } from "@/components/home/home-page";
import { getCatalogSnapshot } from "@/lib/catalog-server";

// La portada se regenera como mucho cada 60 s con el catálogo al día
export const revalidate = 60;

export default async function Home() {
  const catalog = await getCatalogSnapshot();
  return (
    <>
      <CatalogSeed data={catalog} />
      <HomePage />
    </>
  );
}
