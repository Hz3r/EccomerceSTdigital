"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, Crown, Layers, ShoppingCart, Sun, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { ProductCover } from "@/components/product/product-cover";
import { Countdown } from "@/components/offers/countdown";
import { FlashCard } from "@/components/offers/flash-card";
import { PackCard } from "@/components/offers/pack-card";
import { useCart } from "@/hooks/useCart";
import { formatPrice } from "@/lib/catalog";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { USE_MOCKS } from "@/lib/api";
import { CODE_OF_DAY, DEAL_OF_DAY, FLASH_SALES, MEMBER_DISCOUNT, PACKS, couponRule, dealEnd, saleEnd, percentOff } from "@/lib/demo/offers-data";
import { RANKS } from "@/lib/demo/rewards-data";

// Ofertas: la oferta del día, las relámpago con su contador, packs, el código del día y el precio de miembro.
export default function OffersPage() {
  const { addItem } = useCart();
  // Los contadores parten del momento en que se abre la página
  const [opened] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  // Se repinta cuando llegan las ofertas reales
  useDemoRewards();
  const deal = DEAL_OF_DAY;
  const code = CODE_OF_DAY;
  const dealLeft = deal ? deal.unidades - deal.vendidas : 0;
  const nothing = !deal && FLASH_SALES.length === 0 && PACKS.length === 0 && !code;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code?.codigo ?? "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // El código está a la vista para copiarlo a mano
    }
  };

  const addDeal = () => {
    if (!deal) return;
    addItem({ ...deal.plan, precio: deal.precio, precioOriginal: deal.plan.precio }, deal.product);
    toast.success("Agregado al carrito", `${deal.product.nombre} · ${deal.plan.duracion} a ${formatPrice(deal.precio)}`);
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Ofertas</h1>
      <p className="mt-1 text-sm text-muted-foreground">Precios por tiempo limitado. Cuando el contador llega a cero, la oferta se va.</p>

      {nothing && (
        <div className="mt-8 rounded-3xl border border-dashed p-10 text-center">
          <Zap className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-semibold">Hoy no hay ofertas activas</p>
          <p className="mt-1 text-sm text-muted-foreground">Vuelve pronto: las ofertas relámpago aparecen sin aviso.</p>
          <Button className="mt-5 h-11 rounded-xl" render={<Link href="/products" />} nativeButton={false}>
            Ver el catálogo
          </Button>
        </div>
      )}

      {/* Oferta del día */}
      {deal && (
      <section aria-labelledby="dia-title" className="mt-6 grid overflow-hidden rounded-3xl bg-surface-ink text-white md:grid-cols-[1.1fr_1fr]">
        <div className="p-6 md:p-10">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-yellow px-3 py-1 text-xs font-black tracking-wide text-brand-ink uppercase">
            <Sun className="size-3.5" />
            <span id="dia-title">{deal.titulo}</span>
          </p>
          <h2 className="mt-4 text-3xl font-black tracking-tight md:text-4xl">
            {deal.product.nombre} · {deal.plan.duracion}
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/70">{deal.motivo}</p>
          <p className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-5xl font-black tracking-tight text-brand">{formatPrice(deal.precio)}</span>
            <span className="text-lg text-white/50 line-through">{formatPrice(deal.plan.precio)}</span>
            <span className="rounded-full bg-brand-yellow px-2.5 py-0.5 text-sm font-black text-brand-ink">−{percentOff(deal.precio, deal.plan.precio)}%</span>
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <div>
              <p className="mb-1 text-[11px] font-semibold tracking-widest text-white/60 uppercase">Termina en</p>
              <Countdown to={dealEnd()} boxes />
            </div>
            <p className="text-sm text-white/70">
              Quedan <b className="text-white">{dealLeft}</b> de {deal.unidades}
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button className="h-12 rounded-xl px-6 text-base font-semibold" onClick={addDeal}>
              <ShoppingCart className="size-4" />
              Agregar al carrito
            </Button>
            <Button
              variant="outline"
              className="h-12 rounded-xl border-white/25 bg-transparent px-5 text-white hover:bg-white/10 hover:text-white"
              render={<Link href={`/product/${deal.product.slug}`} />}
              nativeButton={false}
            >
              Ver detalles
            </Button>
          </div>
        </div>
        <div className="relative min-h-52">
          <ProductCover product={deal.product} size="lg" className="absolute inset-0 size-full rounded-none" />
        </div>
      </section>
      )}

      {/* Relámpago */}
      <section aria-labelledby="flash-title" className="mt-12" hidden={FLASH_SALES.length === 0}>
        <h2 id="flash-title" className="flex items-center gap-2 text-2xl font-extrabold tracking-tight">
          <Zap className="size-6 text-brand-yellow" />
          Ofertas relámpago
        </h2>
        <p className="text-sm text-muted-foreground">Pocas unidades y pocas horas. Cada una tiene su propio contador.</p>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FLASH_SALES.map((sale) => (
            <li key={sale.id}>
              <FlashCard sale={sale} endsAt={saleEnd(sale, opened)} />
            </li>
          ))}
        </ul>
      </section>

      {/* Packs */}
      <section aria-labelledby="packs-title" className="mt-12" hidden={PACKS.length === 0}>
        <h2 id="packs-title" className="flex items-center gap-2 text-2xl font-extrabold tracking-tight">
          <Layers className="size-6 text-brand-strong" />
          Packs
        </h2>
        <p className="text-sm text-muted-foreground">Lleva varios servicios juntos y paga menos que por separado.</p>
        <ul className="mt-5 grid gap-4 md:grid-cols-3">
          {PACKS.map((pack) => (
            <li key={pack.id}>
              <PackCard pack={pack} />
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-12 grid gap-4 md:grid-cols-2">
        {/* Código del día */}
        {code && (
        <section aria-labelledby="codigo-title" className="rounded-3xl border-2 border-dashed border-brand-yellow/70 bg-brand-yellow/10 p-6">
          <h2 id="codigo-title" className="text-lg font-extrabold tracking-tight">
            Código del día
          </h2>
          <p className="text-sm text-muted-foreground">
            {code.titulo} en tu carrito. {couponRule(code)}.{USE_MOCKS ? " Vence a medianoche." : ""}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="rounded-xl bg-background px-4 py-2 font-mono text-2xl font-black tracking-widest">{code.codigo}</span>
            <Button variant="outline" className="h-11 rounded-xl" onClick={copyCode}>
              {copied ? <Check className="size-4 text-brand-strong" /> : <Copy className="size-4" />}
              {copied ? "Copiado" : "Copiar"}
            </Button>
            <Button className="h-11 rounded-xl" render={<Link href={`/cart?cupon=${code.codigo}`} />} nativeButton={false}>
              Usar en mi carrito
            </Button>
          </div>
        </section>

        )}

        {/* Precio de miembro: aún no existe con datos reales */}
        <section hidden={!USE_MOCKS} aria-labelledby="miembro-title" className="rounded-3xl border bg-card p-6">
          <h2 id="miembro-title" className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
            <Crown className="size-5 text-brand-yellow" />
            Precio de miembro
          </h2>
          <p className="text-sm text-muted-foreground">Mientras más alto tu rango de la temporada, menos pagas en todos los planes.</p>
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {RANKS.filter((rank) => MEMBER_DISCOUNT[rank.id]).map((rank) => (
              <li key={rank.id} className="rounded-xl border p-3 text-center">
                <span className="text-xs font-bold tracking-wide uppercase" style={{ color: rank.color }}>
                  {rank.nombre}
                </span>
                <span className="block text-2xl font-black tracking-tight">−{MEMBER_DISCOUNT[rank.id]}%</span>
              </li>
            ))}
          </ul>
          <Link href="/recompensas" className="mt-4 inline-block text-sm font-semibold text-brand-strong hover:underline">
            Ver mi rango
          </Link>
        </section>
      </div>
    </div>
  );
}
