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
import { BOX_PRIZES, RAFFLES, ROULETTE_PRIZES, SCRATCH_CONSOLATION, SCRATCH_PRIZES, pickPrize, pickScratch, type Prize } from "@/lib/demo/games-data";
import { Roulette } from "@/components/rewards/games/roulette";
import { MysteryBox } from "@/components/rewards/games/mystery-box";
import { ScratchCard } from "@/components/rewards/games/scratch-card";
import { RafflePanel } from "@/components/rewards/games/raffle";
import { PrizeResult } from "@/components/rewards/games/prize-result";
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
// Un juego pasa por tres pasos dentro del mismo diálogo: detalle → jugar → resultado.
type Stage = "detail" | "play" | "result";
interface Outcome {
  prize: Prize | null;
  /** Casillas del raspa y gana */
  cells?: Prize[];
}

const isGame = (reward: Reward) => reward.tipo === "caja" || reward.tipo === "ruleta" || reward.tipo === "raspa";
const newTicket = () => String(Math.floor(10000 + Math.random() * 90000));
/** "Cupón de S/ 15" → 15 (0 si el texto no es un cupón en soles) */
const couponValue = (text: string) => Number(/^Cupón (?:de )?S\/ (\d+)/.exec(text)?.[1] ?? 0);

export function RewardShop() {
  const { profile, redeem, redeemCoupon, playGame, settleGame, buyTickets: buyLiveTickets, grant, addCoupon } = useDemoRewards();
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Reward | null>(null);
  const [stage, setStage] = useState<Stage>("detail");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // Vuelve a montar el juego en cada partida (otra ruleta, otra tarjeta para raspar)
  const [round, setRound] = useState(0);
  const [tickets, setTickets] = useState<Record<string, string[]>>({});
  const rankIndex = rankProgress(profile.gastoMes).index;
  const guest = !profile.nombre;

  const lockedBy = (reward: Reward) => {
    if (!reward.rangoMinimo) return null;
    const needed = RANKS.findIndex((r) => r.id === reward.rangoMinimo);
    return needed > rankIndex ? RANKS[needed] : null;
  };

  const open = (reward: Reward) => {
    setSelected(reward);
    setStage("detail");
    setOutcome(null);
  };
  const close = () => setSelected(null);

  const confirm = async (reward: Reward) => {
    if (reward.clave && isGame(reward)) {
      // Partida real: el servidor ya cobró y entregó el premio; aquí solo se anima
      setBusy(true);
      const result = await playGame(reward);
      setBusy(false);
      if (typeof result === "string") return toast.info("No se pudo jugar", result);
      const list = reward.tipo === "ruleta" ? ROULETTE_PRIZES : reward.tipo === "raspa" ? SCRATCH_PRIZES : (BOX_PRIZES[reward.id] ?? []);
      const byId = (id: string) => list.find((p) => p.id === id) ?? list[0];
      setOutcome({ prize: result.premio ? byId(result.premio.id) : null, cells: result.casillas?.map(byId) });
      setRound((n) => n + 1);
      setStage("play");
      return;
    }
    if (reward.clave) {
      // Canje real: el servidor descuenta los Zcoins y crea el cupón
      setBusy(true);
      const error = await redeemCoupon(reward);
      setBusy(false);
      if (error) return toast.info("No se pudo canjear", error);
      close();
      toast.success(`Canjeaste: ${reward.nombre}`, "Ya está en Mis cupones, listo para usar en tu carrito.");
      return;
    }
    if (!isGame(reward)) {
      if (!redeem(reward)) return;
      const value = couponValue(reward.nombre);
      if (value > 0) addCoupon(value, "Canje de Zcoins", value >= 10 ? 40 : 15);
      close();
      toast.success(`Canjeaste: ${reward.nombre}`, value > 0 ? "Ya está en Mis cupones, listo para usar en tu carrito." : `Usaste ${formatCoins(reward.costo)} ${COIN}. Lo ves en tu historial.`);
      return;
    }
    // El resultado se decide al pagar; la animación solo lo revela
    let next: Outcome;
    if (reward.tipo === "raspa") {
      const scratch = pickScratch();
      next = { prize: scratch.premio, cells: scratch.casillas };
    } else {
      next = { prize: pickPrize(reward.tipo === "ruleta" ? ROULETTE_PRIZES : (BOX_PRIZES[reward.id] ?? BOX_PRIZES["caja-magica"])) };
    }
    const text = next.prize ? `Ganaste: ${next.prize.nombre}` : `Sin coincidencia · ${SCRATCH_CONSOLATION} ${COIN} de consuelo`;
    if (!redeem(reward, text)) return;
    setOutcome(next);
    setRound((n) => n + 1);
    setStage("play");
  };

  const reveal = () => {
    if (!selected || !outcome) return;
    if (selected.clave) {
      settleGame();
      setStage("result");
      return;
    }
    if (outcome.prize && outcome.prize.zcoins > 0) grant(outcome.prize.zcoins, `Premio · ${selected.nombre}`, outcome.prize.nombre);
    if (!outcome.prize) grant(SCRATCH_CONSOLATION, `Consuelo · ${selected.nombre}`, "Las casillas no coincidieron");
    // Un cupón ganado queda guardado en "Mis cupones"
    const value = outcome.prize ? couponValue(outcome.prize.nombre) : 0;
    if (value > 0) addCoupon(value, selected.nombre);
    setStage("result");
  };

  const buyTickets = async (reward: Reward, cantidad: number) => {
    if (reward.clave) {
      const error = await buyLiveTickets(reward, cantidad);
      if (error) toast.info("No se pudieron comprar los tickets", error);
      return;
    }
    if (!redeem({ ...reward, costo: reward.costo * cantidad }, `${cantidad} ${cantidad === 1 ? "ticket" : "tickets"} · sorteo pendiente`)) return;
    setTickets((all) => ({ ...all, [reward.id]: [...(all[reward.id] ?? []), ...Array.from({ length: cantidad }, newTicket)] }));
  };

  const soldOut = selected?.stock === 0;
  const locked = selected ? lockedBy(selected) : null;
  const missing = selected ? Math.max(0, selected.costo - profile.zcoins) : 0;
  const art = selected ? (ART[selected.id] ?? ART["caja-magica"]) : ART["caja-magica"];
  const raffle = selected && selected.tipo === "sorteo" && !guest && !selected.pronto ? RAFFLES[selected.id] : null;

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
          <Coins amount={profile.zcoins} animated className="text-xl" iconClassName="size-5" />
          <p className="text-[11px] text-muted-foreground">{guest ? "Inicia sesión para ver tu saldo" : "Tu saldo disponible"}</p>
        </div>
      </div>

      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {REWARDS.map((reward) => {
          const out = reward.stock === 0;
          const soon = Boolean(reward.pronto);
          const lock = lockedBy(reward);
          const afford = profile.zcoins >= reward.costo;
          return (
            <li key={reward.id}>
              <button
                type="button"
                onClick={() => open(reward)}
                className={cn(
                  "group relative flex h-full w-full flex-col rounded-2xl border bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  reward.destacado && "border-brand-yellow/70",
                  (out || soon) && "opacity-70"
                )}
              >
                <span className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">{TYPE_LABEL[reward.tipo]}</span>
                <RewardArt reward={reward} className={cn("mt-2 aspect-[4/3] w-full", out && "grayscale")} />
                {out && (
                  <span className="absolute top-[38%] left-1/2 -translate-x-1/2 -rotate-6 rounded-md bg-destructive px-2.5 py-1 text-xs font-black tracking-wide text-white uppercase shadow">
                    Agotado
                  </span>
                )}
                {soon && (
                  <span className="absolute top-9 right-5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">Pronto</span>
                )}
                {lock && !out && (
                  <span className="absolute top-9 right-5 flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                    <Lock className="size-3" />
                    {lock.nombre}
                  </span>
                )}
                <span className="mt-3 line-clamp-1 text-[15px] font-bold tracking-tight">{reward.nombre}</span>
                <span className="line-clamp-1 text-xs text-muted-foreground">{reward.detalle}</span>
                <span
                  className={cn(
                    "mt-3 flex items-center justify-between gap-1.5 rounded-full border-2 px-2.5 py-1 text-xs font-bold uppercase",
                    afford && !out && !lock && !soon ? "border-brand-yellow bg-brand-yellow/15" : "border-border text-muted-foreground"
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

      <Dialog open={selected !== null} onOpenChange={(isOpen) => !isOpen && close()}>
        <DialogContent className="sm:max-w-md">
          {selected && (
            <>
              <div className="flex gap-4">
                <RewardArt reward={selected} className={cn("shrink-0", stage === "detail" ? "size-24" : "size-14")} />
                <DialogHeader className="min-w-0 text-left">
                  <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">{TYPE_LABEL[selected.tipo]}</p>
                  <DialogTitle className="text-lg font-extrabold">{selected.nombre}</DialogTitle>
                  <DialogDescription className={stage === "detail" ? undefined : "sr-only"}>{selected.descripcion}</DialogDescription>
                </DialogHeader>
              </div>

              {stage === "play" && outcome ? (
                selected.tipo === "ruleta" && outcome.prize ? (
                  <Roulette key={round} prize={outcome.prize} onReveal={reveal} />
                ) : selected.tipo === "raspa" && outcome.cells ? (
                  <ScratchCard key={round} cells={outcome.cells} onReveal={reveal} />
                ) : (
                  <MysteryBox key={round} from={art.from} to={art.to} prize={outcome.prize} onReveal={reveal} />
                )
              ) : stage === "result" && outcome ? (
                <PrizeResult
                  silent={selected.tipo === "ruleta"}
                  prize={outcome.prize}
                  consolation={SCRATCH_CONSOLATION}
                  onClose={close}
                  onAgain={profile.zcoins >= selected.costo && !busy ? () => confirm(selected) : undefined}
                  againLabel={`Otra vez · ${formatCoins(selected.costo)}`}
                />
              ) : raffle ? (
                <RafflePanel
                  key={selected.id}
                  raffle={raffle}
                  costo={selected.costo}
                  saldo={profile.zcoins}
                  tickets={raffle.misTickets ?? tickets[selected.id] ?? []}
                  onBuy={(cantidad) => buyTickets(selected, cantidad)}
                  onClose={close}
                />
              ) : (
                <>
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
                  {isGame(selected) && (
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground">Premios posibles</p>
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {(selected.tipo === "ruleta" ? ROULETTE_PRIZES : selected.tipo === "raspa" ? [] : (BOX_PRIZES[selected.id] ?? [])).map((p) => (
                          <li key={p.id} className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ backgroundColor: p.color }}>
                            {p.nombre}
                          </li>
                        ))}
                        {selected.tipo === "raspa" && (
                          <li className="text-xs text-muted-foreground">
                            {SCRATCH_PRIZES.map((p) => p.nombre).join(", ")}. Si no coinciden, te llevas {SCRATCH_CONSOLATION} {COIN}.
                          </li>
                        )}
                      </ul>
                    </div>
                  )}
                  {selected.stock !== undefined && selected.stock > 0 && (
                    <p className="text-xs text-muted-foreground">Quedan {selected.stock} unidades esta temporada.</p>
                  )}

                  {guest ? (
                    <Button className="h-11 rounded-xl font-semibold" render={<Link href="/register?redirect=%2Frecompensas" />} nativeButton={false}>
                      Crea tu cuenta para canjear
                    </Button>
                  ) : selected.pronto ? (
                    <Button className="h-11 rounded-xl" disabled>
                      Disponible pronto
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
                    <Button className="h-11 rounded-xl font-semibold" disabled={busy} onClick={() => confirm(selected)}>
                      {isGame(selected) ? "Jugar" : "Canjear"} por {formatCoins(selected.costo)} {COIN}
                    </Button>
                  )}
                </>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
