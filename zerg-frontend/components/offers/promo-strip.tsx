"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Zap } from "lucide-react";
import { Countdown } from "@/components/offers/countdown";
import { formatPrice } from "@/lib/catalog";
import { CODE_OF_DAY, DEAL_OF_DAY, FLASH_SALES, saleEnd } from "@/lib/demo/offers-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";

/** Franja sobre el encabezado: la oferta relámpago que termina antes y el código del día. */
export function PromoStrip() {
  const pathname = usePathname();
  useDemoRewards();
  const sale = FLASH_SALES[0] ?? DEAL_OF_DAY;
  const code = CODE_OF_DAY;
  const [opened] = useState(() => Date.now());
  if (pathname === "/ofertas" || (!sale && !code)) return null;

  return (
    <div className="border-b bg-muted text-muted-foreground">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-1.5 text-center text-xs md:px-6">
        {sale && (
          <span className="hidden items-center gap-1 font-semibold text-foreground sm:inline-flex">
            <Zap className="size-3.5 text-amber-500" />
            {sale === DEAL_OF_DAY ? "Oferta del día" : "Relámpago"}
          </span>
        )}
        {sale && (
          <span>
            {sale.product.nombre} {sale.plan.duracion} a <b className="text-foreground">{formatPrice(sale.precio)}</b> · termina en <Countdown to={saleEnd(sale, opened)} className="text-foreground" />
          </span>
        )}
        <Link href="/ofertas" className="font-semibold text-foreground underline underline-offset-2 hover:text-brand-strong">
          Ver ofertas
        </Link>
        {code && (
          <span className={sale ? "hidden lg:inline" : undefined}>
            {sale ? "· " : ""}Código de hoy: <span className="font-mono font-semibold text-foreground">{code.codigo}</span>
          </span>
        )}
      </div>
    </div>
  );
}
