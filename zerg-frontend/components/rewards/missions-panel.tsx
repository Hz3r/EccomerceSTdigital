"use client";

import Link from "next/link";
import { CalendarCheck, Check, ChevronRight, Flame, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { Coins, formatCoins } from "@/components/rewards/coin";
import { COIN, STREAK_GOALS, WEEKLY_MISSIONS, checkInReward } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { cn } from "@/lib/utils";

function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return (
    <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} className="block h-1.5 overflow-hidden rounded-full bg-muted">
      <span className="bar-fill block h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
    </span>
  );
}

// Misiones: el check-in diario con su racha y las tareas de la semana.
export function MissionsPanel() {
  const { profile, checkIn } = useDemoRewards();
  const guest = !profile.nombre;
  const today = checkInReward(profile.racha + 1);

  const claim = () => {
    const earned = checkIn();
    if (earned > 0) toast.success(`+${formatCoins(earned)} ${COIN}`, `Día ${profile.racha + 1} de tu racha. Vuelve mañana para no perderla.`);
  };

  return (
    // En móvil el panel se parte en dos tarjetas: el check-in va antes de los canjes (es lo que se hace
    // a diario) y las misiones de la semana, después. En escritorio es una sola columna fija.
    <aside aria-labelledby="misiones-title" className="contents lg:sticky lg:top-36 lg:block lg:self-start lg:rounded-3xl lg:border lg:bg-card lg:p-5">
      <div className="order-first rounded-3xl border bg-card p-5 lg:order-none lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
      <h2 id="misiones-title" className="text-lg font-extrabold tracking-tight">
        Misiones
      </h2>
      <p className="text-sm text-muted-foreground">Enciende tu llama cada día y reclama {COIN}.</p>

      {/* Check-in de hoy */}
      <div className={cn("mt-4 flex items-center gap-3 rounded-2xl border p-3", !guest && !profile.checkInHoy && "border-brand-yellow/70 bg-brand-yellow/10")}>
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", profile.racha > 0 ? "bg-orange-500/15 text-orange-500" : "bg-muted text-muted-foreground")}>
          <Flame className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="leading-tight font-bold">
            <span className="text-xl tabular-nums">{profile.racha}</span> {profile.racha === 1 ? "día" : "días"}
          </p>
          <p className="text-xs text-muted-foreground">{profile.racha === 0 ? "Empieza tu racha hoy" : profile.checkInHoy ? "Reclamado hoy. Vuelve mañana" : "Tu racha sigue viva"}</p>
        </div>
        {guest ? (
          <Button size="sm" className="rounded-full" render={<Link href="/login?redirect=%2Frecompensas" />} nativeButton={false}>
            Ingresar
          </Button>
        ) : profile.checkInHoy ? (
          <span className="flex items-center gap-1 rounded-full bg-brand/15 px-2.5 py-1 text-xs font-bold text-brand-strong">
            <Check className="size-3.5" />
            Listo
          </span>
        ) : (
          <Button size="sm" className="rounded-full bg-brand-yellow font-bold text-brand-ink hover:bg-brand-yellow/85" onClick={claim}>
            <CalendarCheck className="size-3.5" />
            Reclamar +{today}
          </Button>
        )}
      </div>

      {/* Semana de check-in: 7 casillas, la séptima paga más */}
      <ol aria-label="Tu semana de check-in" className="mt-3 grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, i) => {
          const claimed = profile.checkInHoy && profile.racha > 0 && profile.racha % 7 === 0 ? 7 : profile.racha % 7;
          const state = i < claimed ? "done" : i === claimed && !profile.checkInHoy && !guest ? "today" : "next";
          return (
            <li
              key={i}
              aria-label={`Día ${i + 1}: ${checkInReward(i + 1)} ${COIN}${state === "done" ? ", reclamado" : state === "today" ? ", disponible hoy" : ""}`}
              className={cn(
                "flex flex-col items-center rounded-lg border py-1.5 text-[11px] font-bold tabular-nums",
                state === "done" && "border-brand/40 bg-brand/15 text-brand-strong",
                state === "today" && "border-brand-yellow bg-brand-yellow/20 ring-2 ring-brand-yellow/40",
                state === "next" && "text-muted-foreground"
              )}
            >
              <span className="text-[9px] font-semibold tracking-wide uppercase opacity-70">D{i + 1}</span>
              {state === "done" ? <Check className="my-0.5 size-3.5" /> : <span className="my-0.5">+{checkInReward(i + 1)}</span>}
            </li>
          );
        })}
      </ol>

      {/* Metas de racha */}
      <ul className="mt-3 space-y-2.5">
        {STREAK_GOALS.map((goal) => {
          const done = profile.racha >= goal.dias;
          return (
            <li key={goal.dias} className="flex items-center gap-3">
              <Flame className={cn("size-4 shrink-0", done ? "text-orange-500" : "text-muted-foreground/50")} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className={cn("font-medium", done && "text-muted-foreground line-through")}>Racha de {goal.dias} días</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {Math.min(profile.racha, goal.dias)}/{goal.dias}
                  </span>
                </div>
                <Bar value={profile.racha} max={goal.dias} label={`Racha de ${goal.dias} días`} />
              </div>
              <Coins amount={goal.premio} signed className={cn("rounded-full border px-2 py-0.5 text-xs", done ? "border-brand/40 text-brand-strong" : "border-brand-yellow/70")} iconClassName="size-3" />
            </li>
          );
        })}
      </ul>

      </div>

      {/* Misiones de la semana */}
      <div hidden={WEEKLY_MISSIONS.length === 0} className="rounded-3xl border bg-card p-5 lg:mt-6 lg:rounded-none lg:border-0 lg:border-t lg:bg-transparent lg:p-0 lg:pt-4">
      <h3 className="flex items-center gap-1.5 text-sm font-bold">
        <Target className="size-4 text-brand-strong" />
        Esta semana
      </h3>
      <ul className="mt-3 space-y-2">
        {WEEKLY_MISSIONS.map((mission) => {
          const value = Math.min(profile.misiones[mission.id] ?? 0, mission.meta);
          const done = value >= mission.meta;
          return (
            <li key={mission.id}>
              <Link
                href={mission.href}
                className="group block rounded-xl border p-3 transition-colors hover:border-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className={cn("text-sm leading-snug font-medium", done && "text-muted-foreground line-through")}>{mission.titulo}</span>
                  {done ? <Check className="size-4 shrink-0 text-brand-strong" /> : <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />}
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <span className="flex-1">
                    <Bar value={value} max={mission.meta} label={mission.titulo} />
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {value}/{mission.meta}
                  </span>
                  <Coins amount={mission.premio} signed className="text-xs" iconClassName="size-3" />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      </div>
    </aside>
  );
}
