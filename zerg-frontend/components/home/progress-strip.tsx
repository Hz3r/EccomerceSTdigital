"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck, Check, Flame, Gift, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { CountUp } from "@/components/ui/count-up";
import { Coins, formatCoins } from "@/components/rewards/coin";
import { RankBadge } from "@/components/rewards/rank-badge";
import { formatPrice } from "@/lib/catalog";
import { ONBOARDING, ONBOARDING_PRIZE } from "@/lib/demo/content-data";
import { useAuth } from "@/hooks/useAuth";
import { COIN, RANKS, checkInReward, rankProgress } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { cn } from "@/lib/utils";

/**
 * Franja del inicio según quién mira:
 * - visitante: invitación a unirse al programa;
 * - cliente nuevo (sin compras): sus primeros pasos con premio;
 * - cliente con actividad: rango, racha y saldo, con el check-in a un clic.
 */
export function ProgressStrip() {
  const { profile, checkIn } = useDemoRewards();
  const { user } = useAuth();
  const progress = rankProgress(profile.gastoMes);

  if (!profile.nombre) {
    return (
      <section aria-labelledby="unete-title" className="flex flex-col items-start gap-4 rounded-2xl border bg-card p-5 sm:flex-row sm:items-center md:p-6">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-muted text-amber-600 dark:text-brand-yellow">
          <Gift className="size-6" />
        </span>
        <div className="flex-1">
          <h2 id="unete-title" className="text-xl font-extrabold tracking-tight">
            Compra, sube de rango y gana premios
          </h2>
          <p className="text-sm text-muted-foreground">Cada compra te da {COIN} para canjear por cupones, la ruleta y meses gratis. Crear tu cuenta toma un minuto.</p>
        </div>
        <div className="flex gap-2">
          <Button className="h-11 rounded-xl px-5 font-semibold" render={<Link href="/register" />} nativeButton={false}>
            Crear mi cuenta
          </Button>
          <Button
            variant="outline"
            className="h-11 rounded-xl"
            render={<Link href="/recompensas" />}
            nativeButton={false}
          >
            Ver premios
          </Button>
        </div>
      </section>
    );
  }

  // Cliente nuevo: primeros pasos
  if (profile.gastoMes === 0 && profile.historial.length === 0) {
    const done = new Set(["cuenta", ...(profile.checkInHoy || profile.racha > 0 ? ["checkin"] : []), ...(user?.telefonoVerificado ? ["whatsapp"] : [])]);
    const pct = Math.round((done.size / ONBOARDING.length) * 100);
    return (
      <section aria-labelledby="pasos-title" className="rounded-3xl border bg-card p-6 md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="pasos-title" className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
              <Rocket className="size-5 text-brand-strong" />
              Hola, {profile.nombre}. Tus primeros pasos
            </h2>
            <p className="text-sm text-muted-foreground">
              {ONBOARDING_PRIZE ? (
                <>
                  Complétalos en tu primera semana y llévate una <b className="text-foreground">{ONBOARDING_PRIZE}</b>.
                </>
              ) : (
                "Cada paso suma Zcoins a tu cuenta."
              )}
            </p>
          </div>
          <p className="text-sm font-semibold tabular-nums">
            {done.size} de {ONBOARDING.length}
          </p>
        </div>
        <div role="progressbar" aria-label="Avance de tus primeros pasos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
          <div className="bar-fill h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
        </div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {ONBOARDING.map((step, i) => {
            const ok = done.has(step.id);
            return (
              <li key={step.id}>
                <Link
                  href={step.href}
                  className={cn(
                    "flex h-full flex-col rounded-2xl border p-3 transition-colors hover:border-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    ok && "border-brand/40 bg-brand/10"
                  )}
                >
                  <span className={cn("flex size-7 items-center justify-center rounded-full text-xs font-black", ok ? "bg-brand text-brand-ink" : "bg-muted text-muted-foreground")}>
                    {ok ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={cn("mt-2 flex-1 text-sm leading-snug font-semibold", ok && "text-muted-foreground line-through")}>{step.titulo}</span>
                  {step.premio > 0 && <Coins amount={step.premio} signed className="mt-2 text-xs" iconClassName="size-3" />}
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
    );
  }

  const claim = () => {
    const earned = checkIn();
    if (earned > 0) toast.success(`+${formatCoins(earned)} ${COIN}`, `Día ${profile.racha + 1} de tu racha. Vuelve mañana para no perderla.`);
  };
  const rank = progress.actual ?? RANKS[0];

  return (
    <section aria-labelledby="progreso-title" className="grid gap-3 rounded-2xl border bg-card p-4 md:grid-cols-[1.3fr_1fr_1fr] md:p-5">
      <div className="flex min-w-0 items-center gap-4">
        <Link href="/recompensas" aria-label="Ver mi rango" className="shrink-0 rounded-2xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <RankBadge rank={Math.max(0, progress.index)} locked={progress.index < 0} size={72} />
        </Link>
        <div className="min-w-0 flex-1">
        <h2 id="progreso-title" className="text-[13px] font-medium text-muted-foreground">
          Tu progreso · Hola, {profile.nombre}
        </h2>
        <p className="text-xl font-bold tracking-tight">
          {progress.actual ? rank.nombre : "Sin rango"}
        </p>
        <div
          role="progressbar"
          aria-label="Avance al siguiente rango"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.avance * 100)}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="bar-fill h-full rounded-full" style={{ width: `${progress.avance * 100}%`, backgroundColor: (progress.siguiente ?? rank).color }} />
        </div>
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          {progress.siguiente ? (
            <>
              Te faltan <b className="text-foreground">{formatPrice(progress.falta)}</b> para {progress.siguiente.nombre} (+{formatCoins(progress.siguiente.bono)} {COIN})
            </>
          ) : (
            "Estás en el rango más alto de la temporada."
          )}
        </p>
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-xl bg-muted/60 p-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-card text-orange-500">
          <Flame className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="leading-tight font-bold">
            <CountUp value={profile.racha} fromZero className="text-xl tabular-nums" /> {profile.racha === 1 ? "día" : "días"} de racha
          </p>
          {profile.checkInHoy ? (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Check className="size-3.5 text-brand-strong dark:text-brand" />
              Check-in de hoy reclamado
            </p>
          ) : (
            <button
              type="button"
              onClick={claim}
              className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-yellow px-2.5 py-1 text-xs font-bold text-brand-ink hover:bg-brand-yellow/85 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <CalendarCheck className="size-3.5" />
              Reclamar +{checkInReward(profile.racha + 1)}
            </button>
          )}
        </div>
      </div>

      <Link
        href="/recompensas"
        className="group flex items-center justify-between gap-3 rounded-xl bg-muted/60 p-3 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span>
          <Coins amount={profile.zcoins} animated className="text-xl" iconClassName="size-5" />
          <span className="block text-xs text-muted-foreground">Canjéalos por premios</span>
        </span>
        <ArrowRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </Link>
    </section>
  );
}
