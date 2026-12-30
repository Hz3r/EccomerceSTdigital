"use client";

import { Check, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { ProductCover } from "@/components/product/product-cover";
import { useCart } from "@/hooks/useCart";
import { formatPrice } from "@/lib/catalog";
import { packFullPrice, percentOff, type Pack } from "@/lib/demo/offers-data";

/** Pack: varios servicios juntos a menor precio que por separado. */
export function PackCard({ pack }: { pack: Pack }) {
  const { addItem } = useCart();
  const full = packFullPrice(pack);

  const add = () => {
    // El descuento del pack se reparte entre sus productos, proporcional a su precio
    const factor = pack.precio / full;
    for (const item of pack.items) {
      addItem({ ...item.plan, precio: Math.round(item.plan.precio * factor * 100) / 100, precioOriginal: item.plan.precio }, item.product);
    }
    toast.success(`${pack.nombre} en tu carrito`, `${pack.items.length} servicios por ${formatPrice(pack.precio)}. Ahorras ${formatPrice(full - pack.precio)}.`);
  };

  return (
    <article className="card-lift relative flex h-full flex-col rounded-3xl border bg-card p-5">
      {pack.etiqueta && <span className="absolute top-4 right-4 rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold text-brand-ink">{pack.etiqueta}</span>}
      <div className="flex -space-x-4">
        {pack.items.map((item) => (
          <ProductCover key={item.product.id} product={item.product} variant="tarjeta" size="sm" className="size-16 rounded-2xl ring-4 ring-card" />
        ))}
      </div>
      <h3 className="mt-4 flex items-center gap-1.5 text-lg font-extrabold tracking-tight">
        <Layers className="size-4 text-brand-strong" />
        {pack.nombre}
      </h3>
      <p className="text-sm text-muted-foreground">{pack.descripcion}</p>
      <ul className="mt-3 flex-1 space-y-1 text-sm">
        {pack.items.map((item) => (
          <li key={item.product.id} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <Check className="size-3.5 shrink-0 text-brand-strong" />
              <span className="truncate">
                {item.product.nombre} <span className="text-muted-foreground">· {item.plan.duracion}</span>
              </span>
            </span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatPrice(item.plan.precio)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t pt-4">
        <p>
          <span className="block text-xs text-muted-foreground">
            Por separado <span className="line-through">{formatPrice(full)}</span>
          </span>
          <span className="text-2xl font-black tracking-tight whitespace-nowrap">{formatPrice(pack.precio)}</span>
          <span className="ml-2 rounded-full bg-brand-yellow px-2 py-0.5 text-xs font-bold text-brand-ink">−{percentOff(pack.precio, full)}%</span>
        </p>
        <Button className="h-10 rounded-xl font-semibold" onClick={add}>
          Agregar pack
        </Button>
      </div>
    </article>
  );
}
