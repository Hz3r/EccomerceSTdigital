"use client";

import { useState } from "react";
import { Coins } from "@/components/rewards/coin";
import { COIN } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "canje", label: "Canjes", empty: "Todavía no canjeaste nada esta temporada." },
  { id: "ganado", label: `${COIN} ganados`, empty: "Todavía no ganaste Zcoins este mes. Compra o reclama tu check-in." },
] as const;

const when = (iso: string) => new Date(iso).toLocaleDateString("es-PE", { day: "numeric", month: "short" });

// Historial de la temporada: lo canjeado y lo ganado.
export function RewardsHistory() {
  const { profile } = useDemoRewards();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("canje");
  const active = TABS.find((t) => t.id === tab)!;
  const rows = profile.historial.filter((h) => h.tipo === tab);

  return (
    <section aria-labelledby="historial-title">
      <h2 id="historial-title" className="text-2xl font-extrabold tracking-tight">
        Historial
      </h2>
      <p className="text-sm text-muted-foreground">Tus canjes y los {COIN} que ganaste.</p>

      <div role="tablist" aria-label="Historial" className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-xl px-3 py-2 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              tab === t.id ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{profile.nombre ? active.empty : "Inicia sesión para ver tu historial."}</p>
      ) : (
        <ul className="mt-3 divide-y rounded-2xl border bg-card">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{row.titulo}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {row.detalle} · {when(row.fecha)}
                </p>
              </div>
              <Coins amount={row.puntos} signed className={cn("shrink-0 text-sm", row.puntos > 0 ? "text-brand-strong" : "text-muted-foreground")} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
