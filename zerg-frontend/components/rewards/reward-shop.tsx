"use client";

import { useState } from "react";
import Link from "next/link";
import { Disc3, Gem, Gift, Lock, Music, PackageOpen, Sparkles, Ticket, TicketPercent, Tv, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { CoinIcon, Coins, formatCoins } from "@/components/rewards/coin";
import { COIN, RANKS, REWARDS, rankProgress, type Reward } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { cn } from "@/lib/utils";

const ART: Record<string, { icon: LucideIcon; from: string; to: string }> = {
  "sorteo-diario": { icon: Ticket, from: "#0a9e78", to: "#01f1c4" },
  "sorteo-semanal": { icon: Tv, from: "#b3122b", to: "#ff5a5f" },
  "caja-cupones": { icon: PackageOpen, from: "#7a4a12", to: "#f2b90c" },
  "caja-magica": { icon: Gem, from: "#4b2fb8", to: "#c084fc" },
  raspa: { icon: Sparkles, from: "#0b5fa8", to: "#2fc7e0" },
  ruleta: { icon: Disc3, from: "#8a1c7c", to: "#ff7ad9" },
  "cupon-5": { icon: TicketPercent, from: "#0a9e78", to: "#0be08f" },
  "cupon-10": { icon: TicketPercent, from: "#0a7a9e", to: "#0be08f" },
  crunchyroll: { icon: Gift, from: "#c2410c", to: "#fb923c" },
  spotify: { icon: Music, from: "#14532d", to: "#22c55e" },
};

const TYPE_LABEL: Record<Reward["tipo"], string> = { sorteo: "Sorteo", caja: "Caja sorpresa", raspa: "Juego", ruleta: "Juego", cupon: "Cupón", producto: "Producto" };

function RewardArt({ reward, className }: { reward: Reward; className?: string }) {
  const art = ART[reward.id] ?? { icon: Gift, from: "#0a9e78", to: "#01f1c4" };
  const Icon = art.icon;
  return (
    <span
      aria-hidden
      className={cn("relative flex items-center justify-center overflow-hidden rounded-2xl", className)}
      style={{ backgroundImage: `linear-gradient(135deg, ${art.from}, ${art.to})` }}
    >
      <span className="absolute inset-0 bg-checker opacity-25" />
      <Icon className="relative size-1/2 text-white drop-shadow-[0_3px_6px_rgba(0,0,0,0.35)]" strokeWidth={1.6} />
    </span>
  );
}

// Tienda de canjes: juegos, sorteos, cupones y productos que se pagan con Zcoins.
export function RewardShop() {
  const { profile, redeem } = useDemoRewards();
  const [selected, setSelected] = useState<Reward | null>(null);
  const rankIndex = rankProgress(profile.gastoMes).index;
  const guest = !profile.nombre;

  const lockedBy = (reward: Reward) => {
    if (!reward.rangoMinimo) return null;
    const needed = RANKS.findIndex((r) => r.id === reward.rangoMinimo);
    return needed > rankIndex ? RANKS[needed] : null;
  };

  const confirm = (reward: Reward) => {
    if (!redeem(reward)) return;
    setSelected(null);
    toast.success(`Canjeaste: ${reward.nombre}`, `Usaste ${formatCoins(reward.costo)} ${COIN}. Lo ves en tu historial.`);
  };

  const soldOut = selected?.stock === 0;
  const locked = selected ? lockedBy(selected) : null;
  const missing = selected ? Math.max(0, selected.costo - profile.zcoins) : 0;

  return (
    <section aria-labelledby="canjes-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="canjes-title" className="text-2xl font-extrabold tracking-tight">
            Canjea tus {COIN}
          </h2>
          <p className="text-sm text-muted-foreground">Toca una recompensa para ver los detalles.</p>
        </div>
        <div className="rounded-2xl border-2 border-brand-yellow/70 bg-brand-yellow/10 px-4 py-2 text-right">
          <Coins amount={profile.zcoins} className="text-xl" iconClassName="size-5" />
          <p className="text-[11px] text-muted-foreground">{guest ? "Inicia sesión para ver tu saldo" : "Tu saldo disponible"}</p>
        </div>
      </div>

      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {REWARDS.map((reward) => {
          const out = reward.stock === 0;
          const lock = lockedBy(reward);
          const afford = profile.zcoins >= reward.costo;
          return (
            <li key={reward.id}>
              <button
                type="button"
                onClick={() => setSelected(reward)}
                className={cn(
                  "group relative flex h-full w-full flex-col rounded-2xl border bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  reward.destacado && "border-brand-yellow/70",
                  out && "opacity-70"
                )}
              >
                <span className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">{TYPE_LABEL[reward.tipo]}</span>
                <RewardArt reward={reward} className={cn("mt-2 aspect-[4/3] w-full", out && "grayscale")} />
                {out && (
                  <span className="absolute top-[38%] left-1/2 -translate-x-1/2 -rotate-6 rounded-md bg-destructive px-2.5 py-1 text-xs font-black tracking-wide text-white uppercase shadow">
                    Agotado
                  </span>
                )}
                {lock && !out && (
                  <span className="absolute top-9 right-5 flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                    <Lock className="size-3" />
                    {lock.nombre}
                  </span>
                )}
                <span className="mt-3 line-clamp-1 font-bold">{reward.nombre}</span>
                <span className="line-clamp-1 text-xs text-muted-foreground">{reward.detalle}</span>
                <span
                  className={cn(
                    "mt-3 flex items-center justify-between rounded-full border-2 px-3 py-1 text-xs font-bold uppercase",
                    afford && !out && !lock ? "border-brand-yellow bg-brand-yellow/15" : "border-border text-muted-foreground"
                  )}
                >
                  Canjear
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    {formatCoins(reward.costo)}
                    <CoinIcon className="size-3.5" />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <Dialog open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="sm:max-w-md">
          {selected && (
            <>
              <div className="flex gap-4">
                <RewardArt reward={selected} className="size-24 shrink-0" />
                <DialogHeader className="min-w-0 text-left">
                  <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">{TYPE_LABEL[selected.tipo]}</p>
                  <DialogTitle className="text-lg font-extrabold">{selected.nombre}</DialogTitle>
                  <DialogDescription>{selected.descripcion}</DialogDescription>
                </DialogHeader>
              </div>

              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-muted/60 p-3">
                  <dt className="text-xs text-muted-foreground">Cuesta</dt>
                  <dd>
                    <Coins amount={selected.costo} className="text-base" />
                  </dd>
                </div>
                <div className="rounded-xl bg-muted/60 p-3">
                  <dt className="text-xs text-muted-foreground">Tu saldo</dt>
                  <dd>
                    <Coins amount={profile.zcoins} className="text-base" />
                  </dd>
                </div>
              </dl>
              {selected.stock !== undefined && selected.stock > 0 && (
                <p className="text-xs text-muted-foreground">Quedan {selected.stock} unidades esta temporada.</p>
              )}

              {guest ? (
                <Button className="h-11 rounded-xl font-semibold" render={<Link href="/register?redirect=%2Frecompensas" />} nativeButton={false}>
                  Crea tu cuenta para canjear
                </Button>
              ) : soldOut ? (
                <Button className="h-11 rounded-xl" disabled>
                  Agotado esta temporada
                </Button>
              ) : locked ? (
                <Button className="h-11 rounded-xl" disabled>
                  <Lock className="size-4" />
                  Disponible desde el rango {locked.nombre}
                </Button>
              ) : missing > 0 ? (
                <Button className="h-11 rounded-xl" disabled>
                  Te faltan {formatCoins(missing)} {COIN}
                </Button>
              ) : (
                <Button className="h-11 rounded-xl font-semibold" onClick={() => confirm(selected)}>
                  Canjear por {formatCoins(selected.costo)} {COIN}
                </Button>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
