"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROULETTE_PRIZES, type Prize } from "@/lib/demo/games-data";
import { lower, useQuality, type Quality } from "@/lib/perf";
import { playBigWin, playSpinStart, playTick, playWin, unlockSound, useSound } from "@/lib/sfx";
import { cn } from "@/lib/utils";

// Ruleta de premios. El premio llega decidido; aquí solo se anima el giro hasta él.
// La animación va por requestAnimationFrame (no por CSS) para poder sonar un "tic" y mover la flecha
// cada vez que pasa una clavija, y para medir los cuadros por segundo y bajar efectos si el equipo no da.

const SIZE = 320;
const C = SIZE / 2;
const R_RIM = 156; // aro exterior con luces
const R_WHEEL = 138; // disco con los premios
const N = ROULETTE_PRIZES.length;
const STEP = 360 / N;
const BULBS = 24;

const SPIN: Record<Quality, { ms: number; turns: number; confetti: number }> = {
  alta: { ms: 6200, turns: 7, confetti: 140 },
  media: { ms: 5200, turns: 6, confetti: 60 },
  baja: { ms: 900, turns: 1, confetti: 0 },
};

const polar = (angle: number, radius: number) => {
  const rad = ((angle - 90) * Math.PI) / 180;
  return [C + radius * Math.cos(rad), C + radius * Math.sin(rad)] as const;
};
// Arranca rápido y frena largo, como una ruleta real
const ease = (t: number) => 1 - Math.pow(1 - t, 4);

