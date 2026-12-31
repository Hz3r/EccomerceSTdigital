"use client";

import { Award, Cake, Clapperboard, Crown, Flame, Gift, Heart, Lock, Medal, Star, Trophy, Users, type LucideIcon } from "lucide-react";
import { Coins, formatCoins } from "@/components/rewards/coin";
import { BADGES, MILESTONES, RANKING_PRIZES, type Badge } from "@/lib/demo/community-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { cn } from "@/lib/utils";

const ICONS: Record<Badge["icono"], LucideIcon> = { clapperboard: Clapperboard, flame: Flame, users: Users, star: Star, crown: Crown, heart: Heart, gift: Gift, medal: Medal };
const PODIUM = ["#f2b90c", "#a9b6c4", "#c98a4b"];

/** Ranking de la temporada: los que más Zcoins ganaron este mes y la posición del cliente. */
export function SeasonRanking() {
  const { profile, community } = useDemoRewards();
  const RANKING = community.ranking.top;
  const mine = community.ranking.mio;
  const inTop = mine !== null && mine.posicion <= RANKING.length;
  const prizes = RANKING_PRIZES.filter(Boolean);

  return (
    <section aria-labelledby="ranking-title" className="rounded-3xl border bg-card p-5 md:p-6">
      <h2 id="ranking-title" className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
        <Trophy className="size-5 text-brand-yellow" />
        Ranking de la temporada
      </h2>
      <p className="text-sm text-muted-foreground">
        Cuentan los Zcoins que ganas con tus compras del mes. Los tres primeros al cierre se llevan: {prizes.join(", ")}.
      </p>
      {RANKING.length === 0 && <p className="mt-4 rounded-2xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">Aún nadie suma este mes. La primera compra entregada abre el ranking.</p>}
      <ol className="mt-4 space-y-1.5">
        {RANKING.map((row, i) => {
          const me = Boolean(row.yo);
          return (
            <li key={`${i}-${row.nombre}`} className={cn("flex items-center gap-3 rounded-xl px-3 py-2", me ? "bg-brand/15 ring-1 ring-brand/40" : "bg-muted/50")}>
              <span
                className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-black"
                style={i < 3 ? { backgroundColor: PODIUM[i], color: "#071512" } : undefined}
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                {me ? `${profile.nombre} (tú)` : row.nombre}
                {i < 3 && <span className="ml-2 text-xs font-normal text-muted-foreground">{RANKING_PRIZES[i]}</span>}
              </span>
              <Coins amount={row.puntos} className="text-sm" />
            </li>
          );
        })}
        {mine && !inTop && (
          <>
            <li aria-hidden className="text-center text-xs text-muted-foreground">
              ···
            </li>
            <li className="flex items-center gap-3 rounded-xl bg-brand/15 px-3 py-2 ring-1 ring-brand/40">
              <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-background px-1.5 text-xs font-black">{mine.posicion}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{profile.nombre} (tú)</span>
              <Coins amount={mine.puntos} className="text-sm" />
            </li>
          </>
        )}
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">
        {mine
          ? inTop
            ? "¡Vas en el top! Los tres primeros al cierre se llevan premio."
            : `Te faltan ${formatCoins(Math.max(1, RANKING[RANKING.length - 1].puntos - mine.puntos + 1))} $Zcoins de compras este mes para entrar al top ${RANKING.length}.`
          : "Compra este mes para aparecer en el ranking."}
      </p>
    </section>
  );
}

