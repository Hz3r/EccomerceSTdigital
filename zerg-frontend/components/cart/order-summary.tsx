"use client";

import { ShieldCheck } from "lucide-react";
import { formatPrice, planLabel } from "@/lib/catalog";
import type { CartItem } from "@/types";
import { PointsHint } from "@/components/loyalty/points-hint";
import { CouponField } from "@/components/offers/coupon-field";
import { useCouponDiscount, useDemoRewards } from "@/lib/demo/rewards-store";
import { Suspense } from "react";

export function OrderSummary({
  items,
  totalPrice,
  children,
  showItems = false,
  pointsDiscount = 0,
}: {
  items: CartItem[];
  totalPrice: number;
  children?: React.ReactNode;
  showItems?: boolean;
  /** Descuento en soles por los puntos que el cliente decidió canjear */
  pointsDiscount?: number;
}) {
  const { appliedCoupon } = useDemoRewards();
  const couponOff = useCouponDiscount(totalPrice);
  const savings = items.reduce(
    (sum, i) =>
      sum + (i.plan.precioOriginal && i.plan.precioOriginal > i.plan.precio ? (i.plan.precioOriginal - i.plan.precio) * i.cantidad : 0),
    0
  );

  return (
    <aside className="self-start rounded-3xl bg-brand-mint p-6 ring-1 ring-brand/15 lg:sticky lg:top-36">
      <h2 className="text-lg font-extrabold tracking-tight">Resumen del pedido</h2>

      {showItems && (
        <ul className="mt-4 space-y-3 border-b border-brand/15 pb-4">
          {items.map((i) => (
            <li key={i.planId} className="flex justify-between gap-3 text-sm">
              <span className="text-muted-foreground">
                {i.producto.nombre} <span className="text-xs">({planLabel(i.plan)})</span> ×{i.cantidad}
              </span>
              <span className="font-medium">{formatPrice(i.plan.precio * i.cantidad)}</span>
            </li>
          ))}
        </ul>
      )}

      <dl className="mt-4 space-y-2.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd>{formatPrice(totalPrice + savings)}</dd>
        </div>
        {savings > 0 && (
          <div className="flex justify-between text-brand-strong">
            <dt>Descuentos</dt>
            <dd className="font-semibold">-{formatPrice(savings)}</dd>
          </div>
        )}
        {couponOff > 0 && appliedCoupon && (
          <div className="flex justify-between text-brand-strong">
            <dt>
              Cupón <span className="font-mono text-xs">{appliedCoupon.codigo}</span>
            </dt>
            <dd className="font-semibold">-{formatPrice(couponOff)}</dd>
          </div>
        )}
        {pointsDiscount > 0 && (
          <div className="flex justify-between text-brand-strong">
            <dt>Canje de puntos</dt>
            <dd className="font-semibold">-{formatPrice(pointsDiscount)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Entrega</dt>
          <dd className="font-semibold text-brand-strong">Gratis · inmediata</dd>
        </div>
        <div className="flex items-end justify-between border-t border-brand/15 pt-3">
          <dt className="font-semibold">Total</dt>
          <dd className="text-2xl font-black tracking-tight">{formatPrice(Math.max(0, totalPrice - pointsDiscount - couponOff))}</dd>
        </div>
      </dl>
      <div className="mt-4">
        <Suspense>
          <CouponField subtotal={totalPrice} />
        </Suspense>
      </div>
      <PointsHint amount={Math.max(0, totalPrice - pointsDiscount - couponOff)} className="mt-3" />

      {children && <div className="mt-6">{children}</div>}

      <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 text-brand-strong" />
        Compra protegida con garantía durante todo tu plan.
      </p>
    </aside>
  );
}
