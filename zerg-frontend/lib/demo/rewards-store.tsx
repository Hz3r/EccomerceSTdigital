"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEMO_PROFILES, checkInReward, type DemoProfile, type HistoryEntry, type Reward } from "./rewards-data";
import { DEMO_SUBSCRIPTIONS, type DemoSubscription } from "./subscriptions-data";

// Estado de demostración de recompensas: el perfil elegido y lo que el visitante "hace" (check-in, canjes).
// Vive solo en este navegador; al cambiar de perfil o recargar vuelve a los datos de ejemplo.

const KEY = "zerg:demo-perfil";

interface DemoRewards {
  profile: DemoProfile;
  profiles: DemoProfile[];
  setProfile: (id: string) => void;
  /** Reclama el check-in de hoy. Devuelve los Zcoins ganados (0 si ya estaba reclamado). */
  checkIn: () => number;
  /** Canjea una recompensa. Devuelve false si no alcanza el saldo. */
  redeem: (reward: Reward, resultado?: string) => boolean;
  /** Suma Zcoins por un premio (ruleta, caja…). */
  grant: (puntos: number, titulo: string, detalle: string) => void;
  /** Suscripciones del perfil elegido. */
  subscriptions: DemoSubscription[];
  /** Renueva una suscripción: nuevo plan, nuevos días restantes y los Zcoins que da. */
  renewSubscription: (id: string, change: { planIndex: number; diasRestantes: number; zcoins: number; titulo: string }) => void;
}

const Context = createContext<DemoRewards | null>(null);

const entry = (data: Omit<HistoryEntry, "id" | "fecha">): HistoryEntry => ({ ...data, id: `demo-${Date.now()}-${Math.round(Math.random() * 1e6)}`, fecha: new Date().toISOString() });

export function DemoRewardsProvider({ children }: { children: React.ReactNode }) {
  const [profileId, setProfileId] = useState("activo");
  const [state, setState] = useState<Record<string, DemoProfile>>(() => Object.fromEntries(DEMO_PROFILES.map((p) => [p.id, p])));

  // El perfil elegido se recuerda entre páginas (se lee tras montar para no romper la hidratación)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = localStorage.getItem(KEY);
        if (saved && DEMO_PROFILES.some((p) => p.id === saved)) setProfileId(saved);
      } catch {
        // sin almacenamiento: se queda el perfil por defecto
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const [subs, setSubs] = useState<Record<string, DemoSubscription[]>>(DEMO_SUBSCRIPTIONS);
  const profile = state[profileId] ?? DEMO_PROFILES[0];
  const subscriptions = useMemo(() => subs[profileId] ?? [], [subs, profileId]);

  const update = useCallback(
    (change: (current: DemoProfile) => DemoProfile) => setState((all) => ({ ...all, [profileId]: change(all[profileId] ?? DEMO_PROFILES[0]) })),
    [profileId]
  );

  const setProfile = useCallback((id: string) => {
    setProfileId(id);
    // Cambiar de perfil lo devuelve a su estado de ejemplo
    setState((all) => ({ ...all, [id]: DEMO_PROFILES.find((p) => p.id === id) ?? all[id] }));
    setSubs((all) => ({ ...all, [id]: DEMO_SUBSCRIPTIONS[id] ?? [] }));
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // sin almacenamiento
    }
  }, []);

  const checkIn = useCallback(() => {
    if (!profile.nombre || profile.checkInHoy) return 0;
    const dia = profile.racha + 1;
    const puntos = checkInReward(dia);
    update((p) => ({
      ...p,
      racha: dia,
      checkInHoy: true,
      zcoins: p.zcoins + puntos,
      historial: [entry({ tipo: "ganado", titulo: `Check-in · día ${dia}`, detalle: "Racha diaria", puntos }), ...p.historial],
    }));
    return puntos;
  }, [profile, update]);

  const redeem = useCallback(
    (reward: Reward, resultado?: string) => {
      if (!profile.nombre || profile.zcoins < reward.costo) return false;
      update((p) => ({
        ...p,
        zcoins: p.zcoins - reward.costo,
        historial: [entry({ tipo: "canje", titulo: reward.nombre, detalle: resultado ?? reward.detalle, puntos: -reward.costo }), ...p.historial],
      }));
      return true;
    },
    [profile, update]
  );

  const grant = useCallback(
    (puntos: number, titulo: string, detalle: string) =>
      update((p) => ({ ...p, zcoins: p.zcoins + puntos, historial: [entry({ tipo: "ganado", titulo, detalle, puntos }), ...p.historial] })),
    [update]
  );

  const renewSubscription = useCallback<DemoRewards["renewSubscription"]>(
    (id, change) => {
      setSubs((all) => ({
        ...all,
        [profileId]: (all[profileId] ?? []).map((sub) =>
          sub.id === id ? { ...sub, planIndex: change.planIndex, diasRestantes: change.diasRestantes, racha: sub.diasRestantes >= 0 ? sub.racha + 1 : 1 } : sub
        ),
      }));
      if (change.zcoins > 0) grant(change.zcoins, change.titulo, "Renovación");
    },
    [profileId, grant]
  );

  const value = useMemo(
    () => ({ profile, profiles: DEMO_PROFILES, setProfile, checkIn, redeem, grant, subscriptions, renewSubscription }),
    [profile, setProfile, checkIn, redeem, grant, subscriptions, renewSubscription]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useDemoRewards() {
  const value = useContext(Context);
  if (!value) throw new Error("useDemoRewards debe usarse dentro de DemoRewardsProvider");
  return value;
}
