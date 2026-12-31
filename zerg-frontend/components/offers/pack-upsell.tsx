"use client";

import { Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useCart } from "@/hooks/useCart";
import { formatPrice } from "@/lib/catalog";
import { PACKS, packFullPrice } from "@/lib/demo/offers-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";

/** En la ficha: si el producto está en un pack, la sugerencia de llevarlo junto a otros por menos. */
export function PackUpsell({ productSlug }: { productSlug: string }) {
  const { addItem } = useCart();
  useDemoRewards();
  const pack = PACKS.find((p) => p.items.some((i) => i.product.slug === productSlug));
  if (!pack) return null;
  const full = packFullPrice(pack);
  const others = pack.items.filter((i) => i.product.slug !== productSlug).map((i) => i.product.nombre);

  const add = () => {
    const factor = pack.precio / full;
    for (const item of pack.items) {
      addItem({ ...item.plan, precio: Math.round(item.plan.precio * factor * 100) / 100, precioOriginal: item.plan.precio }, item.product);
    }
    toast.success(`${pack.nombre} en tu carrito`, `${pack.items.length} servicios por ${formatPrice(pack.precio)}.`);
  };

  return (
    <div className="mt-5 rounded-xl border border-dashed border-brand/50 bg-brand/5 p-3.5">
      <p className="flex items-center gap-1.5 text-sm font-bold">
        <Layers className="size-4 text-brand-strong" />
        Llévalo en el {pack.nombre}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Junto a {others.join(" y ")} por {formatPrice(pack.precio)} al mes. Ahorras {formatPrice(full - pack.precio)}.
      </p>
      <Button type="button" variant="outline" size="sm" className="mt-2.5 h-8 rounded-lg" onClick={add}>
        Agregar el pack
      </Button>
    </div>
  );
}
