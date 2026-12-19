"use client";

import { useState } from "react";
import { Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { unlockSound } from "@/lib/sfx";
import { cn } from "@/lib/utils";

/** Caja sorpresa: se agita y se abre. El premio ya está decidido; aquí solo se revela. */
export function MysteryBox({ from, to, onReveal }: { from: string; to: string; onReveal: () => void }) {
  const [opening, setOpening] = useState(false);

  const open = () => {
    if (opening) return;
    unlockSound();
    setOpening(true);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(onReveal, reduced ? 200 : 950);
  };

  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        onClick={open}
        aria-label="Abrir la caja"
        className={cn(
          "relative flex size-44 items-center justify-center overflow-hidden rounded-3xl shadow-xl transition-transform hover:scale-[1.03] focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none",
          opening && "animate-box-shake"
        )}
        style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
      >
        <span aria-hidden className="absolute inset-0 bg-checker opacity-25" />
        <Package className="relative size-24 text-white drop-shadow-[0_4px_8px_rgba(0,0,0,0.4)]" strokeWidth={1.4} />
      </button>
      <p className="mt-3 text-sm text-muted-foreground">Toca la caja para abrirla.</p>
      <Button className="mt-4 h-11 w-full rounded-xl bg-brand-yellow font-bold text-brand-ink hover:bg-brand-yellow/85" disabled={opening} onClick={open}>
        {opening ? "Abriendo…" : "Abrir la caja"}
      </Button>
    </div>
  );
}
