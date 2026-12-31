import { BookOpen, Clapperboard, PiggyBank, Store, type LucideIcon } from "lucide-react";
import { ProductCover } from "@/components/product/product-cover";
import type { Article, ArticleCategory } from "@/lib/demo/community-data";
import { cn } from "@/lib/utils";

export const CATEGORY_ICON: Record<ArticleCategory, LucideIcon> = { Estrenos: Clapperboard, Guías: BookOpen, Tienda: Store, Ahorro: PiggyBank };

/**
 * Portada de una novedad cuando no hay foto: el color del tema, la trama de ZERG, el icono de la
 * categoría en grande y, si el artículo habla de un servicio, su portada. `size` ajusta los adornos.
 */
export function ArticleCover({ article, size = "md", badge = true, className }: { article: Article; size?: "sm" | "md" | "lg"; badge?: boolean; className?: string }) {
  const Icon = CATEGORY_ICON[article.categoria];
  return (
    <div className={cn("relative overflow-hidden text-white", className)} style={{ backgroundImage: `linear-gradient(135deg, ${article.from}, ${article.to})` }}>
      <span aria-hidden className="absolute inset-0 bg-checker opacity-15" />
      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
      <Icon
        aria-hidden
        strokeWidth={1.25}
        className={cn("absolute text-white/20", size === "sm" ? "-right-3 -bottom-3 size-16" : size === "md" ? "-right-6 -bottom-8 size-40" : "-right-6 -bottom-8 size-44 md:-right-8 md:-bottom-12 md:size-72")}
      />
      {size !== "sm" && (
        <>
          <span aria-hidden className={cn("absolute rotate-45 rounded-md bg-white/15", size === "lg" ? "top-10 right-[38%] size-8" : "top-5 right-[42%] size-5")} />
          <span aria-hidden className={cn("absolute rotate-45 rounded-sm bg-brand-yellow/80", size === "lg" ? "top-24 right-[30%] size-4" : "top-12 right-[34%] size-2.5")} />
        </>
      )}
      {article.producto && size !== "sm" && (
        <span className={cn("absolute overflow-hidden rounded-2xl shadow-xl ring-2 ring-white/40", size === "lg" ? "top-5 left-5 size-20 md:top-8 md:left-8 md:size-24" : "top-4 left-4 size-20")}>
          <ProductCover product={article.producto} variant="tarjeta" size="sm" className="size-full rounded-none" />
        </span>
      )}
      {badge && (
        <span className={cn("absolute rounded-full bg-black/50 font-semibold backdrop-blur-none", size === "sm" ? "bottom-2 left-2 px-2 py-0.5 text-[10px]" : "bottom-4 left-4 px-2.5 py-0.5 text-xs")}>
          {article.categoria}
        </span>
      )}
    </div>
  );
}
