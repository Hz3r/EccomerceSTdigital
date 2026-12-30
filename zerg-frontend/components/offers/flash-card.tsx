"use client";

import Link from "next/link";
import { ShoppingCart, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { ProductCover } from "@/components/product/product-cover";
import { Countdown } from "@/components/offers/countdown";
import { useCart } from "@/hooks/useCart";
import { formatPrice } from "@/lib/catalog";
import { percentOff, type FlashSale } from "@/lib/demo/offers-data";
import { cn } from "@/lib/utils";

/** Oferta relámpago: precio rebajado, tiempo que queda y unidades vendidas. */
export function FlashCard({ sale, endsAt }: { sale: FlashSale; endsAt: Date }) {
  const { addItem } = useCart();
  const left = sale.unidades - sale.vendidas;
  const sold = Math.round((sale.vendidas / sale.unidades) * 100);
  const almostGone = left <= 5;

  const add = () => {
    // Entra al carrito con el precio de la oferta (el normal queda como "antes")
    addItem({ ...sale.plan, precio: sale.precio, precioOriginal: sale.plan.precio }, sale.product);
    toast.success("Agregado al carrito", `${sale.product.nombre} · ${sale.plan.duracion} a ${formatPrice(sale.precio)}`);
  };

  return (
    <article className="card-lift flex h-full flex-col overflow-hidden rounded-3xl border bg-card">
      <div className="relative">
        <Link href={`/product/${sale.product.slug}`} aria-label={`Ver ${sale.product.nombre}`}>
          <ProductCover product={sale.product} variant="tarjeta" size="md" className="aspect-[16/10] w-full rounded-none" />
        </Link>
        <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-brand-yellow px-2.5 py-1 text-xs font-black text-brand-ink">
          <Zap className="size-3.5" />−{percentOff(sale.precio, sale.plan.precio)}%
        </span>
        <span className="absolute right-3 bottom-3 rounded-full bg-black/70 px-2.5 py-1 text-xs text-white">
          <Countdown to={endsAt} />
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-bold">{sale.product.nombre}</h3>
        <p className="text-sm text-muted-foreground">{sale.plan.duracion}</p>
        <p className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-black tracking-tight">{formatPrice(sale.precio)}</span>
          <span className="text-sm text-muted-foreground line-through">{formatPrice(sale.plan.precio)}</span>
        </p>

        <div className="mt-3">
          <div
            role="progressbar"
            aria-label={`Vendido el ${sold}% de ${sale.product.nombre}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={sold}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div className={cn("h-full rounded-full", almostGone ? "bg-destructive" : "bg-brand-yellow")} style={{ width: `${sold}%` }} />
          </div>
          <p className={cn("mt-1 text-xs", almostGone ? "font-semibold text-destructive" : "text-muted-foreground")}>
            {almostGone ? `¡Últimas ${left} unidades!` : `Quedan ${left} de ${sale.unidades}`}
          </p>
        </div>

        <Button className="mt-4 h-10 w-full rounded-xl font-semibold bg-muted text-foreground hover:bg-foreground hover:text-background" onClick={add}>
          <ShoppingCart className="size-4" />
          Lo quiero
        </Button>
      </div>
    </article>
  );
}
