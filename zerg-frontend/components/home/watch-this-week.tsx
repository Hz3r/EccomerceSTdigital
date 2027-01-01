"use client";

import Link from "next/link";
import { CalendarDays, Play } from "lucide-react";
import { SectionHeader } from "@/components/home/section-header";
import { cheapestPlan, formatPrice } from "@/lib/catalog";
import { RELEASES, WATCH } from "@/lib/demo/content-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { cn } from "@/lib/utils";

/** "Qué ver esta semana": estrenos por plataforma, cada uno con el plan para verlo. */
export function WatchThisWeek({ page = false }: { page?: boolean }) {
  useDemoRewards();
  if (RELEASES.length === 0) return null;
  return (
    <section aria-label="Qué ver esta semana" className={cn("mx-auto w-full max-w-7xl px-4 md:px-6", !page && "pt-16 md:pt-20")}>
      {!page && <SectionHeader
        title="Qué ver esta semana"
        subtitle={WATCH.source === "tmdb" ? "Lo más visto de la semana y con qué plan verlo." : WATCH.source === "tvmaze" ? "Series con capítulos nuevos esta semana y con qué plan verlas." : "Los estrenos de la semana y dónde verlos."}
        href="/que-ver"
        linkLabel="Ver todo"
        className="mb-6"
      />}
      <ul className={page ? "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6" : "-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:grid-cols-6"}>
        {RELEASES.map((release) => {
          const plan = cheapestPlan(release.product);
          return (
            <li key={release.id} className={page ? "min-w-0" : "w-44 shrink-0 snap-start md:w-auto"}>
              <Link
                href={`/product/${release.product.slug}`}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card card-lift focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="relative flex aspect-[3/4] flex-col justify-between p-3 text-white" style={{ backgroundImage: `linear-gradient(160deg, ${release.from}, ${release.to})` }}>
                  {release.poster ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element -- póster de TMDB, ya viene al tamaño justo */}
                      <img src={release.poster} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />
                      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/30" />
                    </>
                  ) : (
                    <span aria-hidden className="absolute inset-0 bg-checker opacity-20" />
                  )}
                  <span className="relative inline-flex w-fit items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-semibold">
                    <CalendarDays className="size-3" />
                    {release.dia}
                  </span>
                  <span className="relative">
                    <span className="text-[10px] font-bold tracking-widest uppercase opacity-80">
                      {[release.tipo, release.genero].filter(Boolean).join(" · ")}
                    </span>
                    <span className="mt-0.5 block text-lg leading-tight font-black tracking-tight text-balance drop-shadow">{release.titulo}</span>
                  </span>
                  <span aria-hidden className="absolute top-1/2 left-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-brand-ink opacity-0 transition-opacity group-hover:opacity-100">
                    <Play className="size-5 fill-current" />
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-3">
                  <p className="text-xs text-muted-foreground">{release.nota}</p>
                  <p className="mt-2 text-sm font-semibold">
                    En {release.product.nombre}
                    {plan && <span className="block text-xs font-normal text-muted-foreground">desde {formatPrice(plan.precio)}</span>}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {WATCH.source === "tmdb" && <p className="mt-3 text-[11px] text-muted-foreground">Datos de TMDB. Disponibilidad según JustWatch; puede variar.</p>}
      {WATCH.source === "tvmaze" && (
        <p className="mt-3 text-[11px] text-muted-foreground">
          Datos de{" "}
          <a href="https://www.tvmaze.com" target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-foreground">
            TVmaze
          </a>{" "}
          (CC BY-SA). La disponibilidad puede variar según el país.
        </p>
      )}
    </section>
  );
}
