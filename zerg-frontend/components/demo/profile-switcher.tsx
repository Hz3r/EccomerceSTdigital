"use client";

import { FlaskConical } from "lucide-react";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { USE_MOCKS } from "@/lib/api";

/** Selector flotante de la etapa visual: cambia el cliente de ejemplo con el que se ven las pantallas nuevas. */
export function DemoProfileSwitcher() {
  const { profile, profiles, setProfile } = useDemoRewards();
  // Con backend se ve la cuenta real: no hay perfil de ejemplo que elegir
  if (!USE_MOCKS) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-brand-yellow/60 bg-background/95 py-1.5 pr-2 pl-3 text-xs shadow-lg backdrop-blur">
      <FlaskConical className="size-3.5 shrink-0 text-brand-yellow" />
      <label htmlFor="demo-perfil" className="font-semibold whitespace-nowrap">
        Demo · ver como
      </label>
      <select
        id="demo-perfil"
        value={profile.id}
        onChange={(e) => setProfile(e.target.value)}
        className="h-7 rounded-full border border-input bg-background px-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {p.etiqueta}
          </option>
        ))}
      </select>
    </div>
  );
}
