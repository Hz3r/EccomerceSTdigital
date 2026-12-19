"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, Copy, Disc3, KeyRound, MessageCircle, Package, Sparkles, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductCover } from "@/components/product/product-cover";
import { Coins, formatCoins } from "@/components/rewards/coin";
import { Roulette } from "@/components/rewards/games/roulette";
import { PrizeResult } from "@/components/rewards/games/prize-result";
import { PackCard } from "@/components/offers/pack-card";
import { formatPrice } from "@/lib/catalog";
import { SAMPLE_ORDER } from "@/lib/demo/content-data";
import { ROULETTE_PRIZES, pickPrize, type Prize } from "@/lib/demo/games-data";
import { PACKS } from "@/lib/demo/offers-data";
import { COIN, rankProgress } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";

const STEPS = [
  { icon: MessageCircle, title: "Te escribimos por WhatsApp", text: "En minutos recibes tus accesos en el número que nos dejaste." },
  { icon: KeyRound, title: "Quedan en Mis accesos", text: "Usuario, contraseña y perfil, siempre a la mano." },
  { icon: Sparkles, title: "Sumas Zcoins", text: "Se acreditan cuando confirmamos la entrega de tu pedido." },
];

// Pedido confirmado: qué pasa ahora, lo que ganó, un giro de regalo, su código para invitar y una sugerencia.
export function OrderCelebration({ orderNumber = SAMPLE_ORDER.numero }: { orderNumber?: string }) {
  const { profile, grant } = useDemoRewards();
  const order = SAMPLE_ORDER;
  const progress = rankProgress(profile.gastoMes + order.total);
  const [spin, setSpin] = useState<"idle" | "play" | "done">("idle");
  const [prize, setPrize] = useState<Prize | null>(null);
  const [copied, setCopied] = useState(false);
  const link = `zerg.store/register?ref=${order.referido}`;

  const start = () => {
    setPrize(pickPrize(ROULETTE_PRIZES));
    setSpin("play");
  };
  const reveal = () => {
    if (prize && prize.zcoins > 0) grant(prize.zcoins, "Giro de regalo", `Pedido ${orderNumber}`);
    setSpin("done");
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`https://${link}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // El enlace queda a la vista para copiarlo a mano
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-6 md:py-12">
      <header className="text-center">
        <span className="animate-prize-pop mx-auto flex size-20 items-center justify-center rounded-full bg-brand/15">
          <CheckCircle2 className="size-10 text-brand-strong" />
        </span>
        <h1 className="mt-5 text-3xl font-extrabold tracking-tight md:text-4xl">¡Pedido confirmado!</h1>
        <p className="mt-2 text-muted-foreground">
          Tu número de orden es <span className="rounded-md bg-muted px-2 py-0.5 font-mono font-semibold text-foreground">{orderNumber}</span>
        </p>
      </header>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          {/* Resumen */}
          <section aria-labelledby="resumen-title" className="rounded-3xl border bg-card p-5">
            <h2 id="resumen-title" className="flex items-center gap-2 font-bold">
              <Package className="size-4 text-brand-strong" />
              Tu pedido
            </h2>
            <ul className="mt-3 space-y-3">
              {order.items.map((item) => (
                <li key={item.product.id} className="flex items-center gap-3">
                  <ProductCover product={item.product} variant="tarjeta" size="sm" className="size-12 shrink-0 rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{item.product.nombre}</span>
                    <span className="text-xs text-muted-foreground">{item.plan.duracion}</span>
                  </span>
                  <span className="text-sm font-medium tabular-nums">{formatPrice(item.plan.precio)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-center justify-between border-t pt-3 font-bold">
              Total pagado <span className="text-xl font-black tracking-tight">{formatPrice(order.total)}</span>
            </p>
          </section>

          {/* Qué sigue */}
          <section aria-labelledby="sigue-title" className="rounded-3xl border bg-card p-5">
            <h2 id="sigue-title" className="font-bold">
              Qué pasa ahora
            </h2>
            <ol className="mt-3 space-y-3">
              {STEPS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand-strong">
                    <Icon className="size-4" />
                  </span>
                  <span className="text-sm">
                    <b>{title}</b>
                    <span className="block text-muted-foreground">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button className="h-10 rounded-xl" render={<Link href="/suscripciones" />} nativeButton={false}>
                Ver mis suscripciones
              </Button>
              <Button variant="outline" className="h-10 rounded-xl" render={<Link href="/products" />} nativeButton={false}>
                Seguir comprando
              </Button>
            </div>
          </section>

          {/* Invitar */}
          <section aria-labelledby="invita-title" className="rounded-3xl bg-brand-mint p-5 ring-1 ring-brand/15">
            <h2 id="invita-title" className="flex items-center gap-2 font-bold">
              <UserPlus className="size-4 text-brand-strong" />
              ¿Conoces a alguien que también lo quiera?
            </h2>
            <p className="text-sm text-muted-foreground">
              Comparte tu enlace: tú ganas <b className="text-foreground">500 {COIN}</b> y tu amigo 300 en su primera compra.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <span className="flex h-10 min-w-0 flex-1 items-center truncate rounded-xl border bg-background px-3 font-mono text-sm">{link}</span>
              <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={copy}>
                {copied ? <Check className="size-4 text-brand-strong" /> : <Copy className="size-4" />}
                {copied ? "Copiado" : "Copiar"}
              </Button>
            </div>
            <Link href="/referidos" className="mt-2 inline-block text-xs font-semibold text-brand-strong hover:underline">
              Ver cómo van mis invitados
            </Link>
          </section>
        </div>

        <div className="space-y-4">
          {/* Lo que ganó */}
          <section aria-labelledby="ganaste-title" className="rounded-3xl bg-surface-ink p-5 text-white">
            <h2 id="ganaste-title" className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">
              Con esta compra
            </h2>
            <p className="mt-1">
              <Coins amount={order.zcoins} signed className="text-3xl" iconClassName="size-7" />
            </p>
            <p className="text-sm text-white/70">Se suman a tu saldo cuando entreguemos tu pedido.</p>
            <p className="mt-3 border-t border-white/10 pt-3 text-sm text-white/80">
              {progress.siguiente ? (
                <>
                  Vas en <b style={{ color: progress.actual?.color }}>{progress.actual?.nombre ?? "camino"}</b>. Te faltan <b className="text-white">{formatPrice(progress.falta)}</b> para{" "}
                  {progress.siguiente.nombre} (+{formatCoins(progress.siguiente.bono)} {COIN}).
                </>
              ) : (
                <>Estás en el rango más alto de la temporada.</>
              )}
            </p>
          </section>

          {/* Giro de regalo */}
          <section aria-labelledby="giro-title" className="rounded-3xl border-2 border-brand-yellow/70 bg-brand-yellow/10 p-5">
            <h2 id="giro-title" className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
              <Disc3 className="size-5 text-brand-yellow" />
              {spin === "done" ? "Tu giro de regalo" : "¡Ganaste 1 giro gratis!"}
            </h2>
            {spin === "idle" && (
              <>
                <p className="text-sm text-muted-foreground">Por tu compra tienes un giro en la ruleta. Puedes ganar {COIN}, cupones o un mes gratis.</p>
                <Button className="mt-4 h-11 w-full rounded-xl bg-brand-yellow font-bold text-brand-ink hover:bg-brand-yellow/85" onClick={start}>
                  Usar mi giro
                </Button>
              </>
            )}
            {spin === "play" && prize && (
              <div className="mt-4">
                <Roulette prize={prize} onReveal={reveal} />
              </div>
            )}
            {spin === "done" && (
              <div className="mt-2">
                <PrizeResult silent prize={prize} onClose={() => setSpin("idle")} />
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Sugerencia */}
      <section aria-labelledby="sugerencia-title" className="mt-10">
        <h2 id="sugerencia-title" className="text-2xl font-extrabold tracking-tight">
          Completa tu entretenimiento
        </h2>
        <p className="text-sm text-muted-foreground">Otros clientes que compraron lo mismo también llevaron esto.</p>
        <ul className="mt-5 grid gap-4 md:grid-cols-3">
          {PACKS.map((pack) => (
            <li key={pack.id}>
              <PackCard pack={pack} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
