"use client";

import { seedCatalog } from "@/hooks/useCatalog";
import type { CatalogSnapshot } from "@/lib/catalog-server";

/**
 * Deja el catálogo que vino del servidor listo para useCatalog. Se renderiza antes que la página:
 * cuando la página lee el catálogo, ya está aquí y no hace falta pedirlo al backend.
 */
export function CatalogSeed({ data }: { data: CatalogSnapshot | null }) {
  if (data) seedCatalog(data);
  return null;
}
