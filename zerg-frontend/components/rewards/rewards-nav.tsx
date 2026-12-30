"use client";

import Link from "next/link";
import { Flame, KeyRound, TicketPercent } from "lucide-react";
import { CountUp } from "@/components/ui/count-up";
import { CoinIcon, formatCoins } from "@/components/rewards/coin";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { needsAttention } from "@/lib/demo/subscriptions-data";
import { couponUsable } from "@/lib/demo/offers-data";
import { cn } from "@/lib/utils";

const quiet =
  "h-9 items-center rounded-lg text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

/** Encabezado: saldo de Zcoins y acceso al check-in (late mientras no se reclame hoy). */
export function RewardsNav() {
  const { profile, subscriptions, coupons } = useDemoRewards();
  if (!profile.nombre) return null;
  const pending = !profile.checkInHoy;
  const expiring = subscriptions.filter(needsAttention).length;
  const usable = coupons.filter(couponUsable).length;
  return (
    <div className="flex items-center gap-0.5">
      <Link
        href="/suscripciones"
        aria-label={expiring > 0 ? `Mis suscripciones: ${expiring} por renovar` : "Mis suscripciones"}
        className={cn(quiet, "relative hidden w-9 justify-center sm:flex")}
      >
        <KeyRound className="size-4" />
        {expiring > 0 && <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full bg-orange-500 ring-2 ring-background" />}
      </Link>
      <Link
        href="/cupones"
        aria-label={usable > 0 ? `Mis cupones: ${usable} disponibles` : "Mis cupones"}
        className={cn(quiet, "relative hidden w-9 justify-center xl:flex")}
      >
        <TicketPercent className="size-4" />
      </Link>
      <Link
        href="/recompensas#misiones-title"
        aria-label={pending ? `Reclama tu check-in de hoy. Racha de ${profile.racha} días` : `Racha de ${profile.racha} días. Check-in de hoy reclamado`}
        className={cn(quiet, "relative hidden gap-1 px-2 font-semibold tabular-nums sm:flex", pending && "text-orange-600 dark:text-orange-400")}
      >
        <Flame className="size-4" />
        <CountUp value={profile.racha} />
      </Link>
      <Link
        href="/recompensas"
        aria-label={`Tienes ${formatCoins(profile.zcoins)} Zcoins. Ir a recompensas`}
        className={cn(quiet, "flex gap-1.5 px-2 font-semibold text-foreground tabular-nums")}
      >
        <CoinIcon />
        <CountUp value={profile.zcoins} format={formatCoins} />
      </Link>
    </div>
  );
}
