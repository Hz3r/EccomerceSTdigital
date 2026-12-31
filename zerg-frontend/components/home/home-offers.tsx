"use client";

import { useState } from "react";
import Link from "next/link";
import { Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductCover } from "@/components/product/product-cover";
import { SectionHeader } from "@/components/home/section-header";
import { Countdown } from "@/components/offers/countdown";
import { FlashCard } from "@/components/offers/flash-card";
import { PackCard } from "@/components/offers/pack-card";
import { formatPrice } from "@/lib/catalog";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { DEAL_OF_DAY, FLASH_SALES, PACKS, dealEnd, saleEnd, percentOff } from "@/lib/demo/offers-data";

/** Ofertas en el inicio: la del día junto a tres relámpago, y debajo los packs. */
export function HomeOffers() {
  const [opened] = useState(() => Date.now());
  useDemoRewards();
  const deal = DEAL_OF_DAY;
  const sales = FLASH_SALES.slice(0, deal ? 3 : 4);

  return (
    <>
      <section hidden={!deal && sales.length === 0} aria-label="Ofertas de hoy" className="mx-auto w-full max-w-7xl px-4 pt-16 md:px-6 md:pt-20">
        <SectionHeader title="Ofertas de hoy" subtitle="Se van cuando el contador llega a cero." href="/ofertas" linkLabel="Todas las ofertas" className="mb-6" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {deal && (
          <article className="card-lift relative flex flex-col overflow-hidden rounded-3xl border bg-card">
            <ProductCover product={deal.product} variant="tarjeta" size="md" className="aspect-[16/10] w-full rounded-none" />
            <div className="flex flex-1 flex-col p-4">
              <p className="inline-flex w-fit items-center gap-1 rounded-full bg-brand-yellow px-2.5 py-0.5 text-xs font-black text-brand-ink uppercase">
                <Sun className="size-3.5" />
                Oferta del día
              </p>
              <h3 className="mt-2 font-bold">
                {deal.product.nombre} · {deal.plan.duracion}
              </h3>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-black tracking-tight">{formatPrice(deal.precio)}</span>
                <span className="text-sm text-muted-foreground line-through">{formatPrice(deal.plan.precio)}</span>
                <span className="text-xs font-bold text-amber-600 dark:text-brand-yellow">−{percentOff(deal.precio, deal.plan.precio)}%</span>
              </p>
              <p className="mt-2 flex-1 text-xs text-muted-foreground">
                Termina en <Countdown to={dealEnd()} className="text-foreground" />
              </p>
              <Button className="mt-3 h-10 w-full rounded-xl font-semibold bg-muted text-foreground hover:bg-foreground hover:text-background" render={<Link href="/ofertas" />} nativeButton={false}>
                Ver la oferta
              </Button>
            </div>
          </article>
          )}
          {sales.map((sale) => (
            <FlashCard key={sale.id} sale={sale} endsAt={saleEnd(sale, opened)} />
          ))}
        </div>
      </section>

      <section hidden={PACKS.length === 0} aria-label="Packs" className="mx-auto w-full max-w-7xl px-4 pt-16 md:px-6 md:pt-20">
        <SectionHeader title="Packs para ahorrar" subtitle="Varios servicios juntos, un solo pago." href="/ofertas#packs-title" linkLabel="Ver packs" className="mb-6" />
        <ul className="grid gap-4 md:grid-cols-3">
          {PACKS.map((pack) => (
            <li key={pack.id}>
              <PackCard pack={pack} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
