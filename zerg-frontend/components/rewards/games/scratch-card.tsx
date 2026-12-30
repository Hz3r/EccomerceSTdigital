"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Prize } from "@/lib/demo/games-data";
import { useQuality } from "@/lib/perf";
import { playScratch, unlockSound } from "@/lib/sfx";
import { cn } from "@/lib/utils";

// Medidas lógicas de la capa; el lienzo real se multiplica por la densidad de la pantalla (hasta 2×).
const W = 336;
const H = 150;
const BRUSH = 34;
const REVEAL_AT = 0.55;

/** Pinta la capa metálica: degradado, rayas finas y el texto. */
function paintFoil(ctx: CanvasRenderingContext2D) {
  const gradient = ctx.createLinearGradient(0, 0, W, H);
  gradient.addColorStop(0, "#8f9aa6");
  gradient.addColorStop(0.35, "#e8edf2");
  gradient.addColorStop(0.6, "#aab4bf");
  gradient.addColorStop(1, "#7f8a96");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 1;
  for (let x = -H; x < W; x += 9) {
    ctx.beginPath();
    ctx.moveTo(x, H);
    ctx.lineTo(x + H, 0);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(7, 21, 18, 0.5)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 22px system-ui, sans-serif";
  ctx.fillText("RASPA AQUÍ", W / 2, H / 2 - 8);
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.fillText("con el dedo o el mouse", W / 2, H / 2 + 14);
}

/**
 * Raspa y gana: una capa metálica que se borra con un trazo continuo y deja ver las tres casillas.
 * El resultado ya está decidido; raspar solo lo revela.
 */
export function ScratchCard({ cells, onReveal }: { cells: Prize[]; onReveal: () => void }) {
  const quality = useQuality();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const moves = useRef(0);
  const lastSound = useRef(0);
  const barRef = useRef<HTMLSpanElement>(null);
  const [revealed, setRevealed] = useState(false);
  const win = cells.length > 0 && cells.every((c) => c.id === cells[0].id);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintFoil(ctx);
  }, []);

  const reveal = useCallback(() => {
    if (revealed) return;
    setRevealed(true);
    if (barRef.current) barRef.current.style.transform = "scaleX(1)";
    // Deja ver las casillas un instante antes del resultado
    setTimeout(onReveal, quality === "baja" ? 500 : 1100);
  }, [revealed, onReveal, quality]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  const scratch = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !ctx || revealed) return;
    const to = point(e);
    const from = last.current ?? to;
    last.current = to;

    // Trazo continuo entre el punto anterior y este: no quedan huecos aunque el dedo vaya rápido
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = BRUSH;
    ctx.strokeStyle = "#000";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x + 0.01, to.y + 0.01);
    ctx.stroke();

    const now = performance.now();
    if (now - lastSound.current > 70) {
      lastSound.current = now;
      playScratch();
    }

    // Cada tanto se mide cuánto se raspó: pasado el umbral se revela todo
    if (++moves.current % 6 !== 0) return;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const step = 4 * 24;
    let clear = 0;
    for (let i = 3; i < data.length; i += step) if (data[i] < 128) clear++;
    const done = clear / (data.length / step);
    if (barRef.current) barRef.current.style.transform = `scaleX(${Math.min(1, done / REVEAL_AT)})`;
    if (done > REVEAL_AT) reveal();
  };

  return (
    <div className="flex flex-col items-center">
      {/* Boleto */}
      <div className="w-full max-w-[368px] rounded-3xl bg-brand-gradient p-1 shadow-xl">
        <div className="rounded-[1.25rem] bg-surface-ink p-4">
          <p className="flex items-center justify-between text-[11px] font-bold tracking-widest text-brand-yellow uppercase">
            <span className="flex items-center gap-1.5">
              <Sparkles className="size-3.5" />
              Raspa y gana
            </span>
            <span className="text-white/60">3 iguales ganan</span>
          </p>

          <div className="relative mt-3 overflow-hidden rounded-2xl ring-2 ring-brand-yellow/60" style={{ aspectRatio: `${W} / ${H}` }}>
            <ul className="grid size-full grid-cols-3 gap-2 bg-black/40 p-2.5" aria-label="Casillas del raspa y gana" aria-hidden={!revealed}>
              {cells.map((cell, i) => (
                <li
                  key={i}
                  className={cn(
                    "flex items-center justify-center rounded-xl px-1 text-center text-lg leading-tight font-black text-white",
                    revealed && win && "animate-prize-pop ring-2 ring-brand-yellow",
                    revealed && !win && "opacity-80"
                  )}
                  style={{ backgroundColor: cell.color, animationDelay: `${i * 110}ms` }}
                >
                  {cell.etiqueta}
                </li>
              ))}
            </ul>
            <canvas
              ref={canvasRef}
              aria-hidden
              className={cn("absolute inset-0 size-full cursor-grab touch-none active:cursor-grabbing", quality !== "baja" && "transition-[opacity,scale] duration-500 ease-out")}
              style={{ opacity: revealed ? 0 : 1, scale: revealed ? "1.06" : "1", pointerEvents: revealed ? "none" : "auto" }}
              onPointerDown={(e) => {
                unlockSound();
                e.currentTarget.setPointerCapture(e.pointerId);
                last.current = point(e);
                scratch(e);
              }}
              onPointerMove={(e) => {
                if (!last.current) return;
                // Los puntos intermedios que el navegador agrupa hacen el trazo más suave
                const batch = e.nativeEvent.getCoalescedEvents?.() ?? [];
                if (batch.length > 1) batch.forEach((c) => scratch({ ...e, clientX: c.clientX, clientY: c.clientY, currentTarget: e.currentTarget } as React.PointerEvent<HTMLCanvasElement>));
                else scratch(e);
              }}
              onPointerUp={() => (last.current = null)}
              onPointerCancel={() => (last.current = null)}
            />
          </div>

          {/* Avance del raspado */}
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
            <span ref={barRef} className="block h-full origin-left rounded-full bg-brand-yellow transition-transform duration-200 ease-out" style={{ transform: "scaleX(0)" }} />
          </div>
        </div>
      </div>

      <p className="mt-3 text-center text-sm text-muted-foreground" aria-live="polite">
        {revealed ? (win ? "¡Tres iguales!" : "Esta vez no coincidieron.") : "Raspa la zona plateada. Tres iguales y el premio es tuyo."}
      </p>
      <Button variant="outline" className="mt-4 h-11 w-full rounded-xl" disabled={revealed} onClick={reveal}>
        Revelar todo
      </Button>
    </div>
  );
}
