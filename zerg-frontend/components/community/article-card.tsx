import Link from "next/link";
import { Clock } from "lucide-react";
import { articleDate, type Article } from "@/lib/demo/community-data";
import { cn } from "@/lib/utils";

/** Tarjeta de una novedad. `featured` la muestra en grande, a dos columnas. */
export function ArticleCard({ article, featured }: { article: Article; featured?: boolean }) {
  return (
    <Link
      href={`/novedades/${article.slug}`}
      className={cn(
        "group flex h-full overflow-hidden rounded-3xl border bg-card transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        featured ? "flex-col md:flex-row" : "flex-col"
      )}
    >
      <div
        className={cn("relative flex shrink-0 items-end p-4 text-white", featured ? "aspect-[16/9] md:aspect-auto md:w-1/2" : "aspect-[16/9]")}
        style={{ backgroundImage: `linear-gradient(135deg, ${article.from}, ${article.to})` }}
      >
        <span aria-hidden className="absolute inset-0 bg-checker opacity-20" />
        <span className="relative rounded-full bg-black/45 px-2.5 py-0.5 text-xs font-semibold">{article.categoria}</span>
      </div>
      <div className={cn("flex flex-1 flex-col", featured ? "p-6 md:p-8" : "p-4")}>
        <h3 className={cn("font-extrabold tracking-tight text-balance group-hover:text-brand-strong", featured ? "text-2xl md:text-3xl" : "text-lg leading-snug")}>{article.titulo}</h3>
        <p className={cn("mt-2 flex-1 text-muted-foreground", featured ? "text-base" : "line-clamp-2 text-sm")}>{article.resumen}</p>
        <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="size-3.5" />
          {articleDate(article.fecha)} · {article.minutos} min de lectura
        </p>
      </div>
    </Link>
  );
}
