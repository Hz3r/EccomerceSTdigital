"use client";

import { useEffect, useState } from "react";

/**
 * Cuánta animación aguanta este dispositivo:
 * - "alta": luces, brillos y confeti completos;
 * - "media": animación completa con menos efectos (equipos modestos);
 * - "baja": giro corto y sin adornos (equipos lentos, ahorro de datos o "reducir movimiento").
 */
export type Quality = "alta" | "media" | "baja";

type Nav = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };

export function detectQuality(): Quality {
  if (typeof window === "undefined") return "media";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "baja";
  const nav = navigator as Nav;
  const cores = nav.hardwareConcurrency ?? 8;
  const memory = nav.deviceMemory ?? 8;
  if (nav.connection?.saveData || cores <= 2 || memory <= 2) return "baja";
  if (cores <= 4 || memory <= 4) return "media";
  return "alta";
}

/** Calidad detectada tras montar ("media" en el servidor, para no romper la hidratación). */
export function useQuality() {
  const [quality, setQuality] = useState<Quality>("media");
  useEffect(() => {
    const timer = setTimeout(() => setQuality(detectQuality()), 0);
    return () => clearTimeout(timer);
  }, []);
  return quality;
}

export const lower = (quality: Quality): Quality => (quality === "alta" ? "media" : "baja");
