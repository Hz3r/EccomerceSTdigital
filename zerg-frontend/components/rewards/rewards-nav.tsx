"use client";

import Link from "next/link";
import { Flame } from "lucide-react";
import { CountUp } from "@/components/ui/count-up";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { cn } from "@/lib/utils";

/** Cabecera: la racha de check-in, en naranja mientras no se reclame hoy. El resto vive en el menú de cuenta. */
export function RewardsNav() {
  const { profile } = useDemoRewards();
  if (!profile.nombre) return null;
  const pending = !profile.checkInHoy;
  return (
    <Link
      href="/recompensas#misiones-title"
      aria-label={pending ? `Reclama tu check-in de hoy. Racha de ${profile.racha} días` : `Racha de ${profile.racha} días. Check-in de hoy reclamado`}
      className={cn(
        "hidden h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-muted-foreground tabular-nums transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:flex",
        pending && "text-orange-600 dark:text-orange-400",
      )}
    >
      <Flame className="size-4" />
      <CountUp value={profile.racha} />
    </Link>
  );
}
