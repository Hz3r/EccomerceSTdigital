"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, Check, Heart, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ProductCover } from "./product-cover";
import { useCart } from "@/hooks/useCart";
import { useFavorites } from "@/hooks/useFavorites";
import { activePlans, bestDiscount, cheapestPlan, discountPercent, formatPrice, isSoldOut, planLabel, soldOutLabel, stockLabel } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import type { Product } from "@/types";
import { USE_MOCKS } from "@/lib/api";
import { formatCoins } from "@/components/rewards/coin";
import { RANKS, rankProgress } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";

/** Meses de un plan según su duración ("3 meses" → 3; "1 año" → 12). */
const months = (plan: { duracion?: string }) => {
  const n = parseInt(plan.duracion ?? "", 10) || 1;
  return /a[nñ]o/i.test(plan.duracion ?? "") ? n * 12 : n;
};

interface ProductCardProps {
  product: Product;
  layout?: "grid" | "list";
  /** Tarjeta visible sin hacer scroll: su imagen se pide de inmediato */
  eager?: boolean;
}

export function ProductCard({ product, layout = "grid", eager }: ProductCardProps) {
  const { addItem, items } = useCart();
  const plans = activePlans(product);
  const [planId, setPlanId] = useState(() => cheapestPlan(product)?.id ?? "");
  const { isFavorite, toggle: toggleFavorite } = useFavorites();
  const favorite = isFavorite(product.id);
  const plan = plans.find((p) => p.id === planId) ?? plans[0];
  const discount = plan ? discountPercent(plan) : bestDiscount(product);
  const inCart = plan ? items.some((i) => i.planId === plan.id) : false;
  const href = `/product/${product.slug}`;
  const isList = layout === "list";
  const soldOut = isSoldOut(product);
  const stock = stockLabel(product);
  const { profile } = useDemoRewards();
  // Zcoins que da este plan con el rango del cliente (o el primero, sin sesión)
  const rate = (rankProgress(profile.gastoMes).actual ?? RANKS[0])?.porSol ?? (USE_MOCKS ? 3 : 0);
  const coins = plan ? Math.floor(plan.precio * rate) : 0;
  // Ahorro por mes de cada plan frente al de menor duración
  const shortest = plans.reduce<(typeof plans)[number] | undefined>((min, p) => (!min || months(p) < months(min) ? p : min), undefined);
  const perMonth = shortest ? shortest.precio / months(shortest) : 0;
  const savings = Object.fromEntries(plans.map((p) => [p.id, perMonth > 0 && months(p) > months(shortest!) ? Math.round((1 - p.precio / months(p) / perMonth) * 100) : 0]));
  // Si dos planes duran lo mismo, lo que los distingue es el perfil ("Basic", "Pro"), no la duración
  const chipLabel = (p: (typeof plans)[number]) => (plans.filter((o) => o.duracion === p.duracion).length > 1 ? p.perfiles || p.nombre : p.duracion || p.nombre);
  // Botones solo si caben enteros; con nombres largos o muchos planes, el desplegable
  const asChips = plans.length >= 1 && plans.length <= 4 && plans.every((p) => chipLabel(p).length <= (plans.length >= 3 ? 9 : 13));

  return (
    <article
      className={cn(
        "group relative flex rounded-2xl border bg-card p-3 card-lift",
        isList ? "flex-col gap-4 sm:flex-row" : "flex-col"
      )}
    >
      <div className={cn("relative shrink-0", isList && "sm:w-56")}>
        <button
          type="button"
          aria-label={favorite ? "Quitar de favoritos" : "Agregar a favoritos"}
          aria-pressed={favorite}
          onClick={() => toggleFavorite(product.id, product.nombre)}
          className="absolute top-2 left-2 z-10 flex size-8 items-center justify-center rounded-full bg-surface-ink/60 text-white backdrop-blur-sm transition-colors hover:bg-surface-ink/80 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
        >
          <Heart className={cn("size-4", favorite && "fill-destructive text-destructive")} />
        </button>
      <Link href={href} className="relative block overflow-hidden rounded-xl">
        <ProductCover
          product={product}
          eager={eager}
          sizes={isList ? "(max-width: 640px) 90vw, 224px" : "(max-width: 640px) 90vw, (max-width: 1280px) 45vw, 320px"}
          className={cn(
            "aspect-video rounded-xl transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transform-none",
            soldOut && "opacity-60 grayscale"
          )}
        />
        {soldOut && (
          // Aviso de agotado sobre la portada: el producto se sigue viendo, pero se nota que no hay
          <span className="absolute top-2.5 right-2.5 left-12 flex justify-end">
            <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full bg-surface-ink/90 px-2.5 py-0.5 text-xs font-bold text-white shadow-lg ring-1 ring-white/10 backdrop-blur-sm">
              <Ban className="size-3.5 shrink-0 text-destructive" />
              <span className="truncate">{soldOutLabel(product)}</span>
            </span>
          </span>
        )}
        {discount > 0 && !soldOut && (
          <span className="absolute top-2.5 right-2.5 rounded-full bg-brand-yellow px-2.5 py-0.5 text-xs font-bold text-brand-ink shadow-sm">
            -{discount}%
          </span>
        )}
      </Link>
      </div>

      <div className={cn("flex flex-1 flex-col", isList ? "sm:py-1" : "px-1 pt-3")}>
        <Link href={href}>
          <h3 title={product.nombre} className="truncate leading-snug font-semibold text-foreground transition-colors group-hover:text-brand-strong">
            {product.nombre}
          </h3>
        </Link>
        {/* Dos líneas siempre reservadas: con o sin descripción, las tarjetas miden lo mismo */}
        <p className={cn("mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground", !isList && "min-h-[3.25em]")}>{product.descripcion}</p>

        <div className="mt-auto pt-3">
          {/* Duraciones a la vista: se ve cuál ahorra sin abrir un desplegable. La fila se reserva aunque haya un solo plan */}
          <div className="flex min-h-[34px] items-center">
            {asChips ? (
              <div role="group" aria-label="Plan" className="flex w-full gap-1.5">
                {plans.map((p) => {
                  const saving = savings[p.id] ?? 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={p.id === plan?.id}
                      title={p.nombre}
                      onClick={() => setPlanId(p.id)}
                      className={cn(
                        "relative min-w-0 flex-1 rounded-lg border px-1 py-1.5 text-[11px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        p.id === plan?.id ? "border-brand bg-brand/10 text-foreground" : "text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                      )}
                    >
                      <span className="block truncate">{chipLabel(p)}</span>
                      {saving >= 5 && (
                        <span className="absolute -top-2 -right-1 rounded-full bg-brand-yellow px-1.5 text-[9px] leading-4 font-extrabold text-brand-ink">-{saving}%</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : plans.length > 0 ? (
              <Select value={plan?.id ?? null} onValueChange={(v) => v && setPlanId(v as string)} items={plans.map((p) => ({ value: p.id, label: p.nombre }))}>
                <SelectTrigger aria-label="Plan" className="h-[34px] w-full min-w-0 bg-background px-2.5 text-xs font-medium [&_[data-slot=select-value]]:truncate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" className="min-w-56">
                  {plans.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      <span className="min-w-0 truncate">{p.nombre}</span>
                      <span className="ml-auto shrink-0 pl-3 text-muted-foreground tabular-nums">{formatPrice(p.precio)}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </div>

          {plan && (
            <div className="mt-3">
              <div className="flex items-baseline gap-2 whitespace-nowrap">
                <p className="text-xl font-extrabold tracking-tight text-foreground tabular-nums">{formatPrice(plan.precio)}</p>
                {plan.precioOriginal && plan.precioOriginal > plan.precio ? <p className="text-xs text-muted-foreground line-through tabular-nums">{formatPrice(plan.precioOriginal)}</p> : null}
              </div>
              {/* Una sola línea de apoyo, siempre reservada: agotado, unidades o los Zcoins que da */}
              <p className="mt-0.5 h-4 truncate text-xs">
                {soldOut ? (
                  <span className="font-medium text-destructive">{soldOutLabel(product)}</span>
                ) : stock ? (
                  <span className="font-semibold text-foreground">{stock}</span>
                ) : coins > 0 ? (
                  <span className="font-semibold text-brand-strong tabular-nums">+{formatCoins(coins)} Zcoins</span>
                ) : (
                  <span className="text-muted-foreground">por {planLabel(plan)}</span>
                )}
              </p>
            </div>
          )}

          <Button
            className={cn(
              "mt-3 h-10 w-full rounded-xl bg-brand text-sm font-semibold text-brand-ink hover:bg-brand/90",
              soldOut && "bg-muted text-muted-foreground disabled:opacity-100"
            )}
            disabled={!plan || soldOut}
            onClick={() => plan && !soldOut && addItem(plan, product)}
          >
            {soldOut ? <Ban className="size-4" /> : inCart ? <Check className="size-4" /> : <ShoppingCart className="size-4" />}
            {soldOut ? "Sin stock" : inCart ? "Agregado" : "Añadir al carrito"}
          </Button>
        </div>
      </div>
    </article>
  );
}
