"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { couponExpiry, couponRule, couponUsable, isExpired, type Coupon } from "@/lib/demo/offers-data";
import { cn } from "@/lib/utils";

/** Cupón con forma de ticket: valor a la izquierda, condiciones y código a la derecha. */
export function CouponTicket({ coupon, action = true }: { coupon: Coupon; action?: boolean }) {
  const [copied, setCopied] = useState(false);
  const usable = couponUsable(coupon);
  const state = coupon.estado === "usado" ? "Usado" : isExpired(coupon) ? "Vencido" : null;
  const soon = usable && coupon.dias <= 3;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(coupon.codigo);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Sin permiso de portapapeles: el código está a la vista para copiarlo a mano
    }
  };

  return (
    <article className={cn("relative flex overflow-hidden rounded-2xl border bg-card", !usable && "opacity-60")}>
      <div className={cn("flex w-28 shrink-0 flex-col items-center justify-center border-r-2 border-dashed px-2 py-4 text-center", usable ? "bg-brand/10" : "bg-muted")}>
        <span className="text-2xl leading-none font-black tracking-tight">{coupon.tipo === "monto" ? `S/ ${coupon.valor}` : `${coupon.valor}%`}</span>
        <span className="mt-1 text-[10px] font-bold tracking-widest text-muted-foreground uppercase">de dscto.</span>
      </div>
      {/* Muescas del ticket */}
      <span aria-hidden className="absolute -top-2 left-[6.5rem] size-4 rounded-full border bg-background" />
      <span aria-hidden className="absolute -bottom-2 left-[6.5rem] size-4 rounded-full border bg-background" />

      <div className="min-w-0 flex-1 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">{coupon.origen}</p>
            <h3 className="truncate font-bold">{coupon.titulo}</h3>
          </div>
          {state && <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">{state}</span>}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">{couponRule(coupon)}</p>
        <p className={cn("text-xs", soon ? "font-semibold text-orange-600 dark:text-orange-400" : "text-muted-foreground")}>{couponExpiry(coupon)}</p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copy}
            disabled={!usable}
            aria-label={`Copiar el código ${coupon.codigo}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed px-2.5 font-mono text-xs font-bold hover:border-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none"
          >
            {coupon.codigo}
            {copied ? <Check className="size-3.5 text-brand-strong" /> : <Copy className="size-3.5 text-muted-foreground" />}
          </button>
          {action && usable && (
            <Button size="sm" className="h-8 rounded-lg" render={<Link href={`/cart?cupon=${coupon.codigo}`} />} nativeButton={false}>
              Usar ahora
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
