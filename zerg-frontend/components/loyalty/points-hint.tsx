"use client";

import Link from "next/link";
import { Coins } from "lucide-react";
import { formatPoints, pointsFor, useLoyalty, useLoyaltyRules } from "@/lib/loyalty";
import { cn } from "@/lib/utils";

/** "Con esta compra ganas X puntos": usa el nivel del cliente o, sin sesión, el nivel de entrada. */
export function PointsHint({ amount, className }: { amount: number; className?: string }) {
  const rules = useLoyaltyRules();
  const { summary } = useLoyalty();
  if (!rules) return null;
  const rate = summary?.nivel.puntosPorSol ?? rules.niveles[0]?.puntosPorSol ?? 0;
  const points = pointsFor(amount, rate);
  if (points <= 0) return null;

  return (
    <p className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <Coins className="size-3.5 shrink-0 text-brand-yellow" />
      <span>
        Con esta compra ganas <b className="font-semibold text-foreground">{formatPoints(points)} {rules.nombreMoneda}</b>.{" "}
        <Link href="/recompensas" className="underline hover:text-foreground">
          ¿Cómo funciona?
        </Link>
      </span>
    </p>
  );
}

/** Saldo de puntos para la barra superior. */
export function PointsChip() {
  const { summary } = useLoyalty();
  if (!summary) return null;
  return (
    <Link
      href="/account?tab=puntos"
      aria-label={`Tienes ${formatPoints(summary.saldo)} puntos. Nivel ${summary.nivel.nombre}`}
      className="hidden h-9 items-center gap-1.5 rounded-full bg-brand-yellow/15 px-3 text-sm font-bold ring-1 ring-brand-yellow/40 transition-colors hover:bg-brand-yellow/25 sm:inline-flex"
    >
      <Coins className="size-4 text-brand-yellow" />
      {formatPoints(summary.saldo)}
    </Link>
  );
}
