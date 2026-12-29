"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgePercent,
  Headphones,
  ShieldCheck,
  TrendingUp,
  Zap,
} from "lucide-react";
import { ProductCover } from "@/components/product/product-cover";
import { ProductTile } from "@/components/product/product-tile";
import { CategorySpotlight } from "@/components/home/category-spotlight";
import { ExploreCategories } from "@/components/home/explore-categories";
import { GrowWithZerg, ZergShield } from "@/components/home/grow-with-zerg";
import { hasNewArrivals, NewArrivals } from "@/components/home/new-arrivals";
import { Rail } from "@/components/home/rail";
import { SectionHeader } from "@/components/home/section-header";
import { Testimonials } from "@/components/home/testimonials";
import { ProgressStrip } from "@/components/home/progress-strip";
import { HomeOffers } from "@/components/home/home-offers";
import { WatchThisWeek } from "@/components/home/watch-this-week";
import { ArticleCard } from "@/components/community/article-card";
import { ARTICLES } from "@/lib/demo/community-data";
import { Newsletter } from "@/components/layout/newsletter";
import { SearchBox } from "@/components/layout/search-box";
import { HERO_SEARCH_ID } from "@/components/layout/navbar";
import { useSite } from "@/hooks/useSiteSettings";
import { useLiveVersion } from "@/lib/live";
import { getCategories, getLatestReviews, getProducts } from "@/lib/api";
import { bestDiscount, cheapestPlan, formatPrice } from "@/lib/catalog";
import { assetUrl } from "@/lib/site-settings";
import { cn } from "@/lib/utils";
import type { Category, Product, Review } from "@/types";

const FEATURES = [
  { icon: Zap, title: "Entrega inmediata", text: "Recibe tu acceso en minutos, 24/7." },
  { icon: ShieldCheck, title: "Garantía total", text: "Reemplazo sin costo durante tu plan." },
  { icon: BadgePercent, title: "Mejores precios", text: "Hasta 60% menos que el precio oficial." },
  { icon: Headphones, title: "Soporte humano", text: "Te atendemos por WhatsApp al instante." },
];

// Títulos propios para algunos carruseles; el resto usa el nombre y la descripción de la categoría.
const RAIL_COPY: Record<string, { title: string; subtitle: string }> = {
  ia: { title: "Inteligencia Artificial", subtitle: "Asistentes, imagen, video, voz y código" },
  diseno: { title: "Diseño y creatividad", subtitle: "Edición, recursos y herramientas para creadores" },
  streaming: { title: "Streaming", subtitle: "Series, películas y TV en vivo" },
};

/** Tarjeta de producto del hero: la destacada lleva etiqueta y botón de compra. */
function HeroCard({
  product,
  label,
  featured = false,
  priority = false,
  className,
}: {
  product: Product;
  label?: string;
  featured?: boolean;
  priority?: boolean;
  className?: string;
}) {
  const plan = cheapestPlan(product);
  return (
    <Link
      href={`/product/${product.slug}`}
      tabIndex={featured ? undefined : -1}
      aria-hidden={featured ? undefined : true}
      className={cn(
        "group block rounded-[1.25rem] border bg-[#0c1917] p-2 shadow-[0_30px_50px_-20px_rgb(0_0_0/0.75)] focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none",
        featured ? "z-10 border-brand/50" : "border-white/12",
        className
      )}
    >
      <div className="relative overflow-hidden rounded-[0.875rem]">
        <ProductCover product={product} size="md" priority={priority} showCategory={false} sizes="320px" className="aspect-[16/9] w-full" />
        {label && <span className="absolute top-2.5 left-2.5 rounded-lg bg-black/70 px-2.5 py-1 text-xs font-semibold text-white">{label}</span>}
      </div>
      <div className="flex items-end justify-between gap-3 px-2 pt-3 pb-1.5">
        <div className="min-w-0">
          <p className="text-xs text-white/55">{product.category?.nombre ?? "Digital"}</p>
          <p className="truncate text-[15px] font-semibold text-white">{product.nombre}</p>
        </div>
        {plan && (
          <div className="shrink-0 text-right">
            <p className="text-xs text-white/55">Desde</p>
            <p className="text-lg leading-tight font-extrabold tracking-tight text-white tabular-nums">{formatPrice(plan.precio)}</p>
          </div>
        )}
      </div>
      {featured && (
        <span className="mx-2 mt-1.5 mb-2 flex h-10 items-center justify-center gap-2 rounded-xl bg-brand text-sm font-semibold text-brand-ink transition-colors group-hover:bg-brand-bright">
          Comprar ahora
          <ArrowRight className="size-4" />
        </span>
      )}
    </Link>
  );
}

