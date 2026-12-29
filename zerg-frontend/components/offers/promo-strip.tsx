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
    <div className="bg-surface-ink text-white">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-1.5 text-center text-xs md:px-6 md:text-sm">
        <span className="inline-flex items-center gap-1 font-bold text-brand-yellow">
          <Zap className="size-3.5" />
          Relámpago
        </span>
        <span>
          {sale.product.nombre} {sale.plan.duracion} a <b>{formatPrice(sale.precio)}</b> · termina en <Countdown to={end} className="text-brand-yellow" />
        </span>
        <Link href="/ofertas" className="font-semibold underline underline-offset-2 hover:text-brand">
          Ver ofertas
        </Link>
        <span className="hidden text-white/60 lg:inline">
          · Código de hoy: <span className="font-mono font-bold text-white">{CODE_OF_DAY.codigo}</span>
        </span>
      </div>
    </div>
  );
}
