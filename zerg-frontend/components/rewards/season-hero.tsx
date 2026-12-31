"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Lock, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RankBadge } from "@/components/rewards/rank-badge";
import { Coins } from "@/components/rewards/coin";
import { RANKS, rankProgress, type DemoProfile } from "@/lib/demo/rewards-data";
import { formatPrice } from "@/lib/catalog";
import { useQuality } from "@/lib/perf";
import { cn } from "@/lib/utils";

// Cabecera de la temporada: la insignia del rango actual, la barra hacia el siguiente,
// el camino de rangos (cada insignia se puede tocar) y los beneficios del rango elegido.
export function SeasonHero({ profile }: { profile: DemoProfile }) {
  const progress = rankProgress(profile.gastoMes);
  const guest = !profile.nombre;
  const quality = useQuality();
  const current = progress.index;
  // Por defecto se muestran los beneficios del siguiente rango: es la meta del cliente
  const [picked, setPicked] = useState<number | null>(null);
  const selected = picked ?? Math.min(RANKS.length - 1, current + 1);
  const rank = RANKS[selected];
  const shown = progress.actual ?? RANKS[0];
  const goal = progress.siguiente;
  const state = selected < current ? "done" : selected === current ? "current" : "locked";
  const missing = Math.max(0, Math.round((rank.desde - profile.gastoMes) * 100) / 100);

  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-surface-ink text-white">
      {/* Resplandor con el color del rango */}
      <span aria-hidden className="absolute -top-24 -left-24 -z-10 size-96 rounded-full opacity-30 blur-3xl" style={{ backgroundColor: shown.color }} />
      <span aria-hidden className="absolute inset-0 -z-10 bg-grid-soft opacity-40" />

      <div className="grid gap-6 p-5 md:grid-cols-[230px_1fr] md:p-8">
        <div className="flex flex-col items-center justify-center text-center">
          <div className={quality === "baja" ? undefined : "rank-float"}>
            <RankBadge rank={Math.max(0, current)} locked={current < 0} animated={quality !== "baja"} size={168} />
          </div>
          <p className="mt-1 text-[11px] font-semibold tracking-widest text-white/60 uppercase">{current >= 0 ? "Tu rango" : "Aún sin rango"}</p>
          <p className="text-3xl font-black tracking-tight uppercase" style={{ color: current >= 0 ? shown.color : undefined }}>
            {current >= 0 ? shown.nombre : "—"}
          </p>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">Comprado este mes</p>
              <p className="text-3xl font-black tracking-tight tabular-nums">
                {formatPrice(profile.gastoMes)}
                {goal && <span className="text-base font-semibold text-white/50"> / {formatPrice(goal.desde)}</span>}
              </p>
            </div>
            <Button
              className="h-10 rounded-xl bg-white px-4 font-semibold text-brand-ink hover:bg-white/85"
              render={<Link href={guest ? "/register?redirect=%2Frecompensas" : "/products"} />}
              nativeButton={false}
            >
              <ShoppingBag className="size-4" />
              {guest ? "Crear mi cuenta" : "Seguir comprando"}
            </Button>
          </div>

          {/* Barra hacia el siguiente rango */}
          <div className="mt-4 flex items-center gap-3">
            <div
              role="progressbar"
              aria-label={goal ? `Avance hacia ${goal.nombre}` : "Rango máximo alcanzado"}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress.avance * 100)}
              className="relative h-4 flex-1 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/15"
            >
              <div
                className="bar-fill h-full rounded-full transition-[width] duration-700"
                style={{ width: `${Math.max(progress.avance * 100, 3)}%`, backgroundImage: `linear-gradient(90deg, ${shown.color}, ${(goal ?? shown).color})` }}
              />
              <span aria-hidden className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_calc(10%-2px),rgba(7,21,18,0.55)_calc(10%-2px)_10%)]" />
            </div>
            {goal && <RankBadge rank={current + 1} size={40} />}
          </div>
          <p className="mt-2 text-sm text-white/75">
            {guest ? (
              RANKS[0].desde > 0 ? `Crea tu cuenta y compra desde S/ ${RANKS[0].desde} para entrar a la temporada.` : "Crea tu cuenta para entrar a la temporada y ganar Zcoins."
            ) : goal ? (
              <>
                Te faltan <b className="text-white">{formatPrice(progress.falta)}</b> para <b style={{ color: goal.color }}>{goal.nombre}</b> y ganar <Coins amount={goal.bono} signed className="text-brand-yellow" />
              </>
            ) : (
              "Llegaste al rango más alto de la temporada. ¡Disfruta tus beneficios!"
            )}
          </p>

          {/* Camino de rangos */}
          <div className="mt-6 overflow-x-auto border-t border-white/10 pt-5">
            <div role="tablist" aria-label="Rangos de la temporada" className="relative grid min-w-[500px] grid-cols-5 gap-1">
              <span aria-hidden className="absolute top-8 right-[10%] left-[10%] h-1 rounded-full bg-white/10" />
              <span
                aria-hidden
                className="absolute top-8 left-[10%] h-1 rounded-full bg-brand transition-[width] duration-700"
                style={{ width: `${Math.max(0, Math.min(1, (current + progress.avance) / (RANKS.length - 1))) * 80}%` }}
              />
              {RANKS.map((r, i) => {
                const reached = i <= current;
                const isCurrent = i === current;
                const active = i === selected;
                return (
                  <button
                    key={r.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls="rank-perks"
                    onClick={() => setPicked(i)}
                    className={cn(
                      "relative flex flex-col items-center rounded-2xl px-1 pt-1 pb-2 text-center transition-colors focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none",
                      active ? "bg-white/10 ring-1 ring-white/20" : "hover:bg-white/5"
                    )}
                  >
                    <span className={cn("relative transition-transform", isCurrent && "scale-110")}>
                      <RankBadge rank={i} locked={!reached} size={isCurrent ? 62 : 54} />
                      {reached && !isCurrent && (
                        <span className="absolute -right-1 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-brand text-brand-ink ring-2 ring-surface-ink">
                          <Check className="size-2.5" strokeWidth={4} />
                        </span>
                      )}
                    </span>
                    <span className="mt-1 text-xs font-black tracking-wide uppercase" style={{ color: reached ? r.color : undefined }}>
                      {r.nombre}
                    </span>
                    <span className="text-[11px] text-white/55 tabular-nums">desde {formatPrice(r.desde)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Beneficios del rango elegido */}
      <div id="rank-perks" role="tabpanel" aria-label={`Beneficios de ${rank.nombre}`} className="border-t border-white/10 bg-black/20 p-5 md:px-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-lg font-extrabold tracking-tight">
            Beneficios de <span style={{ color: rank.color }}>{rank.nombre}</span>
          </h3>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold",
              state === "current" ? "bg-brand text-brand-ink" : state === "done" ? "bg-white/15 text-white" : "bg-white/10 text-white/70"
            )}
          >
            {state === "locked" && <Lock className="size-3" />}
            {state === "current" ? "Tu rango" : state === "done" ? "Alcanzado" : guest ? `Desde ${formatPrice(rank.desde)} al mes` : `Te faltan ${formatPrice(missing)}`}
          </span>
          <span className="ml-auto inline-flex items-center gap-1.5 text-sm text-white/70">
            Al alcanzarlo: <Coins amount={rank.bono} signed className={state === "locked" ? "text-brand-yellow" : "text-white/50 line-through"} />
          </span>
        </div>
        <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {rank.ventajas.map((perk) => (
            <li key={perk} className="flex items-start gap-2 text-white/85">
              <Check className="mt-0.5 size-4 shrink-0" style={{ color: rank.color }} />
              {perk}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