export function Roulette({ prize, onReveal }: { prize: Prize; onReveal: () => void }) {
  const detected = useQuality();
  const [quality, setQuality] = useState<Quality | null>(null);
  const q = quality ?? detected;
  const [phase, setPhase] = useState<"idle" | "spinning" | "landed">("idle");
  const [sound, setSound] = useSound();
  const wheelRef = useRef<SVGGElement>(null);
  const pointerRef = useRef<HTMLSpanElement>(null);
  const frame = useRef(0);
  const alive = useRef(true);
  const index = ROULETTE_PRIZES.findIndex((p) => p.id === prize.id);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      cancelAnimationFrame(frame.current);
    };
  }, []);

  // Ángulo final: el centro del premio bajo la flecha, con un pequeño desvío para que no caiga siempre igual
  const target = useMemo(() => {
    const jitter = ((index * 37) % 21) / 20 - 0.5; // estable por premio (sin Math.random en el render)
    return -(index * STEP + STEP / 2) + jitter * STEP * 0.5;
  }, [index]);

  const spin = () => {
    if (phase !== "idle") return;
    unlockSound();
    playSpinStart();
    setPhase("spinning");

    let mode = q;
    const plan = SPIN[mode];
    const total = 360 * plan.turns + target;
    const startedAt = performance.now();
    let last = startedAt;
    let lastSlot = 0;
    let lastTickAt = 0;
    const samples: number[] = [];

    const step = (now: number) => {
      if (!alive.current) return;
      const t = Math.min(1, (now - startedAt) / plan.ms);
      const angle = total * ease(t);
      if (wheelRef.current) wheelRef.current.style.transform = `rotate(${angle}deg)`;

      // Cada clavija que cruza la flecha: tic y pequeño rebote
      const slot = Math.floor(angle / STEP);
      if (slot !== lastSlot) {
        lastSlot = slot;
        if (now - lastTickAt > 38) {
          lastTickAt = now;
          playTick(1 - t);
          if (mode !== "baja") pointerRef.current?.animate([{ transform: "translateX(-50%) rotate(0deg)" }, { transform: "translateX(-50%) rotate(-16deg)" }, { transform: "translateX(-50%) rotate(0deg)" }], { duration: 110, easing: "ease-out" });
        }
      }

      // Rendimiento: si los primeros cuadros van lentos, se apagan luces y brillos para el resto del giro
      if (samples.length < 24) {
        samples.push(now - last);
        if (samples.length === 24 && mode !== "baja") {
          const sorted = [...samples].sort((a, b) => a - b);
          if (sorted[12] > 26) {
            mode = lower(mode);
            setQuality(mode);
          }
        }
      }
      last = now;

      if (t < 1) {
        frame.current = requestAnimationFrame(step);
        return;
      }
      setPhase("landed");
      (prize.mayor ? playBigWin : playWin)();
      const pieces = SPIN[mode].confetti;
      if (pieces > 0) {
        void confetti({ particleCount: prize.mayor ? pieces * 1.6 : pieces, spread: prize.mayor ? 100 : 70, startVelocity: 38, origin: { y: 0.55 }, colors: ["#05c48a", "#ffd000", "#01f1c4", "#ffffff", prize.color], disableForReducedMotion: true, zIndex: 100 });
      }
      // Un momento con el premio iluminado antes de pasar al resultado
      setTimeout(() => alive.current && onReveal(), mode === "baja" ? 350 : 1100);
    };
    frame.current = requestAnimationFrame(step);
  };

  const fancy = q === "alta";

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[320px]" style={{ aspectRatio: "1 / 1" }}>
        {fancy && <span aria-hidden className="absolute inset-4 rounded-full bg-brand/40 blur-2xl" />}

        {/* Flecha */}
        <span ref={pointerRef} aria-hidden className="absolute -top-1 left-1/2 z-20 origin-[50%_20%] -translate-x-1/2">
          <svg width="34" height="44" viewBox="0 0 34 44">
            <path d="M17 43 L3 14 A15 15 0 1 1 31 14 Z" fill="#ffd000" stroke="#7a5b00" strokeWidth="2" />
            <circle cx="17" cy="13" r="5" fill="#071512" />
          </svg>
        </span>

        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Ruleta de premios con ${N} casillas`} className="relative size-full">
          <defs>
            <radialGradient id="rl-rim" cx="50%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#fff2a8" />
              <stop offset="55%" stopColor="#ffd000" />
              <stop offset="100%" stopColor="#9a6c00" />
            </radialGradient>
            <radialGradient id="rl-shade" cx="50%" cy="50%" r="50%">
              <stop offset="55%" stopColor="#000" stopOpacity="0" />
              <stop offset="100%" stopColor="#000" stopOpacity="0.38" />
            </radialGradient>
            <radialGradient id="rl-gloss" cx="50%" cy="18%" r="62%">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.28" />
              <stop offset="60%" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="rl-hub" cx="50%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#1c3a33" />
              <stop offset="100%" stopColor="#071512" />
            </radialGradient>
          </defs>

          {/* Aro con luces */}
          <circle cx={C} cy={C} r={R_RIM} fill="url(#rl-rim)" />
          <circle cx={C} cy={C} r={R_RIM - 14} fill="#071512" />
          {Array.from({ length: BULBS }, (_, i) => {
            const [x, y] = polar((360 / BULBS) * i, R_RIM - 7);
            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r="3.6"
                className={cn(phase !== "landed" && q !== "baja" && "roulette-bulb", phase === "landed" && q !== "baja" && "roulette-bulb-win")}
                style={{ animationDelay: `${(i % 2) * 0.45}s`, fill: i % 2 ? "#ffffff" : "#fff2a8" }}
              />
            );
          })}

          {/* Disco: es lo único que gira */}
          <g ref={wheelRef} style={{ transformOrigin: `${C}px ${C}px`, willChange: phase === "spinning" ? "transform" : undefined }}>
            {ROULETTE_PRIZES.map((p, i) => {
              const [x1, y1] = polar(i * STEP, R_WHEEL);
              const [x2, y2] = polar((i + 1) * STEP, R_WHEEL);
              const mid = i * STEP + STEP / 2;
              const [tx, ty] = polar(mid, R_WHEEL * 0.7);
              const [sx, sy] = polar(mid, R_WHEEL * 0.5);
              return (
                <g key={p.id}>
                  <path d={`M${C} ${C} L${x1} ${y1} A${R_WHEEL} ${R_WHEEL} 0 0 1 ${x2} ${y2} Z`} fill={p.color} />
                  {i % 2 === 0 && <path d={`M${C} ${C} L${x1} ${y1} A${R_WHEEL} ${R_WHEEL} 0 0 1 ${x2} ${y2} Z`} fill="#fff" opacity="0.07" />}
                  <text x={tx} y={ty} fill="#fff" fontSize={p.etiqueta.length > 6 ? 15 : 19} fontWeight="900" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${mid} ${tx} ${ty})`} style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,0.35)", strokeWidth: 3 }}>
                    {p.etiqueta}
                  </text>
                  {p.sub && (
                    <text x={sx} y={sy} fill="#fff" fillOpacity="0.85" fontSize="10" fontWeight="700" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${mid} ${sx} ${sy})`} style={{ letterSpacing: "0.06em", textTransform: "uppercase" }}>
                      {p.sub}
                    </text>
                  )}
                  {p.mayor && (
                    <path
                      transform={`translate(${polar(mid, R_WHEEL * 0.9)[0]} ${polar(mid, R_WHEEL * 0.9)[1]}) rotate(${mid})`}
                      d="M0 -6 L1.8 -1.9 L6 -1.9 L2.6 0.9 L3.8 5.2 L0 2.7 L-3.8 5.2 L-2.6 0.9 L-6 -1.9 L-1.8 -1.9 Z"
                      fill="#ffd000"
                    />
                  )}
                </g>
              );
            })}
            {/* Divisiones y clavijas */}
            {ROULETTE_PRIZES.map((p, i) => {
              const [x, y] = polar(i * STEP, R_WHEEL);
              const [px, py] = polar(i * STEP, R_WHEEL - 5);
              return (
                <g key={`d-${p.id}`}>
                  <line x1={C} y1={C} x2={x} y2={y} stroke="#ffe680" strokeOpacity="0.55" strokeWidth="1.5" />
                  <circle cx={px} cy={py} r="4" fill="#ffd000" stroke="#7a5b00" strokeWidth="1" />
                </g>
              );
            })}
            <circle cx={C} cy={C} r={R_WHEEL} fill="url(#rl-shade)" />
          </g>

          {/* Premio iluminado al detenerse (queda arriba, bajo la flecha) */}
          {phase === "landed" && (
            <path
              d={`M${C} ${C} L${polar(-STEP / 2, R_WHEEL)[0]} ${polar(-STEP / 2, R_WHEEL)[1]} A${R_WHEEL} ${R_WHEEL} 0 0 1 ${polar(STEP / 2, R_WHEEL)[0]} ${polar(STEP / 2, R_WHEEL)[1]} Z`}
              fill="#fff"
              className={q === "baja" ? "opacity-25" : "roulette-flash"}
            />
          )}

          {/* Brillo fijo y eje */}
          <circle cx={C} cy={C} r={R_WHEEL} fill="url(#rl-gloss)" pointerEvents="none" />
          <circle cx={C} cy={C} r="34" fill="url(#rl-rim)" />
          <circle cx={C} cy={C} r="27" fill="url(#rl-hub)" />
          <path d={`M${C - 11} ${C - 11}h22v5.4l-13.4 11.2h13.4V${C + 11}h-22v-5.4l13.4-11.2h-13.4z`} fill="#05c48a" />
        </svg>
      </div>

      <div className="mt-5 flex w-full items-center gap-2">
        <Button className="h-12 flex-1 rounded-xl bg-brand-yellow text-base font-black text-brand-ink hover:bg-brand-yellow/85" disabled={phase !== "idle"} onClick={spin}>
          {phase === "idle" ? "Girar la ruleta" : phase === "spinning" ? "Girando…" : "¡Se detuvo!"}
        </Button>
        <Button type="button" variant="outline" size="icon-lg" className="size-12 rounded-xl" aria-pressed={sound} aria-label={sound ? "Quitar el sonido" : "Activar el sonido"} onClick={() => setSound(!sound)}>
          {sound ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
        </Button>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {phase === "landed" ? `La ruleta se detuvo en ${prize.nombre}` : ""}
      </p>
    </div>
  );
}
