"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Prize } from "@/lib/demo/games-data";
import { unlockSound } from "@/lib/sfx";

const W = 320;
const H = 132;

/** Raspa y gana: una capa plateada que se borra con el dedo o el mouse y deja ver las tres casillas. */
export function ScratchCard({ cells, onReveal }: { cells: Prize[]; onReveal: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const moves = useRef(0);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const gradient = ctx.createLinearGradient(0, 0, W, H);
    gradient.addColorStop(0, "#9aa5b1");
    gradient.addColorStop(0.5, "#dfe5ec");
    gradient.addColorStop(1, "#8c97a3");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(7, 21, 18, 0.55)";
    ctx.font = "800 20px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("RASPA AQUÍ", W / 2, H / 2);
  }, []);

  const reveal = useCallback(() => {
    if (revealed) return;
    setRevealed(true);
    // Deja ver las casillas un instante antes del resultado
    setTimeout(onReveal, 900);
  }, [revealed, onReveal]);

  const scratch = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || revealed) return;
    const rect = canvas.getBoundingClientRect();
    ctx.globalCompositeOperation = "destination-out";
    // Opaco: con un relleno translúcido el borrado sería parcial
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(((e.clientX - rect.left) / rect.width) * W, ((e.clientY - rect.top) / rect.height) * H, 20, 0, Math.PI * 2);
    ctx.fill();

    // Cada tanto se mide cuánto se raspó: con más de la mitad se revela todo
    if (++moves.current % 8 !== 0) return;
    const data = ctx.getImageData(0, 0, W, H).data;
    let clear = 0;
    for (let i = 3; i < data.length; i += 4 * 16) if (data[i] < 128) clear++;
    if (clear / (data.length / (4 * 16)) > 0.5) reveal();
  };

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[320px] overflow-hidden rounded-2xl border-2 border-brand-yellow/70" style={{ aspectRatio: `${W} / ${H}` }}>
        <ul className="grid size-full grid-cols-3 gap-2 bg-surface-ink p-3" aria-label="Casillas del raspa y gana" aria-hidden={!revealed}>
          {cells.map((cell, i) => (
            <li key={i} className="flex items-center justify-center rounded-xl text-lg font-black text-white" style={{ backgroundColor: cell.color }}>
              {cell.etiqueta}
            </li>
          ))}
        </ul>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          aria-hidden
          className="absolute inset-0 size-full cursor-grab touch-none transition-opacity duration-500 active:cursor-grabbing"
          style={{ opacity: revealed ? 0 : 1, pointerEvents: revealed ? "none" : "auto" }}
          onPointerDown={(e) => {
            unlockSound();
            drawing.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            scratch(e);
          }}
          onPointerMove={(e) => drawing.current && scratch(e)}
          onPointerUp={() => (drawing.current = false)}
          onPointerCancel={() => (drawing.current = false)}
        />
      </div>
      <p className="mt-3 text-sm text-muted-foreground">Raspa con el dedo o el mouse. Tres iguales y el premio es tuyo.</p>
      <Button variant="outline" className="mt-4 h-11 w-full rounded-xl" disabled={revealed} onClick={reveal}>
        Revelar todo
      </Button>
    </div>
  );
}
