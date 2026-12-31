"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { TicketPercent, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/catalog";
import { couponDiscount, couponUsable } from "@/lib/demo/offers-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";

/** Código de descuento en el resumen del pedido: escribirlo, o elegir uno de "Mis cupones". */
export function CouponField({ subtotal }: { subtotal: number }) {
  const { coupons, appliedCoupon, applyCoupon, removeCoupon } = useDemoRewards();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const fromLink = useSearchParams().get("cupon");

  // "Usar ahora" desde Mis cupones llega con ?cupon=CODIGO
  useEffect(() => {
    if (!fromLink || appliedCoupon || subtotal <= 0) return;
    const timer = setTimeout(async () => {
      const problem = await applyCoupon(fromLink, subtotal);
      if (problem) {
        setOpen(true);
        setCode(fromLink.toUpperCase());
        setError(problem);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [fromLink, appliedCoupon, applyCoupon, subtotal]);

  if (appliedCoupon) {
    const discount = couponDiscount(appliedCoupon, subtotal);
    return (
      <div className="rounded-xl border border-brand/40 bg-brand/10 p-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 font-semibold">
            <TicketPercent className="size-4 shrink-0 text-brand-strong" />
            <span className="truncate font-mono">{appliedCoupon.codigo}</span>
          </span>
          <button type="button" onClick={removeCoupon} aria-label={`Quitar el cupón ${appliedCoupon.codigo}`} className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {discount > 0 ? `${appliedCoupon.titulo}: ahorras ${formatPrice(discount)}.` : `Agrega ${formatPrice(appliedCoupon.minimo - subtotal)} más para usar este cupón.`}
        </p>
      </div>
    );
  }

  const usable = coupons.filter(couponUsable);
  const submit = async (value: string) => {
    if (checking) return;
    setChecking(true);
    const problem = await applyCoupon(value, subtotal);
    setChecking(false);
    setError(problem ?? "");
    if (!problem) setCode("");
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 text-sm font-semibold text-brand-strong hover:underline">
        <TicketPercent className="size-4" />
        {usable.length > 0 ? `Tienes ${usable.length} ${usable.length === 1 ? "cupón" : "cupones"}: usar uno` : "¿Tienes un código de descuento?"}
      </button>
    );
  }

  return (
    <div>
      <div className="flex gap-2">
        <Input
          aria-label="Código de descuento"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "cupon-error" : undefined}
          placeholder="Código"
          autoCapitalize="characters"
          className="h-10 rounded-xl font-mono uppercase"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => {
            // Va dentro del formulario del checkout: Enter aplica el cupón, no envía el pedido
            if (e.key !== "Enter") return;
            e.preventDefault();
            submit(code);
          }}
        />
        <Button type="button" variant="outline" className="h-10 rounded-xl" disabled={checking} onClick={() => submit(code)}>
          Aplicar
        </Button>
      </div>
      {error && (
        <p id="cupon-error" role="alert" className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      )}
      {usable.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Tus cupones disponibles">
          {usable.map((coupon) => (
            <li key={coupon.id}>
              <button
                type="button"
                onClick={() => submit(coupon.codigo)}
                className="rounded-full border border-dashed px-2.5 py-1 text-xs font-semibold hover:border-brand hover:bg-brand/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {coupon.tipo === "monto" ? `S/ ${coupon.valor}` : `${coupon.valor}%`} · <span className="font-mono">{coupon.codigo}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