/** Insignias: logros que se desbloquean solos y dan Zcoins. */
export function BadgesGrid() {
  const { community } = useDemoRewards();
  const unlocked = new Set(community.insignias);

  return (
    <section aria-labelledby="insignias-title" className="rounded-3xl border bg-card p-5 md:p-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 id="insignias-title" className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
            <Award className="size-5 text-brand-strong" />
            Insignias
          </h2>
          <p className="text-sm text-muted-foreground">Se desbloquean solas cuando cumples el logro.</p>
        </div>
        <p className="text-sm font-semibold tabular-nums">
          {unlocked.size} de {BADGES.length}
        </p>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {BADGES.map((badge) => {
          const Icon = ICONS[badge.icono];
          const on = unlocked.has(badge.id);
          return (
            <li key={badge.id} className={cn("flex flex-col items-center rounded-2xl border p-3 text-center", !on && "opacity-60")}>
              <span
                className={cn("relative flex size-14 items-center justify-center rounded-full", !on && "bg-muted text-muted-foreground")}
                style={on ? { backgroundColor: `${badge.color}26`, color: badge.color, boxShadow: `inset 0 0 0 2px ${badge.color}` } : undefined}
              >
                <Icon className="size-6" />
                {!on && (
                  <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-background ring-1 ring-border">
                    <Lock className="size-3" />
                  </span>
                )}
              </span>
              <p className="mt-2 text-sm leading-tight font-bold">{badge.nombre}</p>
              <p className="mt-0.5 flex-1 text-[11px] leading-snug text-muted-foreground">{badge.descripcion}</p>
              <Coins amount={badge.premio} signed className={cn("mt-2 text-xs", on && "text-brand-strong")} iconClassName="size-3" />
              <span className="sr-only">{on ? "Desbloqueada" : "Bloqueada"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Regalos por antigüedad: lo que el cliente recibe por seguir con la tienda. */
export function TenureGifts() {
  const { profile, community } = useDemoRewards();
  const months = community.meses;
  const next = MILESTONES.find((m) => m.meses > months);
  const last = MILESTONES[MILESTONES.length - 1].meses;

  return (
    <section aria-labelledby="antiguedad-title" className="rounded-3xl border bg-card p-5 md:p-6">
      <h2 id="antiguedad-title" className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
        <Cake className="size-5 text-brand-strong" />
        Tu camino en ZERG
      </h2>
      <p className="text-sm text-muted-foreground">
        {!profile.nombre
          ? "Mientras más tiempo sigues con nosotros, más regalos recibes."
          : next
            ? `Llevas ${months} ${months === 1 ? "mes" : "meses"} con nosotros. En ${next.meses - months} ${next.meses - months === 1 ? "mes" : "meses"} recibes: ${next.regalo}.`
            : `Llevas ${months} meses con nosotros. Ya desbloqueaste todos los regalos.`}
      </p>
      <div className="mt-5 overflow-x-auto pb-1">
        <ol className="relative grid min-w-[520px] grid-cols-5">
          <span aria-hidden className="absolute top-3.5 right-[10%] left-[10%] h-0.5 bg-muted" />
          <span aria-hidden className="absolute top-3.5 left-[10%] h-0.5 bg-brand" style={{ width: `${Math.min(1, progressOf(months)) * 80}%` }} />
          {MILESTONES.map((m) => {
            const done = months >= m.meses;
            return (
              <li key={m.meses} className="relative flex flex-col items-center px-1 text-center">
                <span className={cn("relative z-10 flex size-7 items-center justify-center rounded-full text-[11px] font-black", done ? "bg-brand text-brand-ink" : "bg-muted text-muted-foreground ring-1 ring-border")}>
                  {done ? <Gift className="size-3.5" /> : m.meses}
                </span>
                <span className="mt-2 text-xs font-bold">
                  {m.meses >= 12 ? `${m.meses / 12} ${m.meses === 12 ? "año" : "años"}` : `${m.meses} ${m.meses === 1 ? "mes" : "meses"}`}
                </span>
                <span className={cn("text-[11px] leading-snug", done ? "text-brand-strong" : "text-muted-foreground")}>{m.regalo}</span>
              </li>
            );
          })}
        </ol>
      </div>
      {months > last && <p className="sr-only">Superaste el último hito.</p>}
    </section>
  );
}

/** Avance (0 a 1) sobre la línea de hitos, que están repartidos a la misma distancia. */
function progressOf(months: number) {
  let passed = -1;
  MILESTONES.forEach((m, i) => {
    if (months >= m.meses) passed = i;
  });
  if (passed < 0) return 0;
  const current = MILESTONES[passed];
  const next = MILESTONES[passed + 1];
  const within = next ? (months - current.meses) / (next.meses - current.meses) : 0;
  return (passed + within) / (MILESTONES.length - 1);
}
