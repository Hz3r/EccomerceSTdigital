"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RankEmblem } from "@/components/rewards/rank-emblem";
import { Coins } from "@/components/rewards/coin";
import { RANKS, rankProgress, type DemoProfile } from "@/lib/demo/rewards-data";
import { formatPrice } from "@/lib/catalog";
import { cn } from "@/lib/utils";

// Cabecera de la temporada: torre, próximo rango con lo que falta y la escalera de rangos con su bono.
export function SeasonHero({ profile }: { profile: DemoProfile }) {
  const progress = rankProgress(profile.gastoMes);
  const guest = !profile.nombre;

  return (
    <section className="grid items-center gap-6 rounded-3xl bg-surface-ink p-5 text-white md:grid-cols-[220px_1fr] md:p-8">
      <RankEmblem reached={progress.index} className="mx-auto h-52 w-44 md:h-64 md:w-full" />

      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">
              {progress.siguiente ? "Próximo rango" : "Rango máximo"}
            </p>
            <p className="text-3xl font-black tracking-tight uppercase md:text-4xl" style={{ color: (progress.siguiente ?? progress.actual)?.color }}>
              {(progress.siguiente ?? progress.actual)?.nombre}
            </p>
            <p className="mt-1 text-sm text-white/70">
              {guest ? (
                "Crea tu cuenta y compra desde S/ 1 para entrar a la temporada."
              ) : progress.siguiente ? (
                <>
                  Te faltan <b className="text-white">{formatPrice(progress.falta)}</b> en compras este mes
                  {progress.actual && <> · hoy eres {progress.actual.nombre}</>}
                </>
              ) : (
                "Llegaste a la cima de la torre este mes. ¡Disfruta tus beneficios!"
              )}
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-black tracking-tight tabular-nums">{formatPrice(profile.gastoMes)}</p>
            <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">Comprado este mes</p>
            <Button
              className="mt-3 h-9 rounded-lg bg-white px-3 font-semibold text-brand-ink hover:bg-white/85"
              render={<Link href={guest ? "/register?redirect=%2Frecompensas" : "/products"} />}
              nativeButton={false}
            >
              <ShoppingBag className="size-4" />
              {guest ? "Crear mi cuenta" : "Seguir comprando"}
            </Button>
          </div>
        </div>

        {/* Escalera de rangos */}
        <div className="mt-6 overflow-x-auto border-t border-white/10 pt-5">
          <ol className="relative grid min-w-[520px] grid-cols-5">
            <span aria-hidden className="absolute top-[52px] right-[10%] left-[10%] h-0.5 bg-white/15" />
            <span
              aria-hidden
              className="absolute top-[52px] left-[10%] h-0.5 bg-brand transition-[width]"
              style={{ width: `${Math.max(0, Math.min(1, (progress.index + progress.avance) / (RANKS.length - 1))) * 80}%` }}
            />
            {RANKS.map((rank, i) => {
              const done = i <= progress.index;
              const current = i === progress.index;
              return (
                <li key={rank.id} className="relative flex flex-col items-center text-center" aria-current={current ? "step" : undefined}>
                  <span className="text-xs font-bold tracking-wide uppercase" style={{ color: rank.color }}>
                    {rank.nombre}
                  </span>
                  <span className="text-[11px] text-white/60 tabular-nums">desde {formatPrice(rank.desde)}</span>
                  <span
                    className={cn("relative z-10 mt-3 size-4 rotate-45 rounded-[3px] border-2", current && "ring-4 ring-white/25")}
                    style={{ backgroundColor: done ? rank.color : "#0f1f1b", borderColor: rank.color }}
                  />
                  <Coins amount={rank.bono} signed className={cn("mt-3 text-sm", done ? "text-white/45 line-through decoration-white/40" : "text-brand-yellow")} />
                  <span className="mt-0.5 px-1 text-[11px] leading-tight text-white/60">{rank.beneficio}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
