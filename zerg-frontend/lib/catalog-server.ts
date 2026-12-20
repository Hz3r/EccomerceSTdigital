import { normalizeProduct } from "@/lib/api";
import type { Category, Product } from "@/types";

// El catálogo se lee en el servidor y viaja dentro de la página: el navegador ya lo tiene al abrirla
// y puede pedir las fotos de inmediato, sin esperar otra ida y vuelta al backend.
// Se guarda 60 s (cambios del admin tardan como mucho un minuto en verse; la tienda igual se
// refresca sola en el navegador cuando el admin cambia algo).
export interface CatalogSnapshot {
  products: Product[];
  categories: Category[];
}

const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");

async function getJson<T>(path: string): Promise<T | null> {
  if (!API_URL || process.env.NEXT_PUBLIC_USE_MOCKS === "true") return null;
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    return ((await res.json()) as { data: T }).data;
  } catch {
    // Backend caído o sin red al compilar: la página carga el catálogo en el navegador, como antes
    return null;
  }
}

export async function getCatalogSnapshot(): Promise<CatalogSnapshot | null> {
  const [products, categories] = await Promise.all([getJson<Product[]>("/products"), getJson<Category[]>("/categories")]);
  if (!products || !categories) return null;
  return {
    products: products.map(normalizeProduct).filter((p) => p.isActivo),
    categories: categories.filter((c) => c.isActive),
  };
}
