"use client";

import { pad2, useTimeLeft } from "@/lib/demo/time";
import { cn } from "@/lib/utils";

/** Cuenta regresiva. `boxes` la muestra en casillas grandes; si no, en una línea compacta. */
export function Countdown({ to, boxes, className }: { to: Date; boxes?: boolean; className?: string }) {
  const left = useTimeLeft(to);
  const parts: [string, string][] = left
    ? [...(left.dias > 0 ? ([[String(left.dias), "días"]] as [string, string][]) : []), [pad2(left.horas), "h"], [pad2(left.minutos), "min"], [pad2(left.segundos), "s"]]
    : [["--", "h"], ["--", "min"], ["--", "s"]];
  const label = left ? `Termina en ${left.dias > 0 ? `${left.dias} días, ` : ""}${left.horas} horas y ${left.minutos} minutos` : "Calculando tiempo restante";

  if (!boxes) {
    return (
      <span role="timer" aria-label={label} className={cn("font-mono font-bold tabular-nums", className)}>
        {left && left.dias > 0 ? `${left.dias} d ` : ""}
        {parts.slice(left && left.dias > 0 ? 1 : 0).map(([v]) => v).join(":")}
      </span>
    );
  }
  return (
    <span role="timer" aria-label={label} className={cn("inline-flex items-start gap-1.5", className)}>
      {parts.map(([value, unit]) => (
        <span key={unit} aria-hidden className="flex min-w-11 flex-col items-center rounded-lg bg-black/35 px-2 py-1.5">
          <span className="font-mono text-xl leading-none font-black tabular-nums">{value}</span>
          <span className="mt-0.5 text-[10px] font-semibold tracking-wide uppercase opacity-70">{unit}</span>
        </span>
      ))}
    </span>
  );
}
