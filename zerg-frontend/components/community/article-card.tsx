import Link from "next/link";
import { Clock } from "lucide-react";
import { articleDate, type Article } from "@/lib/demo/community-data";
import { cn } from "@/lib/utils";

/**
 * Tarjeta de una novedad. `featured` la muestra en grande, a dos columnas.
 * `compact` es la fila con miniatura; sin él, la tarjeta es fila en móvil y vertical desde tablet.
 */
export function ArticleCard({ article, featured, compact }: { article: Article; featured?: boolean; compact?: boolean }) {
  const row = !featured;
  return (
    <Link
      href={`/novedades/${article.slug}`}
      className={cn(
        "group flex h-full overflow-hidden border bg-card card-lift focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        featured ? "flex-col rounded-3xl md:flex-row" : compact ? "rounded-2xl" : "rounded-2xl sm:flex-col sm:rounded-3xl"
      )}
    >
      <div
        className={cn(
          "relative flex shrink-0 items-end text-white",
          featured ? "aspect-[16/9] p-4 md:aspect-auto md:w-1/2" : compact ? "w-24 p-2" : "w-28 p-2 sm:aspect-[16/9] sm:w-auto sm:p-4"
        )}
        style={{ backgroundImage: `linear-gradient(135deg, ${article.from}, ${article.to})` }}
      >
        <span aria-hidden className="absolute inset-0 bg-checker opacity-20" />
        <span className={cn("relative rounded-full bg-black/45 font-semibold", row ? "px-2 py-0.5 text-[10px] sm:text-xs" : "px-2.5 py-0.5 text-xs", compact && "sm:text-[10px]")}>{article.categoria}</span>
      </div>
      <div className={cn("flex min-w-0 flex-1 flex-col", featured ? "p-6 md:p-8" : compact ? "p-3" : "p-3 sm:p-4")}>
        <h3
          className={cn(
            "font-extrabold tracking-tight text-balance group-hover:text-brand-strong",
            featured ? "text-2xl md:text-3xl" : compact ? "text-sm leading-snug" : "text-[15px] leading-snug sm:text-lg"
          )}
        >
          {article.titulo}
        </h3>
        {!compact && <p className={cn("mt-2 flex-1 text-muted-foreground", featured ? "text-base" : "line-clamp-2 hidden text-sm sm:[display:-webkit-box]")}>{article.resumen}</p>}
        <p className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", featured ? "mt-4" : compact ? "mt-auto pt-2" : "mt-auto pt-2 sm:mt-4 sm:pt-0")}>
          <Clock className="size-3.5 shrink-0" />
          {articleDate(article.fecha)} · {article.minutos} min{!compact && " de lectura"}
        </p>
      </div>
    </Link>
  );
}
