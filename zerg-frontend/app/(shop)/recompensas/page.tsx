"use client";

import Link from "next/link";
import { Coins, Gift, Loader2, MessageCircle, ShoppingBag, Star, Trophy, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { formatPrice } from "@/lib/catalog";
import { formatPoints, useLoyalty, useLoyaltyRules } from "@/lib/loyalty";
import { cn } from "@/lib/utils";

// Página pública del programa de puntos: cómo se ganan, niveles y cómo se canjean.
export default function RewardsPage() {
  const rules = useLoyaltyRules();
  const { user } = useAuth();
  const { summary } = useLoyalty();

  if (rules === undefined) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (rules === null) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center md:px-6">
        <h1 className="text-2xl font-extrabold tracking-tight">Programa de recompensas</h1>
        <p className="mt-2 text-muted-foreground">El programa no está disponible por ahora. Vuelve pronto.</p>
        <Button className="mt-6 rounded-lg" render={<Link href="/products" />} nativeButton={false}>
          Ver productos
        </Button>
      </div>
    );
  }

  const coin = rules.nombreMoneda;
  const base = rules.niveles[0];
  const ways = [
    { icon: ShoppingBag, title: "Compra", text: `${base?.puntosPorSol ?? 0} ${coin} por cada sol, y más al subir de nivel.`, points: null },
    { icon: Gift, title: "Tu primera compra", text: "Un bono de bienvenida al recibir tu primer pedido.", points: rules.bonos.primeraCompra },
    { icon: Star, title: "Deja tu reseña", text: "Por cada producto comprado que reseñes, cuando se publique.", points: rules.bonos.resena },
    { icon: UserPlus, title: "Invita a un amigo", text: "Cuando tu amigo reciba su primera compra. Tu enlace está en Mi cuenta → Puntos.", points: rules.bonos.referidor },
    { icon: MessageCircle, title: "Verifica tu WhatsApp", text: "Una sola vez, al confirmar tu número.", points: rules.bonos.whatsapp },
  ].filter((w) => w.points === null || w.points > 0);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 md:px-6 md:py-14">
      <header className="rounded-3xl bg-brand-mint p-6 ring-1 ring-brand/15 md:p-10">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-yellow/20 px-3 py-1 text-xs font-bold uppercase tracking-widest">
          <Coins className="size-3.5" />
          {coin}
        </p>
        <h1 className="mt-4 max-w-2xl text-3xl font-extrabold tracking-tight text-balance md:text-5xl">Cada compra te acerca a la siguiente</h1>
        <p className="mt-3 max-w-xl text-muted-foreground">
          Gana {coin} con cada pedido y canjéalos como descuento: {formatPoints(rules.puntosPorSolDescuento)} {coin} = {formatPrice(1)}.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {user ? (
            <Button className="h-11 rounded-xl px-5 font-semibold" render={<Link href="/account?tab=puntos" />} nativeButton={false}>
              {summary ? `Tienes ${formatPoints(summary.saldo)} ${coin}` : "Ver mis puntos"}
            </Button>
          ) : (
            <Button className="h-11 rounded-xl px-5 font-semibold" render={<Link href="/register?redirect=%2Frecompensas" />} nativeButton={false}>
              Crear mi cuenta
            </Button>
          )}
          <Button variant="outline" className="h-11 rounded-xl px-5" render={<Link href="/products" />} nativeButton={false}>
            Ver productos
          </Button>
        </div>
      </header>

      <section className="mt-12">
        <h2 className="text-2xl font-extrabold tracking-tight">Cómo ganas {coin}</h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ways.map(({ icon: Icon, title, text, points }) => (
            <li key={title} className="rounded-2xl border bg-card p-5">
              <span className="flex size-10 items-center justify-center rounded-xl bg-brand/15">
                <Icon className="size-5 text-brand-strong" />
              </span>
              <p className="mt-4 font-semibold">{title}</p>
              {points !== null && <p className="text-lg font-black tracking-tight text-brand-strong">+{formatPoints(points)}</p>}
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">Los puntos de una compra se acreditan cuando recibes tu pedido.</p>
      </section>

      <section className="mt-12">
        <h2 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight">
          <Trophy className="size-6 text-brand-strong" />
          Niveles
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Tu nivel depende de lo que compraste en los últimos 12 meses.</p>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {rules.niveles.map((level) => {
            const current = summary?.nivel.clave === level.clave;
            return (
              <li key={level.clave} className={cn("rounded-2xl border bg-card p-5", current && "border-brand ring-2 ring-brand/30")}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-lg font-extrabold tracking-tight">{level.nombre}</p>
                  {current && <span className="rounded-full bg-brand px-2 py-0.5 text-xs font-bold text-brand-ink">Tu nivel</span>}
                </div>
                <p className="text-sm text-muted-foreground">
                  {level.gastoMinimo > 0 ? `Desde ${formatPrice(level.gastoMinimo)} al año` : "Al registrarte"}
                </p>
                <p className="mt-3 text-2xl font-black tracking-tight">
                  {level.puntosPorSol} <span className="text-sm font-semibold text-muted-foreground">por sol</span>
                </p>
                <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                  {level.beneficios.map((b) => (
                    <li key={b}>· {b}</li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-12 rounded-3xl border bg-card p-6 md:p-8">
        <h2 className="text-2xl font-extrabold tracking-tight">Cómo los canjeas</h2>
        <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
          <li>· Al confirmar tu pedido, activa “Usar mis {coin}” y el descuento se aplica al instante.</li>
          <li>
            · Puedes canjear desde {formatPoints(rules.canjeMinimo)} {coin} y pagar con puntos hasta el {rules.canjeMaxPorcentaje}% de cada pedido.
          </li>
          {rules.mesesVencimiento > 0 && <li>· Tus puntos vencen si pasas {rules.mesesVencimiento} meses sin comprar. Cada compra reinicia el plazo.</li>}
          <li>· Si un pedido se cancela, recuperas los puntos que usaste y se retiran los que habías ganado con él.</li>
        </ul>
      </section>
    </div>
  );
}
