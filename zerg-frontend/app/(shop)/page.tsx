"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgePercent,
  Headphones,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductCover } from "@/components/product/product-cover";
import { ProductTile } from "@/components/product/product-tile";
import { CategorySpotlight } from "@/components/home/category-spotlight";
import { ExploreCategories } from "@/components/home/explore-categories";
import { GrowWithZerg } from "@/components/home/grow-with-zerg";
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
  const featuredPlan = featured && cheapestPlan(featured);
  // Accesos directos del hero: las tendencias, que ya salen de lo elegido en el admin
  const quickLinks = trending.filter((p) => p.id !== featured?.id).slice(0, 5);
  const recientes = portada.recienLlegados;
  const hasRecientes = hasNewArrivals(products, recientes.columnas);

  return (
    <div className="flex flex-col">
      {/* Hero: el texto a la izquierda y un solo objeto destacado, la tarjeta de compra */}
      <section className="pt-8 pb-8 md:pt-12 md:pb-10">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 md:px-6 lg:grid-cols-[1fr_26rem] lg:gap-14">
          <div>
            <h1 className="max-w-2xl text-4xl leading-[1.05] font-extrabold tracking-tight text-balance md:text-[3.25rem]">
              {hero.titulo}
              {hero.tituloDestacado && (
                <>
                  {" "}
                  <span className="text-brand-strong dark:text-brand">{hero.tituloDestacado}</span>
                </>
              )}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg">{hero.descripcion}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button
                className="h-12 rounded-xl bg-brand px-6 text-[15px] font-semibold text-brand-ink hover:bg-brand-bright"
                render={<Link href={hero.ctaPrimarioUrl || "/products"} />}
                nativeButton={false}
              >
                {hero.ctaPrimarioTexto}
                <ArrowRight className="size-4" />
              </Button>
              {hero.ctaSecundarioTexto && (
                <Button
                  variant="outline"
                  className="h-12 rounded-xl px-6 text-[15px] font-semibold"
                  render={<Link href={hero.ctaSecundarioUrl || "/products"} />}
                  nativeButton={false}
                >
                  {hero.ctaSecundarioTexto}
                </Button>
              )}
            </div>
            {quickLinks.length > 0 && (
              <div className="mt-8 flex flex-wrap items-center gap-2">
                <span className="mr-1 text-[13px] text-muted-foreground">Lo más buscado</span>
                {quickLinks.map((p) => (
                  <Link
                    key={p.id}
                    href={`/product/${p.slug}`}
                    className="rounded-full border bg-card px-3 py-1.5 text-[13px] font-medium transition-colors hover:border-foreground/30"
                  >
                    {p.nombre}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {featured && (
            <article className="rounded-3xl border bg-card p-3 shadow-[0_24px_48px_-28px_rgb(7_21_18/0.35)]">
              <Link href={`/product/${featured.slug}`} className="group relative block overflow-hidden rounded-2xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <ProductCover
                  product={featured}
                  size="md"
                  priority
                  showCategory={false}
                  sizes="(max-width: 1024px) 100vw, 420px"
                  className="aspect-[16/8] w-full"
                />
                <span className="absolute top-3 left-3 rounded-lg bg-black/65 px-2.5 py-1 text-xs font-semibold text-white">{destacado.etiqueta}</span>
              </Link>
              <div className="px-3 pt-4 pb-2">
                <p className="text-[13px] text-muted-foreground">{featured.category?.nombre ?? "Digital"}</p>
                <h2 className="text-2xl font-bold tracking-tight">{featured.nombre}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{destacado.descripcion}</p>
                <div className="mt-4 flex items-end justify-between gap-3 border-t pt-4">
                  <div>
                    {featuredPlan?.precioOriginal && featuredPlan.precioOriginal > featuredPlan.precio ? (
                      <p className="mb-1 flex items-center gap-2 text-[13px] text-muted-foreground">
                        <s className="tabular-nums">{formatPrice(featuredPlan.precioOriginal)}</s>
                        <span className="rounded-md bg-brand-yellow px-1.5 py-0.5 text-[11px] font-bold text-brand-ink">
                          −{Math.round((1 - featuredPlan.precio / featuredPlan.precioOriginal) * 100)}%
                        </span>
                      </p>
                    ) : (
                      <p className="mb-1 text-[13px] text-muted-foreground">Desde</p>
                    )}
                    <p className="text-3xl leading-none font-extrabold tracking-tight tabular-nums">
                      {featuredPlan ? formatPrice(featuredPlan.precio) : "—"}
                    </p>
                  </div>
                  <Button
                    className="h-12 rounded-xl bg-brand px-5 text-[15px] font-semibold text-brand-ink hover:bg-brand-bright"
                    render={<Link href={`/product/${featured.slug}`} />}
                    nativeButton={false}
                  >
                    Comprar ahora
                  </Button>
                </div>
              </div>
            </article>
          )}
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
        <SectionHeader title="Crece con ZERG" subtitle="Dos formas de ganar. Cero barreras para empezar." className="mb-6" />
        <GrowWithZerg />
      </section>
      )}

      {secciones.boletin ? <Newsletter /> : <div className="pb-16 md:pb-20" />}
    </div>
  );
}
