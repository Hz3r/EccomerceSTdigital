"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Zap } from "lucide-react";
import { Countdown } from "@/components/offers/countdown";
import { formatPrice } from "@/lib/catalog";
import { CODE_OF_DAY, FLASH_SALES, endsAt } from "@/lib/demo/offers-data";

/** Franja sobre el encabezado: la oferta relámpago que termina antes y el código del día. */
export function PromoStrip() {
  const pathname = usePathname();
  const sale = FLASH_SALES[0];
  const [end] = useState(() => endsAt(sale.horas, Date.now()));
  if (pathname === "/ofertas") return null;

  return (
    <div className="border-b bg-muted text-muted-foreground">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-1.5 text-center text-xs md:px-6">
        <span className="hidden items-center gap-1 font-semibold text-foreground sm:inline-flex">
          <Zap className="size-3.5 text-amber-500" />
          Relámpago
        </span>
        <span>
          {sale.product.nombre} {sale.plan.duracion} a <b className="text-foreground">{formatPrice(sale.precio)}</b> · termina en <Countdown to={end} className="text-foreground" />
        </span>
        <Link href="/ofertas" className="font-semibold text-foreground underline underline-offset-2 hover:text-brand-strong">
          Ver ofertas
        </Link>
        <span className="hidden lg:inline">
          · Código de hoy: <span className="font-mono font-semibold text-foreground">{CODE_OF_DAY.codigo}</span>
        </span>
      </div>
    </div>
  );
}
