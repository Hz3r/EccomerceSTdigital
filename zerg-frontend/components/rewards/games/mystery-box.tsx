"use client";

import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Button } from "@/components/ui/button";
import type { Prize } from "@/lib/demo/games-data";
import { useQuality } from "@/lib/perf";
import { playPop, playRattle, unlockSound } from "@/lib/sfx";
import { cn } from "@/lib/utils";

type Stage = "idle" | "shaking" | "open";

// Tiempos según el equipo: en los lentos (o con "reducir movimiento") se abre casi al instante.
const TIMING = {
  alta: { shake: 800, show: 1300, confetti: 90 },
  media: { shake: 700, show: 1100, confetti: 40 },
  baja: { shake: 0, show: 350, confetti: 0 },
} as const;

/**
 * Caja sorpresa: se agita, la tapa salta, sale luz y el premio sube desde dentro.
 * El premio ya está decidido; aquí solo se revela. Todo se mueve con transform y opacity.
 */
export function MysteryBox({ from, to, prize, onReveal }: { from: string; to: string; prize: Prize | null; onReveal: () => void }) {
  const quality = useQuality();
  const [stage, setStage] = useState<Stage>("idle");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const boxRef = useRef<HTMLButtonElement>(null);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const open = () => {
    if (stage !== "idle") return;
    unlockSound();
    const t = TIMING[quality];
    const pop = () => {
      setStage("open");
      playPop();
      if (t.confetti > 0 && boxRef.current) {
        const r = boxRef.current.getBoundingClientRect();
        void confetti({
          particleCount: t.confetti,
          spread: 75,
          startVelocity: 34,
          origin: { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height * 0.35) / window.innerHeight },
          colors: [from, to, "#ffd000", "#ffffff"],
          disableForReducedMotion: true,
          zIndex: 100,
        });
      }
      timers.current.push(setTimeout(onReveal, t.show));
    };
    if (t.shake === 0) return pop();
    setStage("shaking");
    playRattle();
    timers.current.push(setTimeout(pop, t.shake));
  };

  const animated = quality !== "baja";
  const opened = stage === "open";
  const ease = animated ? "transform 620ms cubic-bezier(0.2, 0.9, 0.3, 1.25), opacity 400ms ease-out" : "none";
  const ribbon = "absolute inset-y-0 left-1/2 w-7 -translate-x-1/2 bg-brand-yellow";

  return (
    <div className="flex flex-col items-center">
      <button
        ref={boxRef}
        type="button"
        onClick={open}
        disabled={stage !== "idle"}
        aria-label="Abrir la caja"
        className="group relative h-56 w-60 rounded-3xl focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none"
      >
        {/* Resplandor de fondo: crece cuando la caja se abre */}
        <span
          aria-hidden
          className="absolute inset-x-6 top-4 bottom-2 rounded-full blur-2xl"
          style={{ backgroundColor: to, opacity: opened ? 0.55 : 0.28, transform: opened ? "scale(1.15)" : "scale(1)", transition: ease }}
        />

        <span
          aria-hidden
          className={cn("absolute inset-0", stage === "shaking" && "animate-box-shake", stage === "idle" && animated && "rank-float group-hover:[animation-play-state:paused]")}
        >
          {/* Luz que sale de dentro */}
          <span
            className="absolute bottom-24 left-1/2 h-32 w-36 origin-bottom rounded-t-full bg-gradient-to-t from-brand-yellow/90 via-brand-yellow/35 to-transparent"
            style={{ opacity: opened ? 1 : 0, transform: `translateX(-50%) scaleY(${opened ? 1 : 0.2})`, transition: ease }}
          />

          {/* El premio sube desde la caja */}
          {prize && (
            <span
              className="absolute bottom-24 left-1/2 flex min-w-24 items-center justify-center rounded-2xl px-4 py-2.5 text-lg font-black whitespace-nowrap text-white shadow-xl ring-2 ring-white/60"
              style={{
                backgroundColor: prize.color,
                opacity: opened ? 1 : 0,
                transform: opened ? "translate(-50%, -52px) scale(1)" : "translate(-50%, 34px) scale(0.5)",
                transition: animated ? "transform 700ms cubic-bezier(0.2, 0.9, 0.3, 1.3) 120ms, opacity 300ms ease-out 120ms" : "none",
              }}
            >
              {prize.etiqueta}
            </span>
          )}

          {/* Cuerpo de la caja */}
          <span
            className="absolute bottom-3 left-1/2 h-28 w-44 -translate-x-1/2 overflow-hidden rounded-t-md rounded-b-2xl shadow-[0_18px_30px_-12px_rgba(0,0,0,0.55)]"
            style={{ backgroundImage: `linear-gradient(160deg, ${to}, ${from})` }}
          >
            <span className="absolute inset-0 bg-checker opacity-20" />
            <span className={ribbon} />
            <span className="absolute inset-x-0 top-0 h-3 bg-black/25" />
          </span>

          {/* Tapa con lazo: salta y se ladea al abrir */}
          <span
            className="absolute bottom-[7.25rem] left-1/2 h-11 w-48"
            style={{
              opacity: opened ? 0.95 : 1,
              transform: opened ? "translate(-76%, -40px) rotate(-20deg)" : "translate(-50%, 0) rotate(0deg)",
              transition: ease,
            }}
          >
            <span className="absolute inset-0 overflow-hidden rounded-xl shadow-md" style={{ backgroundImage: `linear-gradient(160deg, ${to}, ${from})`, filter: "brightness(1.12)" }}>
              <span className="absolute inset-0 bg-checker opacity-20" />
              <span className={ribbon} />
            </span>
            <span className="absolute -top-4 left-1/2 size-6 -translate-x-[115%] rotate-45 rounded-md bg-brand-yellow shadow" />
            <span className="absolute -top-4 left-1/2 size-6 translate-x-[15%] rotate-45 rounded-md bg-brand-yellow shadow" />
            <span className="absolute -top-2 left-1/2 size-4 -translate-x-1/2 rounded-full bg-[#e6b800]" />
          </span>
        </span>
      </button>
      <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
        {opened ? "¡Se abrió!" : stage === "shaking" ? "Algo suena dentro…" : "Toca la caja para abrirla."}
      </p>
      <Button className="mt-4 h-11 w-full rounded-xl bg-brand-yellow font-bold text-brand-ink hover:bg-brand-yellow/85" disabled={stage !== "idle"} onClick={open}>
        {stage === "idle" ? "Abrir la caja" : "Abriendo…"}
      </Button>
    </div>
  );
}
