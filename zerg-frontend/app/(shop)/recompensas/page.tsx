"use client";

import { Clock, Info } from "lucide-react";
import { SeasonHero } from "@/components/rewards/season-hero";
import { RewardShop } from "@/components/rewards/reward-shop";
import { MissionsPanel } from "@/components/rewards/missions-panel";
import { RewardsHistory } from "@/components/rewards/rewards-history";
import { BadgesGrid, SeasonRanking, TenureGifts } from "@/components/community/community-sections";
import { COIN, currentSeason } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";

const RULES = [
  { title: "Compra y sube de rango", text: "Cada temporada dura un mes. Mientras más compras en el mes, más alto llegas en la torre, y cada rango te regala Zcoins." },
  { title: "Gana Zcoins todos los días", text: "Reclama tu check-in diario, completa misiones y mantén tu racha. También ganas Zcoins con cada compra." },
  { title: "Canjea por premios", text: "Usa tus Zcoins en sorteos, cajas sorpresa, la ruleta, cupones y meses gratis de tus servicios." },
  { title: "Nueva temporada, nueva torre", text: "El rango se reinicia el día 1 de cada mes. Tus Zcoins no se pierden: se quedan contigo." },
];

// Centro de recompensas: temporada del mes, tienda de canjes, misiones e historial.
export default function RewardsPage() {
  const { profile } = useDemoRewards();
  const season = currentSeason();

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-6 md:py-12">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Temporada de {season.mes}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-4" />
            <span>
              <span className="capitalize">{season.mes}</span> {season.anio} · {season.diasRestantes === 1 ? "queda 1 día" : `quedan ${season.diasRestantes} días`}
              {profile.nombre && <> · Hola, {profile.nombre}</>}
            </span>
          </p>
        </div>
        <a href="#como-funciona" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-strong hover:underline">
          <Info className="size-4" />
          Cómo funciona
        </a>
      </header>

      <div className="mt-6">
        <SeasonHero profile={profile} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_340px]">
        <RewardShop />
        <MissionsPanel />
      </div>

      <div className="mt-12 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <SeasonRanking />
        <BadgesGrid />
      </div>
      <div className="mt-4">
        <TenureGifts />
      </div>

      <div className="mt-12">
        <RewardsHistory />
      </div>

      <section id="como-funciona" aria-labelledby="reglas-title" className="mt-12 scroll-mt-36 rounded-3xl border bg-card p-6 md:p-8">
        <h2 id="reglas-title" className="text-2xl font-extrabold tracking-tight">
          Cómo funciona
        </h2>
        <ol className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {RULES.map((rule, i) => (
            <li key={rule.title}>
              <span className="flex size-8 items-center justify-center rounded-lg bg-surface-ink text-sm font-black text-brand">{i + 1}</span>
              <p className="mt-3 font-semibold">{rule.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{rule.text.replaceAll("Zcoins", COIN)}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
