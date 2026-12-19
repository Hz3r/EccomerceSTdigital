"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductCover } from "@/components/product/product-cover";
import { ArticleCard } from "@/components/community/article-card";
import { cheapestPlan, formatPrice } from "@/lib/catalog";
import { ARTICLES, articleDate } from "@/lib/demo/community-data";

// Una novedad: el texto, el servicio del que habla y otras publicaciones.
export default function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const article = ARTICLES.find((a) => a.slug === slug);

  if (!article) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center md:px-6">
        <h1 className="text-2xl font-extrabold tracking-tight">No encontramos esa publicación</h1>
        <Button className="mt-6 rounded-lg" render={<Link href="/novedades" />} nativeButton={false}>
          Ver novedades
        </Button>
      </div>
    );
  }

  const others = ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 3);
  const plan = article.producto ? cheapestPlan(article.producto) : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6 md:py-12">
      <Link href="/novedades" className="inline-flex items-center gap-1.5 text-sm font-medium hover:text-brand-strong">
        <ArrowLeft className="size-4" />
        Novedades
      </Link>

      <article className="mx-auto mt-6 max-w-3xl">
        <p className="text-xs font-bold tracking-widest text-brand-strong uppercase">{article.categoria}</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-balance md:text-5xl">{article.titulo}</h1>
        <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Clock className="size-4" />
          {articleDate(article.fecha)} · {article.minutos} min de lectura
        </p>
        <div className="relative mt-6 aspect-[16/7] overflow-hidden rounded-3xl" style={{ backgroundImage: `linear-gradient(135deg, ${article.from}, ${article.to})` }}>
          <span aria-hidden className="absolute inset-0 bg-checker opacity-20" />
        </div>

        <p className="mt-8 text-lg text-muted-foreground">{article.resumen}</p>
        <div className="mt-6 space-y-4 text-base leading-relaxed">
          {article.cuerpo.map((block) =>
            block.startsWith("## ") ? (
              <h2 key={block} className="pt-2 text-xl font-extrabold tracking-tight">
                {block.slice(3)}
              </h2>
            ) : (
              <p key={block}>{block}</p>
            )
          )}
        </div>

        {article.producto && (
          <aside className="mt-10 flex flex-col items-start gap-4 rounded-3xl bg-brand-mint p-5 ring-1 ring-brand/15 sm:flex-row sm:items-center">
            <ProductCover product={article.producto} variant="tarjeta" size="sm" className="size-16 shrink-0 rounded-2xl" />
            <div className="flex-1">
              <p className="font-bold">Velo con {article.producto.nombre}</p>
              <p className="text-sm text-muted-foreground">{plan ? `Desde ${formatPrice(plan.precio)}, con entrega inmediata y garantía.` : "Entrega inmediata y garantía."}</p>
            </div>
            <Button className="h-10 rounded-xl" render={<Link href={`/product/${article.producto.slug}`} />} nativeButton={false}>
              Ver planes
            </Button>
          </aside>
        )}
      </article>

      <section aria-labelledby="mas-title" className="mt-14">
        <h2 id="mas-title" className="text-2xl font-extrabold tracking-tight">
          Sigue leyendo
        </h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((other) => (
            <li key={other.slug}>
              <ArticleCard article={other} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
