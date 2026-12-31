"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, Gift, Megaphone, MessageCircle, Share2, ShoppingBag, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { Coins, formatCoins } from "@/components/rewards/coin";
import { USE_MOCKS } from "@/lib/api";
import { referralLink } from "@/lib/referral";
import { AMBASSADOR_TIERS, REFERRAL_GOALS, REFERRAL_REWARD } from "@/lib/demo/community-data";
import { COIN } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { cn } from "@/lib/utils";



const when = (iso: string) => new Date(iso).toLocaleDateString("es-PE", { day: "numeric", month: "short" });

// Invita y gana: enlace del cliente, avance de sus invitados, metas de la temporada y programa de embajadores.
export default function ReferralsPage() {
  const { profile, referrals: state } = useDemoRewards();
  // Los premios salen de las reglas del programa, que con backend llegan después de pintar
  const STEPS = [
    { icon: Share2, title: "Comparte tu enlace", text: "Por WhatsApp, redes o como prefieras." },
    { icon: UserPlus, title: "Tu amigo se registra", text: `Recibe ${REFERRAL_REWARD.amigo} ${COIN} de bienvenida con su primera compra.` },
    { icon: ShoppingBag, title: "Hace su primera compra", text: `Cuando recibe su pedido, tú ganas ${REFERRAL_REWARD.tu} ${COIN}.` },
  ];
  const [copied, setCopied] = useState(false);
  const [applied, setApplied] = useState(false);
  const guest = !profile.nombre;
  // Con backend el enlace es el real de esta tienda
  const link = USE_MOCKS ? `zerg.store/register?ref=${state.codigo}` : referralLink(state.codigo).replace(/^https?:\/\//, "");
  const fullLink = USE_MOCKS ? `https://${link}` : referralLink(state.codigo);
  const bought = state.amigos.filter((a) => a.estado === "compró").length;
  const earned = state.ganado ?? state.amigos.reduce((sum, a) => sum + a.zcoins, 0);
  // Las metas cuentan los amigos premiados este mes
  const boughtMonth = state.compraronMes ?? bought;
  const nextGoal = REFERRAL_GOALS.find((g) => g.amigos > boughtMonth);
  const share = `Te invito a ZERG: streaming, música e IA al mejor precio. Regístrate con mi enlace y gana ${REFERRAL_REWARD.amigo} ${COIN} en tu primera compra: ${fullLink}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fullLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // El enlace está a la vista para copiarlo a mano
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <header className="grid gap-8 rounded-3xl bg-surface-ink p-6 text-white md:p-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-center">
        <div className="min-w-0">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-yellow/20 px-3 py-1 text-xs font-bold tracking-widest text-brand-yellow uppercase">
          <Gift className="size-3.5" />
          Invita y gana
        </p>
        <h1 className="mt-4 max-w-2xl text-3xl font-extrabold tracking-tight text-balance md:text-5xl">
          Tú ganas {formatCoins(REFERRAL_REWARD.tu)} {COIN}. Tu amigo, {formatCoins(REFERRAL_REWARD.amigo)}.
        </h1>
        <p className="mt-3 max-w-xl text-white/70">Por cada amigo que haga su primera compra con tu enlace, y premios extra al llegar a cada meta del mes.</p>

        {guest ? (
          <Button className="mt-6 h-11 rounded-xl px-5 font-semibold" render={<Link href="/register?redirect=%2Freferidos" />} nativeButton={false}>
            Crear mi cuenta y obtener mi enlace
          </Button>
        ) : (
          <div className="mt-6 max-w-2xl">
            <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">Tu enlace</p>
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <span className="flex h-11 min-w-0 shrink-0 items-center overflow-hidden rounded-xl bg-white/10 px-3 font-mono text-sm ring-1 ring-white/15 sm:flex-1 sm:shrink"><span className="truncate">{link}</span></span>
              <Button type="button" className="h-11 rounded-xl bg-brand font-semibold text-brand-ink hover:bg-brand/85" onClick={copy}>
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? "Copiado" : "Copiar enlace"}
              </Button>
              <Button
                variant="outline"
                className="h-11 rounded-xl border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white"
                render={<a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noopener noreferrer" />}
                nativeButton={false}
              >
                <MessageCircle className="size-4 text-[#25D366]" />
                WhatsApp
              </Button>
            </div>
            <p className="mt-2 text-xs text-white/60">
              Tu código: <span className="font-mono font-bold text-white">{state.codigo}</span>
            </p>
          </div>
        )}
        </div>

        {!guest && (
          <dl className="grid grid-cols-3 gap-2 lg:grid-cols-1 lg:gap-3">
            {[
              ["Invitados", formatCoins(state.amigos.length)],
              ["Ya compraron", formatCoins(bought)],
              [`${COIN} ganados`, formatCoins(earned)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-white/[0.07] px-3 py-3 text-center ring-1 ring-white/10 lg:flex lg:items-baseline lg:justify-between lg:px-5 lg:py-4 lg:text-left">
                <dt className="order-first text-xs text-white/65 lg:text-sm">{label}</dt>
                <dd className="text-xl font-black tracking-tight tabular-nums lg:text-2xl">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      <div className={cn("mt-10 grid gap-10 lg:gap-8", !guest && "lg:grid-cols-[minmax(0,1fr)_380px]")}>
      <div className="min-w-0">

      <section aria-labelledby="pasos-ref-title">
        <h2 id="pasos-ref-title" className="text-2xl font-extrabold tracking-tight">
          Cómo funciona
        </h2>
        <ol className="mt-5 grid gap-3 md:grid-cols-3 md:gap-4">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="flex gap-4 rounded-2xl border bg-card p-4 md:block md:p-5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand-strong">
                <Icon className="size-5" />
              </span>
              <div>
                <p className="font-semibold md:mt-4">
                  {i + 1}. {title}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">El premio se paga cuando tu amigo recibe su primer pedido. No cuenta si usa tu mismo número de WhatsApp.</p>
      </section>

      {/* Metas de la temporada */}
      <section aria-labelledby="metas-title" className="mt-10 rounded-3xl border bg-card p-5 md:p-6">
        <h2 id="metas-title" className="text-xl font-extrabold tracking-tight">
          Metas de la temporada
        </h2>
        <p className="text-sm text-muted-foreground">
          {guest
            ? "Además de los Zcoins por cada amigo, hay premios extra al llegar a cada meta."
            : nextGoal
              ? `Llevas ${boughtMonth} ${boughtMonth === 1 ? "amigo" : "amigos"} este mes. Te ${nextGoal.amigos - boughtMonth === 1 ? "falta 1" : `faltan ${nextGoal.amigos - boughtMonth}`} para: ${nextGoal.premio}.`
              : "¡Completaste todas las metas de este mes!"}
        </p>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {REFERRAL_GOALS.map((goal) => {
            const done = boughtMonth >= goal.amigos;
            return (
              <li key={goal.amigos} className={cn("rounded-2xl border p-4", done && "border-brand/40 bg-brand/10")}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{goal.amigos} amigos</span>
                  {done ? <Check className="size-4 text-brand-strong" /> : <span className="text-xs text-muted-foreground tabular-nums">{Math.min(boughtMonth, goal.amigos)}/{goal.amigos}</span>}
                </div>
                <div
                  role="progressbar"
                  aria-label={`Meta de ${goal.amigos} amigos`}
                  aria-valuemin={0}
                  aria-valuemax={goal.amigos}
                  aria-valuenow={Math.min(boughtMonth, goal.amigos)}
                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (boughtMonth / goal.amigos) * 100)}%` }} />
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  Premio: <b className="text-foreground">{goal.premio}</b>
                </p>
              </li>
            );
          })}
        </ol>
      </section>

      </div>

      {/* Mis invitados: columna lateral en escritorio */}
      {!guest && (
        <section aria-labelledby="invitados-title" className="self-start lg:sticky lg:top-36">
          <h2 id="invitados-title" className="text-xl font-extrabold tracking-tight">
            Tus invitados
          </h2>
          {state.amigos.length === 0 ? (
            <p className="mt-3 rounded-3xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
              Aún no invitaste a nadie. Comparte tu enlace y aquí verás cómo van.
            </p>
          ) : (
            <ul className="mt-3 divide-y rounded-2xl border bg-card">
              {state.amigos.map((friend) => (
                <li key={`${friend.nombre}-${friend.fecha}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand/15 text-sm font-bold text-brand-strong">{friend.nombre.charAt(0)}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{friend.nombre}</span>
                      <span className="text-xs text-muted-foreground">
                        {friend.estado === "compró" ? "Hizo su primera compra" : USE_MOCKS ? "Se registró, aún sin comprar" : "Se registró, aún sin premio"} · {when(friend.fecha)}
                      </span>
                    </span>
                  </span>
                  {friend.zcoins > 0 ? <Coins amount={friend.zcoins} signed className="shrink-0 text-sm text-brand-strong" /> : <span className="shrink-0 text-xs text-muted-foreground">Pendiente</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      </div>

      {/* Embajadores: el programa aún no existe con datos reales */}
      <section hidden={!USE_MOCKS} aria-labelledby="embajadores-title" className="mt-10 rounded-3xl bg-brand-mint p-6 ring-1 ring-brand/15 md:p-8">
        <h2 id="embajadores-title" className="flex items-center gap-2 text-2xl font-extrabold tracking-tight">
          <Megaphone className="size-6 text-brand-strong" />
          ¿Creas contenido? Sé embajador
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Si tienes una comunidad en TikTok, Instagram o YouTube, gana comisión en dinero por cada venta con tu código, no solo por la primera.
        </p>
        <ul className="mt-5 grid gap-3 md:grid-cols-3">
          {AMBASSADOR_TIERS.map((tier) => (
            <li key={tier.nombre} className="rounded-2xl border bg-card p-4">
              <p className="font-bold">{tier.nombre}</p>
              <p className="text-xs text-muted-foreground">{tier.desde}</p>
              <p className="mt-3 text-3xl font-black tracking-tight text-brand-strong">
                {tier.comision}% <span className="text-sm font-semibold text-muted-foreground">de comisión</span>
              </p>
              <p className="mt-2 text-sm text-muted-foreground">{tier.extra}</p>
            </li>
          ))}
        </ul>
        <Button
          className="mt-5 h-11 rounded-xl px-5 font-semibold"
          disabled={applied}
          onClick={() => {
            setApplied(true);
            toast.success("Solicitud enviada", "Te escribiremos por WhatsApp para conocer tu canal.");
          }}
        >
          {applied ? "Solicitud enviada" : "Quiero ser embajador"}
        </Button>
      </section>
    </div>
  );
}
