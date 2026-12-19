"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ROULETTE_PRIZES, type Prize } from "@/lib/demo/games-data";

const SIZE = 280;
const R = SIZE / 2;
const STEP = 360 / ROULETTE_PRIZES.length;

const point = (angle: number, radius: number) => {
  const rad = ((angle - 90) * Math.PI) / 180;
  return [R + radius * Math.cos(rad), R + radius * Math.sin(rad)] as const;
};

/** Ruleta: gira hasta dejar el premio (ya decidido) bajo la flecha de arriba. */
export function Roulette({ prize, onReveal }: { prize: Prize; onReveal: () => void }) {
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const done = useRef(false);
  const index = ROULETTE_PRIZES.findIndex((p) => p.id === prize.id);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onReveal();
  };

  const spin = () => {
    if (spinning) return;
    setSpinning(true);
    // 6 vueltas completas y se detiene con el centro del premio arriba
    setAngle(360 * 6 - (index * STEP + STEP / 2));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Respaldo por si el navegador no avisa el fin de la transición
    setTimeout(finish, reduced ? 300 : 5200);
  };

  // Al desmontar se anula el aviso pendiente. Se rearma al montar: en desarrollo React monta dos veces.
  useEffect(() => {
    done.current = false;
    return () => {
      done.current = true;
    };
  }, []);

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        <span aria-hidden className="absolute -top-1 left-1/2 z-10 -translate-x-1/2 border-x-[11px] border-t-[20px] border-x-transparent border-t-brand-yellow drop-shadow" />
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label="Ruleta de premios"
          className="size-full rounded-full shadow-xl ring-4 ring-brand-yellow motion-reduce:!transition-none"
          style={{ transform: `rotate(${angle}deg)`, transition: spinning ? "transform 4.8s cubic-bezier(0.12, 0.75, 0.1, 1)" : "none" }}
          onTransitionEnd={finish}
        >
          {ROULETTE_PRIZES.map((p, i) => {
            const [x1, y1] = point(i * STEP, R);
            const [x2, y2] = point((i + 1) * STEP, R);
            const [tx, ty] = point(i * STEP + STEP / 2, R * 0.66);
            return (
              <g key={p.id}>
                <path d={`M${R} ${R} L${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2} Z`} fill={p.color} stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1.5" />
                <text
                  x={tx}
                  y={ty}
                  fill="#ffffff"
                  fontSize={p.etiqueta.length > 7 ? 11 : 15}
                  fontWeight="800"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  transform={`rotate(${i * STEP + STEP / 2} ${tx} ${ty})`}
                >
                  {p.etiqueta}
                </text>
              </g>
            );
          })}
          <circle cx={R} cy={R} r="26" fill="#071512" stroke="#ffd000" strokeWidth="4" />
          <path d={`M${R - 9} ${R - 9}h18v4.4l-11 9.2h11V${R + 9}h-18v-4.4l11-9.2h-11z`} fill="#05c48a" />
        </svg>
      </div>
      <Button className="mt-5 h-11 w-full rounded-xl bg-brand-yellow font-bold text-brand-ink hover:bg-brand-yellow/85" disabled={spinning} onClick={spin}>
        {spinning ? "Girando…" : "Girar la ruleta"}
      </Button>
    </div>
  );
}
