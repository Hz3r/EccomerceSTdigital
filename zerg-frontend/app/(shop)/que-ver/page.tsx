"use client";

import Link from "next/link";
import { ArrowRight, Clapperboard, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WatchThisWeek } from "@/components/home/watch-this-week";
import { RELEASES, WATCH } from "@/lib/demo/content-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";

// "Qué ver": los estrenos de la semana en una página propia, con el plan para ver cada uno.
export default function WhatToWatchPage() {
  const { liveVersion } = useDemoRewards();
  const loaded = liveVersion.split(":")[3] !== "0";
  return (
    <div className="py-8 md:py-12">
      <header className="mx-auto mb-6 flex w-full max-w-7xl flex-wrap items-end justify-between gap-4 px-4 md:mb-8 md:px-6">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-strong">
            <Clapperboard className="size-4" />
            Qué ver
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight md:text-4xl">Qué ver esta semana</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {WATCH.source === "tvmaze" ? "Series con capítulos nuevos esta semana y con qué plan verlas." : WATCH.source === "tmdb" ? "Lo más visto de la semana y con qué plan verlo." : "Los estrenos de la semana y con qué plan verlos."}
          </p>
        </div>
        {WATCH.active && (
          <Button variant="outline" className="h-10 rounded-lg font-semibold" render={<Link href="/donde-ver" />} nativeButton={false}>
            <Search className="size-4" />
            Buscar un título
          </Button>
        )}
      </header>
      <WatchThisWeek page />
      {RELEASES.length === 0 && loaded && (
        <div className="mx-auto w-full max-w-7xl px-4 md:px-6">
          <div className="rounded-2xl border border-dashed px-6 py-12 text-center">
            <p className="font-semibold">Esta semana aún no hay estrenos cargados.</p>
            <p className="mt-1 text-sm text-muted-foreground">Mientras tanto, mira los planes de streaming disponibles.</p>
            <Button className="mt-4 h-10 rounded-lg font-semibold" render={<Link href="/products" />} nativeButton={false}>
              Ver el catálogo
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
