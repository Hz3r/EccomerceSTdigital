"use client";

import { useEffect } from "react";
import { PartyPopper } from "lucide-react";
import { playBigWin, playMiss, playWin, unlockSound } from "@/lib/sfx";
import { Button } from "@/components/ui/button";
import { Coins } from "@/components/rewards/coin";
import type { Prize } from "@/lib/demo/games-data";
import { cn } from "@/lib/utils";

/** Resultado de un juego: el premio con su celebración y qué pasa con él. */
export function PrizeResult({ prize, consolation, onClose, onAgain, againLabel, silent }: {
  prize: Prize | null;
  /** Zcoins de consuelo cuando no hubo premio */
  consolation?: number;
  onClose: () => void;
  onAgain?: () => void;
  againLabel?: string;
  /** El juego ya hizo sonar el premio (la ruleta) */
  silent?: boolean;
}) {
  const big = Boolean(prize?.mayor);
  // Suena una vez al aparecer el resultado
  useEffect(() => {
    if (silent) return;
    unlockSound();
    (prize ? (prize.mayor ? playBigWin : playWin) : playMiss)();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar
  }, []);
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center text-center">
      <div className="relative flex size-32 items-center justify-center">
        {prize && (
          <span
            aria-hidden
            className="animate-prize-rays absolute inset-0 rounded-full opacity-60"
            style={{ backgroundImage: `repeating-conic-gradient(${prize.color}55 0deg 12deg, transparent 12deg 24deg)` }}
          />
        )}
        <span
          className={cn("animate-prize-pop relative flex size-24 items-center justify-center rounded-full text-center text-lg leading-tight font-black text-white shadow-lg", !prize && "bg-muted text-muted-foreground")}
          style={prize ? { backgroundColor: prize.color } : undefined}
        >
          {prize ? prize.etiqueta : "Casi…"}
        </span>
      </div>

      <p className="mt-3 flex items-center gap-1.5 text-xl font-extrabold tracking-tight">
        {prize && <PartyPopper className="size-5 text-brand-yellow" />}
        {prize ? (big ? "¡Premio mayor!" : "¡Ganaste!") : "Esta vez no coincidieron"}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {prize ? (
          prize.zcoins > 0 ? (
            <>
              Sumamos <Coins amount={prize.zcoins} className="text-foreground" /> a tu saldo.
            </>
          ) : (
            <>
              <b className="text-foreground">{prize.nombre}</b>. {prize.nombre.startsWith("Cupón") ? "Ya está en Mis cupones." : "Te lo entregamos en Mis accesos."}
            </>
          )
        ) : (
          <>
            Te llevas <Coins amount={consolation ?? 0} className="text-foreground" /> de consuelo.
          </>
        )}
      </p>

      <div className="mt-5 flex w-full gap-2">
        {onAgain && (
          <Button variant="outline" className="h-11 flex-1 rounded-xl" onClick={onAgain}>
            {againLabel ?? "Jugar otra vez"}
          </Button>
        )}
        <Button className="h-11 flex-1 rounded-xl font-semibold" onClick={onClose}>
          Listo
        </Button>
      </div>
    </div>
  );
}
