"use client";

import { useEffect, useState } from "react";

export interface TimeLeft {
  total: number;
  dias: number;
  horas: number;
  minutos: number;
  segundos: number;
}

/** Tiempo que falta para `target`, actualizado cada segundo. null hasta montar (evita diferencias con el servidor). */
export function useTimeLeft(target: Date): TimeLeft | null {
  const [left, setLeft] = useState<number | null>(null);
  // Se compara el instante, no el objeto: una fecha nueva con la misma hora no reinicia el contador
  const end = target.getTime();
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, end - Date.now()));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [end]);
  if (left === null) return null;
  const s = Math.floor(left / 1000);
  return { total: left, dias: Math.floor(s / 86400), horas: Math.floor((s % 86400) / 3600), minutos: Math.floor((s % 3600) / 60), segundos: s % 60 };
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
