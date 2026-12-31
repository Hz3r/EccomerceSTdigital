import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { ArticleCover } from "@/components/community/article-cover";
import { articleDate, type Article } from "@/lib/demo/community-data";
import { cn } from "@/lib/utils";

/**
 * Tarjeta de una novedad. `featured` es la grande, con la portada arriba y el título encima.
 * `compact` es la fila con miniatura; sin ninguno, la tarjeta es fila en móvil y vertical desde tablet.
 */
export function ArticleCard({ article, featured, compact }: { article: Article; featured?: boolean; compact?: boolean }) {
  const meta = (
    <>
      <Clock className="size-3.5 shrink-0" />
      {articleDate(article.fecha)} · {article.minutos} min{!compact && " de lectura"}
    </>
  );

  if (featured) {
    return (
      <Link
        href={`/novedades/${article.slug}`}
        className="group relative flex h-full min-h-[22rem] flex-col justify-end overflow-hidden rounded-3xl card-lift focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-[26rem]"
      >
        <ArticleCover article={article} size="lg" badge={false} className="absolute inset-0" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
        <div className="relative p-6 text-white md:p-8">
          <span className="rounded-full bg-brand-yellow px-2.5 py-0.5 text-xs font-bold text-brand-ink">{article.categoria}</span>
          <h3 className="mt-3 max-w-2xl text-2xl font-extrabold tracking-tight text-balance md:text-4xl">{article.titulo}</h3>
          <p className="mt-2 max-w-xl text-sm text-white/80 md:text-base">{article.resumen}</p>
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/70">
            <span className="flex items-center gap-1.5">{meta}</span>
            <span className="inline-flex items-center gap-1 font-semibold text-brand-bright">
              Leer
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
            </span>
          </p>
        </div>
      </Link>
    );
  }

  return (
    <Link
      href={`/novedades/${article.slug}`}
      className={cn(
        "group flex h-full overflow-hidden rounded-2xl border bg-card card-lift focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        !compact && "sm:flex-col sm:rounded-3xl"
      )}
    >
      {/* Miniatura: en fila para móvil y para `compact`; portada completa desde tablet */}
      <ArticleCover article={article} size="sm" className={cn("w-24 shrink-0", !compact && "sm:hidden")} />
      {!compact && <ArticleCover article={article} size="md" className="hidden aspect-[16/9] shrink-0 sm:block" />}
      <div className={cn("flex min-w-0 flex-1 flex-col p-3", !compact && "sm:p-4")}>
        <h3 className={cn("font-extrabold tracking-tight text-balance group-hover:text-brand-strong", compact ? "text-sm leading-snug" : "text-[15px] leading-snug sm:text-lg")}>
          {article.titulo}
        </h3>
        {!compact && <p className="mt-2 line-clamp-2 hidden flex-1 text-sm text-muted-foreground sm:[display:-webkit-box]">{article.resumen}</p>}
        <p className={cn("mt-auto flex items-center gap-1.5 pt-2 text-xs text-muted-foreground", !compact && "sm:mt-4 sm:pt-0")}>{meta}</p>
      </div>
    </Link>
  );
}
