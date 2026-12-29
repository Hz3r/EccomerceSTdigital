"use client";

import Link from "next/link";
import { Flame, KeyRound, TicketPercent } from "lucide-react";
import { CoinIcon, formatCoins } from "@/components/rewards/coin";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { needsAttention } from "@/lib/demo/subscriptions-data";
import { couponUsable } from "@/lib/demo/offers-data";
import { cn } from "@/lib/utils";

/** Encabezado: saldo de Zcoins y acceso al check-in (late mientras no se reclame hoy). */
export function RewardsNav() {
  const { profile, subscriptions, coupons } = useDemoRewards();
  if (!profile.nombre) return null;
  const pending = !profile.checkInHoy;
  const expiring = subscriptions.filter(needsAttention).length;
  const usable = coupons.filter(couponUsable).length;
  return (
    <div className="flex items-center gap-1.5">
      <Link
        href="/suscripciones"
        aria-label={expiring > 0 ? `Mis suscripciones: ${expiring} por renovar` : "Mis suscripciones"}
        className="relative hidden size-9 items-center justify-center sm:flex rounded-full text-muted-foreground ring-1 ring-border transition-colors hover:text-foreground"
      >
        <KeyRound className="size-4" />
        {expiring > 0 && (
          <span aria-hidden className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-orange-500 text-[10px] font-bold text-white ring-2 ring-background">
            {expiring}
          </span>
        )}
      </Link>
      <Link
        href="/cupones"
        aria-label={usable > 0 ? `Mis cupones: ${usable} disponibles` : "Mis cupones"}
        className="relative hidden size-9 items-center justify-center rounded-full text-muted-foreground ring-1 ring-border transition-colors hover:text-foreground lg:flex"
      >
        <TicketPercent className="size-4" />
        {usable > 0 && (
          <span aria-hidden className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-brand-ink ring-2 ring-background">
            {usable}
          </span>
        )}
      </Link>
      <Link
        href="/recompensas#misiones-title"
        aria-label={pending ? `Reclama tu check-in de hoy. Racha de ${profile.racha} días` : `Racha de ${profile.racha} días. Check-in de hoy reclamado`}
        className={cn(
          "relative hidden h-9 items-center gap-1 rounded-full px-2.5 text-sm font-bold tabular-nums ring-1 transition-colors sm:flex",
          pending ? "bg-orange-500/15 text-orange-500 ring-orange-500/50 hover:bg-orange-500/25" : "text-muted-foreground ring-border hover:text-foreground"
        )}
      >
        <Flame className="size-4" />
        {profile.racha}
        {pending && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 animate-pulse rounded-full bg-brand-yellow ring-2 ring-background" />}
      </Link>
      <Link
        href="/recompensas"
        aria-label={`Tienes ${formatCoins(profile.zcoins)} Zcoins. Ir a recompensas`}
        className="flex h-9 items-center gap-1.5 rounded-full bg-brand-yellow/15 px-2.5 text-sm sm:px-3 font-bold tabular-nums ring-1 ring-brand-yellow/40 transition-colors hover:bg-brand-yellow/25"
      >
        <CoinIcon />
        {formatCoins(profile.zcoins)}
      </Link>
    </div>
  );
}
