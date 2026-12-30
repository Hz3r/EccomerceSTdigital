"use client";

import { useLayoutEffect, useRef } from "react";
import { detectQuality } from "@/lib/perf";

/**
 * Número que cuenta hasta su valor cuando cambia (p. ej. al ganar Zcoins).
 * Escribe el texto directamente, sin volver a pintar el componente en cada cuadro.
 * En equipos lentos o con "reducir movimiento" muestra el valor final de una vez.
 */
export function CountUp({
  value,
  format = String,
  fromZero = false,
  className,
}: {
  value: number;
  format?: (value: number) => string;
  /** Cuenta desde 0 la primera vez que aparece, no solo en los cambios. */
  fromZero?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  const formatRef = useRef(format);

  useLayoutEffect(() => {
    formatRef.current = format;
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current ?? (fromZero ? 0 : value);
    shown.current = value;
    if (from === value || detectQuality() === "baja") return;

    const duration = Math.min(900, 350 + Math.abs(value - from) * 2);
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      el.textContent = formatRef.current(Math.round(from + (value - from) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    el.textContent = formatRef.current(from);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = formatRef.current(value);
    };
  }, [value, fromZero]);

  return (
    <span ref={ref} className={className}>
      {format(value)}
    </span>
  );
}
