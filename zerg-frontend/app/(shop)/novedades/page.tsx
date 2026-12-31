"use client";

import { useState } from "react";
import { ArticleCard } from "@/components/community/article-card";
import { ARTICLES, ARTICLE_CATEGORIES, type ArticleCategory } from "@/lib/demo/community-data";
import { cn } from "@/lib/utils";

// Novedades: estrenos, guías y noticias de la tienda. Contenido que trae visitas aunque no se compre.
export default function NewsPage() {
  const [category, setCategory] = useState<ArticleCategory | "Todo">("Todo");
  const list = category === "Todo" ? ARTICLES : ARTICLES.filter((a) => a.categoria === category);
  const [first, ...rest] = list;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Novedades</h1>
      <p className="mt-1 text-sm text-muted-foreground">Estrenos de la semana, guías para sacarle más a tus servicios y lo nuevo de la tienda.</p>

      <div role="group" aria-label="Filtrar por tema" className="mt-6 flex flex-wrap gap-2">
        {(["Todo", ...ARTICLE_CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              category === c ? "border-brand bg-brand text-brand-ink" : "hover:border-brand"
            )}
          >
            {c}
          </button>
        ))}
      </div>

      {first ? (
        <>
          <div className="mt-6">
            <ArticleCard article={first} featured />
          </div>
          {rest.length > 0 && (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
              {rest.map((article) => (
                <li key={article.slug}>
                  <ArticleCard article={article} />
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="mt-10 text-center text-sm text-muted-foreground">Todavía no hay publicaciones en este tema.</p>
      )}
    </div>
  );
}
