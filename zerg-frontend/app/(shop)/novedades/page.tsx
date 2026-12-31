"use client";

import { useState } from "react";
import { LayoutGrid } from "lucide-react";
import { ArticleCard } from "@/components/community/article-card";
import { CATEGORY_ICON } from "@/components/community/article-cover";
import { Newsletter } from "@/components/layout/newsletter";
import { ARTICLES, ARTICLE_CATEGORIES, type ArticleCategory } from "@/lib/demo/community-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { cn } from "@/lib/utils";

const COPY: Record<ArticleCategory, string> = {
  Estrenos: "Qué llega esta semana y dónde verlo.",
  Guías: "Trucos para sacarle más a tus servicios.",
  Tienda: "Lo nuevo de ZERG: funciones, premios y cambios.",
  Ahorro: "Cuentas claras para pagar menos cada mes.",
};

// Novedades: estrenos, guías y noticias de la tienda. Contenido que trae visitas aunque no se compre.
export default function NewsPage() {
  const [category, setCategory] = useState<ArticleCategory | "Todo">("Todo");
  // Se repinta cuando llegan las novedades reales
  useDemoRewards();
  const list = category === "Todo" ? ARTICLES : ARTICLES.filter((a) => a.categoria === category);
  const [first, ...rest] = list;
  // En "Todo", los tres siguientes acompañan al destacado; el resto va a la cuadrícula
  const side = category === "Todo" ? rest.slice(0, 3) : [];
  const grid = category === "Todo" ? rest.slice(3) : rest;

  return (
    <>
      <div className="mx-auto w-full max-w-7xl px-4 pt-8 md:px-6 md:pt-12">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Novedades</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {category === "Todo" ? "Estrenos de la semana, guías para sacarle más a tus servicios y lo nuevo de la tienda." : COPY[category]}
            </p>
          </div>

          <div role="group" aria-label="Filtrar por tema" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:px-0 lg:pb-0">
            {(["Todo", ...ARTICLE_CATEGORIES] as const).map((c) => {
              const Icon = c === "Todo" ? LayoutGrid : CATEGORY_ICON[c];
              const count = c === "Todo" ? ARTICLES.length : ARTICLES.filter((a) => a.categoria === c).length;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    category === c ? "border-brand bg-brand text-brand-ink" : "bg-card hover:border-brand"
                  )}
                >
                  <Icon className="size-4" />
                  {c}
                  <span className={cn("text-xs tabular-nums", category === c ? "opacity-70" : "text-muted-foreground")}>{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {first ? (
          <>
            <div className={cn("mt-6 grid gap-4", side.length > 0 && "lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]")}>
              <ArticleCard article={first} featured />
              {side.length > 0 && (
                <section aria-labelledby="ultimo-title" className="flex flex-col">
                  <h2 id="ultimo-title" className="text-sm font-bold tracking-tight text-muted-foreground">
                    Lo último
                  </h2>
                  <ul className="mt-3 grid flex-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
                    {side.map((article) => (
                      <li key={article.slug}>
                        <ArticleCard article={article} compact />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            {grid.length > 0 && (
              <section aria-labelledby="mas-pub-title" className="mt-10">
                <h2 id="mas-pub-title" className="text-xl font-extrabold tracking-tight">
                  {category === "Todo" ? "Más publicaciones" : `Más de ${category}`}
                </h2>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
                  {grid.map((article) => (
                    <li key={article.slug}>
                      <ArticleCard article={article} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        ) : (
          <p className="mt-10 text-center text-sm text-muted-foreground">Todavía no hay publicaciones en este tema.</p>
        )}
      </div>
      <Newsletter />
    </>
  );
}
