"use client";

import { useEffect, useState } from "react";
import { Clock, Ticket, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CoinIcon, formatCoins } from "@/components/rewards/coin";
import { COIN } from "@/lib/demo/rewards-data";
import { TICKET_PACKS, type Raffle } from "@/lib/demo/games-data";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");

function useCountdown(target: Date) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, target.getTime() - Date.now()));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [target]);
  if (left === null) return "--:--:--";
  const s = Math.floor(left / 1000);
  const days = Math.floor(s / 86400);
  return `${days > 0 ? `${days} d ` : ""}${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Sorteo: cuenta regresiva, cuántos tickets comprar y, tras comprar, los números del cliente. */
export function RafflePanel({ raffle, costo, saldo, tickets, onBuy, onClose }: {
  raffle: Raffle;
  costo: number;
  saldo: number;
  /** Números ya comprados en esta visita */
  tickets: string[];
  onBuy: (cantidad: number) => void;
  onClose: () => void;
}) {
  const [closes] = useState(() => raffle.cierra());
  const countdown = useCountdown(closes);
  const [qty, setQty] = useState(1);
  const total = costo * qty;
  const missing = Math.max(0, total - saldo);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-surface-ink p-4 text-white">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-widest text-white/60 uppercase">
          <Trophy className="size-3.5 text-brand-yellow" />
          Premio
        </p>
        <p className="text-xl font-black tracking-tight">{raffle.premio}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <p className="flex items-center gap-1.5">
            <Clock className="size-4 text-brand" />
            <span>
              <span className="block font-mono font-bold tabular-nums">{countdown}</span>
              <span className="text-[11px] text-white/60">para el sorteo</span>
            </span>
          </p>
          <p className="flex items-center gap-1.5">
            <Users className="size-4 text-brand" />
            <span>
              <span className="block font-bold tabular-nums">{formatCoins(raffle.participantes)}</span>
              <span className="text-[11px] text-white/60">participantes</span>
            </span>
          </p>
        </div>
        <p className="mt-3 border-t border-white/10 pt-2 text-xs text-white/60">Último ganador: {raffle.ultimoGanador}</p>
      </div>

      {tickets.length > 0 && (
        <div role="status" aria-live="polite">
          <p className="text-sm font-semibold">
            Tus tickets ({tickets.length}) · tienes {((tickets.length / Math.max(1, raffle.misTickets ? raffle.ticketsVendidos : raffle.ticketsVendidos + tickets.length)) * 100).toFixed(2)}% de opciones
          </p>
          {/* Con muchos tickets la lista se desplaza por dentro: el diálogo no crece y el botón sigue a la vista */}
          <ul tabIndex={tickets.length > 12 ? 0 : undefined} aria-label="Tus números" className="mt-2 grid max-h-[6.75rem] grid-cols-3 gap-1.5 overflow-y-auto overscroll-contain rounded-lg pr-1 sm:grid-cols-4">
            {[...tickets].reverse().map((number) => (
              <li key={number} className="flex items-center justify-center gap-1 rounded-lg border-2 border-dashed border-brand-yellow/70 bg-brand-yellow/10 px-2 py-1 font-mono text-xs font-bold">
                <Ticket className="size-3.5 text-brand-yellow" />#{number}
              </li>
            ))}
          </ul>
        </div>
      )}

      <fieldset>
        <legend className="text-sm font-semibold">{tickets.length > 0 ? "Comprar más tickets" : "¿Cuántos tickets?"}</legend>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {TICKET_PACKS.map((n) => (
            <label
              key={n}
              className={cn(
                "cursor-pointer rounded-xl border-2 py-2 text-center text-sm font-bold transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                qty === n ? "border-brand bg-brand/10" : "border-border hover:border-brand/50"
              )}
            >
              <input type="radio" name="tickets" value={n} checked={qty === n} onChange={() => setQty(n)} className="sr-only" />
              {n}
              <span className="block text-[11px] font-medium text-muted-foreground tabular-nums">{formatCoins(costo * n)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex gap-2">
        {tickets.length > 0 && (
          <Button variant="outline" className="h-11 flex-1 rounded-xl" onClick={onClose}>
            Listo
          </Button>
        )}
        <Button className="h-11 flex-[2] rounded-xl font-semibold" disabled={missing > 0} onClick={() => onBuy(qty)}>
          {missing > 0 ? (
            `Te faltan ${formatCoins(missing)} ${COIN}`
          ) : (
            <>
              Comprar {qty} {qty === 1 ? "ticket" : "tickets"} · {formatCoins(total)}
              <CoinIcon />
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
