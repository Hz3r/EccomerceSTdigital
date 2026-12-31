"use client";

import Link from "next/link";
import { Crown } from "lucide-react";
import { formatPrice } from "@/lib/catalog";
import { MEMBER_DISCOUNT } from "@/lib/demo/offers-data";
import { RANKS, rankProgress } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { USE_MOCKS } from "@/lib/api";

/** Precio de miembro en la ficha: lo que paga el cliente según su rango, o lo que pagaría al subir. */
export function MemberPrice({ price }: { price: number }) {
  const { profile } = useDemoRewards();
  // El precio de miembro aún no existe en el backend: no se promete con datos reales
  if (!USE_MOCKS) return null;
  const rank = rankProgress(profile.gastoMes).actual;
  const discount = rank ? (MEMBER_DISCOUNT[rank.id] ?? 0) : 0;

  if (discount > 0 && rank) {
    return (
      <p className="mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold" style={{ backgroundColor: `${rank.color}22` }}>
        <Crown className="size-4 shrink-0" style={{ color: rank.color }} />
        <span>
          Tu precio {rank.nombre}: {formatPrice(Math.round(price * (100 - discount)) / 100)} <span className="font-normal text-muted-foreground">(−{discount}%)</span>
        </span>
      </p>
    );
  }
  const first = RANKS.find((r) => MEMBER_DISCOUNT[r.id]);
  if (!first) return null;
  return (
    <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
      <Crown className="size-3.5 shrink-0" style={{ color: first.color }} />
      <span>
        Desde el rango {first.nombre} pagas {formatPrice(Math.round(price * (100 - MEMBER_DISCOUNT[first.id])) / 100)}.{" "}
        <Link href="/recompensas" className="underline hover:text-foreground">
          Ver rangos
        </Link>
      </span>
    </p>
  );
}
