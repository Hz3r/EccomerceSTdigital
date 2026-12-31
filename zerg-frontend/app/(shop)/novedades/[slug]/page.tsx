"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Clock, Link2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductCover } from "@/components/product/product-cover";
import { ArticleCard } from "@/components/community/article-card";
import { ArticleCover } from "@/components/community/article-cover";
import { cheapestPlan, formatPrice } from "@/lib/catalog";
import { ARTICLES, LIVE_ARTICLES, articleDate } from "@/lib/demo/community-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";

/** Barra fina arriba de la página que avanza con la lectura. Solo mueve `transform`. */
function ReadingProgress({ target }: { target: React.RefObject<HTMLElement | null> }) {
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = target.current;
      if (!el || !bar.current) return;
      const rect = el.getBoundingClientRect();
      const total = rect.height - window.innerHeight * 0.6;
      const done = total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 1;
      bar.current.style.transform = `scaleX(${done})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [target]);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-1">
      <span ref={bar} className="block h-full origin-left bg-brand" style={{ transform: "scaleX(0)" }} />
    </div>
  );
}

// Una novedad: el texto, el servicio del que habla y otras publicaciones.
export default function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  useDemoRewards();
  const article = ARTICLES.find((a) => a.slug === slug);
  const body = useRef<HTMLElement>(null);
  const [copied, setCopied] = useState(false);

  if (!article && !LIVE_ARTICLES.ready) {
    return <div aria-busy className="mx-auto min-h-[60vh] max-w-lg px-4 py-20 md:px-6" />;
  }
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

  const index = ARTICLES.indexOf(article);
  const next = ARTICLES[(index + 1) % ARTICLES.length];
  // Primero los del mismo tema; nunca el que ya se ofrece como "siguiente"
  const pool = ARTICLES.filter((a) => a.slug !== article.slug && a.slug !== next.slug);
  const others = [...pool.filter((a) => a.categoria === article.categoria), ...pool.filter((a) => a.categoria !== article.categoria)].slice(0, 3);
  const headings = article.cuerpo.filter((b) => b.startsWith("## ")).map((b, i) => ({ id: `parte-${i + 1}`, text: b.slice(3) }));
  const idOf = (block: string) => headings.find((h) => h.text === block.slice(3))?.id;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Sin permiso de portapapeles: la dirección sigue en la barra del navegador
    }
  };
  const shareOnWhatsApp = () => window.open(`https://wa.me/?text=${encodeURIComponent(`${article.titulo} ${window.location.href}`)}`, "_blank", "noopener,noreferrer");
  const plan = article.producto ? cheapestPlan(article.producto) : null;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <ReadingProgress target={body} />
      <Link href="/novedades" className="inline-flex items-center gap-1.5 text-sm font-medium hover:text-brand-strong">
        <ArrowLeft className="size-4" />
        Novedades
      </Link>

      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12">
      <article ref={body} className="min-w-0 max-w-3xl">
        <p className="text-xs font-bold tracking-widest text-brand-strong uppercase">{article.categoria}</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-balance md:text-5xl">{article.titulo}</h1>
        <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Clock className="size-4" />
          {articleDate(article.fecha)} · {article.minutos} min de lectura
        </p>
        <ArticleCover article={article} size="lg" badge={false} className="mt-6 aspect-[16/8] rounded-3xl md:aspect-[16/7]" />

        <p className="mt-8 text-lg text-muted-foreground">{article.resumen}</p>
        <div className="mt-6 space-y-4 text-base leading-relaxed">
          {article.cuerpo.map((block) =>
            block.startsWith("## ") ? (
              <h2 key={block} id={idOf(block)} className="scroll-mt-40 pt-2 text-xl font-extrabold tracking-tight">
                {block.slice(3)}
              </h2>
            ) : (
              <p key={block}>{block}</p>
            )
          )}
        </div>


        {/* Compartir y lo siguiente para leer */}
        <div className="mt-10 flex flex-wrap items-center gap-2 border-t pt-6">
          <span className="mr-1 text-sm font-semibold">¿Te sirvió? Compártelo</span>
          <Button variant="outline" size="sm" className="h-9 rounded-lg" onClick={copy}>
            {copied ? <Check className="size-4 text-brand-strong" /> : <Link2 className="size-4" />}
            {copied ? "Enlace copiado" : "Copiar enlace"}
          </Button>
          <Button variant="outline" size="sm" className="h-9 rounded-lg" onClick={shareOnWhatsApp}>
            <MessageCircle className="size-4 text-[#25D366]" />
            WhatsApp
          </Button>
        </div>

        {next.slug !== article.slug && (
        <Link href={`/novedades/${next.slug}`} className="group mt-6 flex items-center gap-4 rounded-2xl border bg-card p-4 card-lift focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <ArticleCover article={next} size="sm" badge={false} className="size-16 shrink-0 rounded-xl" />
          <span className="min-w-0 flex-1">
            <span className="text-xs font-semibold text-muted-foreground">Siguiente · {next.categoria}</span>
            <span className="block font-extrabold tracking-tight text-balance group-hover:text-brand-strong">{next.titulo}</span>
          </span>
          <ArrowRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" />
        </Link>
        )}
      </article>

      {/* Columna lateral: el servicio del que habla el artículo y más lecturas */}
      <aside className="space-y-6 self-start lg:sticky lg:top-36">
        {headings.length > 1 && (
          <nav aria-labelledby="indice-title" className="hidden rounded-3xl border bg-card p-5 lg:block">
            <h2 id="indice-title" className="text-sm font-bold">
              En este artículo
            </h2>
            <ol className="mt-3 space-y-2 border-l pl-4 text-sm">
              {headings.map((h) => (
                <li key={h.id}>
                  <a href={`#${h.id}`} className="text-muted-foreground hover:text-foreground">
                    {h.text}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        {article.producto && (
          <div className="rounded-3xl bg-brand-mint p-5 ring-1 ring-brand/15">
            <div className="flex items-center gap-4">
            <ProductCover product={article.producto} variant="tarjeta" size="sm" className="size-20 shrink-0 rounded-2xl" />
            <div className="flex-1">
              <p className="font-bold">Velo con {article.producto.nombre}</p>
              <p className="text-sm text-muted-foreground">{plan ? `Desde ${formatPrice(plan.precio)}, con entrega inmediata y garantía.` : "Entrega inmediata y garantía."}</p>
            </div>
            </div>
            <Button className="mt-4 h-10 w-full rounded-xl" render={<Link href={`/product/${article.producto.slug}`} />} nativeButton={false}>
              Ver planes
            </Button>
          </div>
        )}
        <section hidden={others.length === 0} aria-labelledby="mas-title">
          <h2 id="mas-title" className="text-lg font-extrabold tracking-tight">
            Sigue leyendo
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {others.map((other) => (
              <li key={other.slug}>
                <ArticleCard article={other} compact />
              </li>
            ))}
          </ul>
        </section>
      </aside>
      </div>
    </div>
  );
}