export default function Home() {
  const { portada } = useSite().settings;
  const { hero, destacado, secciones } = portada;
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reviews, setReviews] = useState<Review[]>([]);

  // Se actualiza en vivo cuando el admin cambia el catálogo
  const liveVersion = useLiveVersion("products", "plans", "categories", "reviews");

  useEffect(() => {
    Promise.all([
      getProducts().catch(() => []),
      getCategories().catch(() => []),
      getLatestReviews().catch(() => []),
    ])
      .then(([prods, cats, revs]) => {
        setProducts(prods.filter((p) => p.isActivo));
        setCategories(cats.filter((c) => c.isActive));
        setReviews(revs);
      })
      .finally(() => setIsLoading(false));
  }, [liveVersion]);

  // Tendencias: los productos con mejor descuento, empezando por un destacado de IA.
  // Tendencias: las elegidas en el admin (Portada) o, si no hay, las de mejor descuento.
  const trending = useMemo(() => {
    const manual = portada.tendencias
      .map((slug) => products.find((p) => p.slug === slug))
      .filter((p): p is Product => Boolean(p));
    if (manual.length > 0) return manual.slice(0, 9);
    const sorted = [...products].sort((a, b) => bestDiscount(b) - bestDiscount(a));
    const lead = products.find((p) => p.slug === "chatgpt-plus");
    return lead ? [lead, ...sorted.filter((p) => p.id !== lead.id)].slice(0, 9) : sorted.slice(0, 9);
  }, [products, portada.tendencias]);
  const featured = products.find((p) => p.slug === destacado.productoSlug) ?? products[0];
  // Hero: accesos rápidos y las dos tarjetas de fondo salen de las tendencias
  const others = trending.filter((p) => p.id !== featured?.id);
  const quickLinks = others.slice(0, 5);
  const backCards = others.slice(0, 2);
  const recientes = portada.recienLlegados;
  const hasRecientes = hasNewArrivals(products, recientes.columnas);

  return (
    <div className="flex flex-col">
      {/* Hero: un solo panel con el buscador y los productos más vendidos */}
      <section className="pt-6 md:pt-8">
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <div className="relative isolate grid grid-cols-1 overflow-hidden rounded-3xl bg-surface-ink text-white lg:min-h-[33rem] lg:grid-cols-[minmax(0,1fr)_30rem]">
            <div className="absolute inset-0 -z-10 bg-grid-soft opacity-60" />
            <div className="absolute -top-32 -right-28 -z-10 size-[36rem] rounded-full bg-brand/25 blur-3xl" />

            <div className="relative z-10 flex min-w-0 flex-col justify-center px-6 py-10 md:px-12 md:py-14 lg:pr-0">
              <h1 className="text-3xl leading-[1.08] font-extrabold tracking-tight md:text-5xl">
                {hero.titulo}
                {hero.tituloDestacado && (
                  <>
                    <br />
                    <span className="text-brand-bright">{hero.tituloDestacado}</span>
                  </>
                )}
              </h1>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-white/70 md:text-base">{hero.descripcion}</p>
              <SearchBox variant="hero" inputId={HERO_SEARCH_ID} className="mt-7 max-w-xl" />
              {quickLinks.length > 0 && (
                <div className="mt-4 flex max-w-xl flex-wrap items-center gap-2">
                  <span className="mr-0.5 inline-flex items-center gap-1.5 text-xs text-white/55">
                    <TrendingUp className="size-3.5" />
                    Lo más buscado
                  </span>
                  {quickLinks.map((p, i) => (
                    <Link
                      key={p.id}
                      href={`/product/${p.slug}`}
                      className={cn(i >= 3 && "hidden sm:inline-block", "rounded-full border border-white/12 bg-white/7 px-3 py-1.5 text-[13px] font-medium text-white/90 transition-colors hover:border-white/30 hover:bg-white/12")}
                    >
                      {p.nombre}
                    </Link>
                  ))}
                </div>
              )}
              <Link
                href={hero.ctaPrimarioUrl || "/products"}
                className="mt-6 inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-brand-bright hover:underline"
              >
                {hero.ctaPrimarioTexto}
                <ArrowRight className="size-4" />
              </Link>
            </div>

            {featured && (
              <div className="relative min-w-0 px-6 pb-8 lg:p-0">
                <span aria-hidden className="absolute top-36 left-0 z-20 hidden size-6 rotate-45 rounded-md bg-brand-yellow lg:block" />
                <span aria-hidden className="absolute right-9 bottom-24 z-20 hidden size-4 rotate-45 rounded bg-brand-neon lg:block" />
                {backCards[0] && <HeroCard product={backCards[0]} className="top-9 left-6 hidden w-[17rem] -rotate-[8deg] lg:absolute lg:block" />}
                {backCards[1] && <HeroCard product={backCards[1]} className="top-11 right-3 hidden w-[17rem] rotate-[7deg] lg:absolute lg:block" />}
                <HeroCard
                  product={featured}
                  label={destacado.etiqueta}
                  featured
                  priority
                  className="mx-auto w-full max-w-sm lg:absolute lg:top-48 lg:left-24 lg:w-80"
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Beneficios: una franja plana, sin cajas */}
      <section className={cn("mx-auto w-full max-w-7xl px-4 md:px-6", !secciones.beneficios && "hidden")}>
        <div className="grid grid-cols-1 divide-y border-y sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex items-center gap-3 px-1 py-4 lg:px-5 lg:first:pl-0">
              <Icon className="size-5 shrink-0 text-brand-strong dark:text-brand" />
              <div>
                <p className="text-sm font-semibold">{title}</p>
                <p className="text-[13px] text-muted-foreground">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Tu progreso (o la invitación a unirse) y las ofertas de hoy */}
      <div className="mx-auto w-full max-w-7xl px-4 pt-8 md:px-6">
        <ProgressStrip />
      </div>
      <HomeOffers />

      {isLoading ? (
        <div className="mx-auto grid w-full max-w-7xl gap-4 px-4 pt-16 sm:grid-cols-2 md:px-6 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-3xl bg-muted" />
          ))}
        </div>
      ) : (
        <>
          {/* Lo más buscado */}
          {secciones.masBuscado && (
          <section className="mx-auto w-full max-w-7xl px-4 pt-16 md:px-6 md:pt-20">
            <SectionHeader
              title="Lo más buscado"
              subtitle="Las categorías favoritas de nuestros clientes"
              href="/products"
              className="mb-6"
            />
            <CategorySpotlight categories={categories} products={products} slugs={portada.spotlight} />
          </section>
          )}

          {/* Tendencias */}
          {secciones.tendencias && trending.length > 0 && (
            <section className="mt-16 border-y bg-muted/50 py-14 md:mt-20">
              <div className="mx-auto max-w-7xl px-4 md:px-6">
                <SectionHeader
                  title="Tendencias de la semana"
                  subtitle="Lo que más se está comprando ahora mismo"
                  href="/products?ofertas=1"
                  linkLabel="Ver ofertas"
                />
                {/* Todas las tarjetas son cuadradas: la destacada ocupa 2×2 y las demás van a su lado */}
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                  <ProductTile product={trending[0]} size="lg" className="col-span-2 sm:row-span-2" />
                  {trending.slice(1, 9).map((p) => (
                    <ProductTile key={p.id} product={p} />
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Carruseles por categoría */}
          {secciones.carruseles && (
          <div className="mx-auto w-full max-w-7xl space-y-14 px-4 pt-16 md:px-6 md:pt-20">
            {portada.carruseles.map((slug) => {
              const items = products.filter((p) => p.category?.slug === slug).slice(0, 12);
              const category = categories.find((c) => c.slug === slug);
              if (items.length === 0) return null;
              return (
                <Rail
                  key={slug}
                  title={RAIL_COPY[slug]?.title ?? category?.nombre ?? slug}
                  subtitle={RAIL_COPY[slug]?.subtitle ?? category?.descripcion}
                  href={`/products?categoria=${slug}`}
                  itemClassName="w-[44%] sm:w-[30%] md:w-[23%] lg:w-[18.6%]"
                >
                  {items.map((p) => (
                    <ProductTile key={p.id} product={p} className="h-full" />
                  ))}
                </Rail>
              );
            })}
          </div>
          )}
        </>
      )}

      {/* Plataformas */}
      {secciones.plataformas && portada.plataformas.length > 0 && (
      <section className="mt-16 border-y bg-muted/50 py-10 md:mt-20">
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">Plataformas</h2>
        </div>
        <div className="mt-6 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
          <div className="animate-marquee flex w-max gap-14">
            {[...portada.plataformas, ...portada.plataformas].map((p, i) => (
              <span
                key={i}
                aria-hidden={i >= portada.plataformas.length}
                title={p.nombre}
                className="flex h-10 shrink-0 items-center md:h-12"
              >
                {p.logoUrl ? (
                  // Logo subido desde el admin: en gris y a color al pasar el mouse
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={assetUrl(p.logoUrl)}
                    alt={i >= portada.plataformas.length ? "" : p.nombre}
                    loading="lazy"
                    className="h-full w-auto max-w-40 object-contain opacity-40 grayscale transition hover:opacity-100 hover:grayscale-0"
                  />
                ) : (
                  <span className="text-2xl font-black tracking-tight whitespace-nowrap text-foreground/25 transition-colors hover:text-brand-strong md:text-3xl">
                    {p.nombre}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </section>
      )}

      {!isLoading && (
        <>
          {/* Explorar categorías */}
          {secciones.categorias && (
          <section className="mx-auto w-full max-w-7xl px-4 pt-16 md:px-6 md:pt-20">
            <SectionHeader
              title="Explora por categoría"
              subtitle="Todo lo digital que necesitas, ordenado para que lo encuentres rápido"
              className="mb-6"
            />
            <ExploreCategories categories={categories} products={products} />
          </section>
          )}

          {/* Opiniones */}
          {secciones.opiniones && reviews.length > 0 && (
            <section className="mx-auto w-full max-w-7xl px-4 pt-16 md:px-6 md:pt-20">
              <SectionHeader
                title="Opiniones de clientes"
                subtitle="Lo que opinan quienes ya compraron en ZERG"
                className="mb-6"
              />
              <Testimonials reviews={reviews} />
            </section>
          )}

          {/* Recién llegados */}
          {secciones.recienLlegados && hasRecientes && (
          <section className="mx-auto w-full max-w-7xl px-4 pt-16 md:px-6 md:pt-20">
            <SectionHeader
              title={recientes.titulo || "Recién llegados"}
              subtitle={recientes.subtitulo}
              href="/products"
              className="mb-6"
            />
            <NewArrivals products={products} columnas={recientes.columnas} cantidad={recientes.cantidad} />
          </section>
          )}
        </>
      )}

      <WatchThisWeek />

      {/* Últimas novedades */}
      <section aria-label="Últimas novedades" className="mx-auto w-full max-w-7xl px-4 pt-16 md:px-6 md:pt-20">
        <SectionHeader title="Últimas novedades" subtitle="Estrenos, guías y lo nuevo de la tienda." href="/novedades" linkLabel="Ver todas" className="mb-6" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ARTICLES.slice(0, 3).map((article) => (
            <li key={article.slug}>
              <ArticleCard article={article} />
            </li>
          ))}
        </ul>
      </section>

      {/* Crece con ZERG */}
      {secciones.creceConZerg && (
      <section className="mx-auto w-full max-w-7xl px-4 pt-16 md:px-6 md:pt-20">
        <ZergShield />
        <SectionHeader title="Crece con ZERG" subtitle="Dos formas de ganar. Cero barreras para empezar." className="mt-14 mb-6" />
        <GrowWithZerg />
      </section>
      )}

      {secciones.boletin ? <Newsletter /> : <div className="pb-16 md:pb-20" />}
    </div>
  );
}
