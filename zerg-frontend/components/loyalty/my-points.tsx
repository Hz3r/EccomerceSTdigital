"use client";

import Link from "next/link";
import { Coins, Loader2, Trophy } from "lucide-react";
import { formatPrice } from "@/lib/catalog";
import { formatPoints, useLoyalty, useLoyaltyRules, type PointMovementType } from "@/lib/loyalty";
import { cn } from "@/lib/utils";
import { InviteFriends } from "@/components/loyalty/invite-friends";

const TYPE_LABEL: Record<PointMovementType, string> = {
  COMPRA: "Compra",
  BONO: "Bono",
  CANJE: "Canje",
  DEVOLUCION: "Devolución",
  REVERSA: "Anulación",
  VENCIMIENTO: "Vencimiento",
  AJUSTE: "Ajuste",
};

const date = (iso: string) => new Date(iso).toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" });

// "Mis puntos": saldo, nivel con su progreso e historial de movimientos.
export function MyPoints() {
  const rules = useLoyaltyRules();
  const { summary } = useLoyalty();

  if (rules === null) {
    return <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">El programa de puntos no está disponible por ahora.</p>;
  }
  if (!rules || !summary) {
    return (
      <div className="flex h-32 items-center justify-center">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const { nivel, siguienteNivel } = summary;
  const span = siguienteNivel ? siguienteNivel.gastoMinimo - nivel.gastoMinimo : 0;
  const progress = siguienteNivel && span > 0 ? Math.min(100, Math.max(0, ((summary.gasto12Meses - nivel.gastoMinimo) / span) * 100)) : 100;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-3xl bg-brand-mint p-5 ring-1 ring-brand/15">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
            <Coins className="size-4 text-brand-yellow" />
            Tu saldo
          </p>
          <p className="mt-2 text-4xl font-black tracking-tight tabular-nums">{formatPoints(summary.saldo)}</p>
          <p className="text-sm text-muted-foreground">
            {rules.nombreMoneda} · equivalen a <b className="text-foreground">{formatPrice(summary.valor)}</b> de descuento
          </p>
          <p className="mt-3 text-xs text-muted-foreground">
            {summary.puedeCanjear
              ? "Úsalos como descuento al confirmar tu próximo pedido."
              : `Podrás canjear desde ${formatPoints(rules.canjeMinimo)} ${rules.nombreMoneda}.`}
            {summary.venceEn && ` Vencen el ${date(summary.venceEn)} si no compras antes.`}
          </p>
        </div>

        <div className="rounded-3xl border bg-card p-5">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
            <Trophy className="size-4 text-brand-strong" />
            Tu nivel
          </p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight">{nivel.nombre}</p>
          <p className="text-sm text-muted-foreground">Ganas {nivel.puntosPorSol} {rules.nombreMoneda} por cada sol.</p>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            aria-label="Progreso al siguiente nivel"
            className="mt-4 h-2 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-brand" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {siguienteNivel ? (
              <>
                Te faltan <b className="text-foreground">{formatPrice(summary.faltaParaSiguiente)}</b> en compras para {siguienteNivel.nombre} (
                {siguienteNivel.puntosPorSol} por sol).
              </>
            ) : (
              "Estás en el nivel más alto. ¡Gracias por tu preferencia!"
            )}
          </p>
        </div>
      </div>

      <InviteFriends coin={rules.nombreMoneda} />

      <div className="rounded-3xl border bg-card">
        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          <h3 className="font-bold">Historial</h3>
          <Link href="/recompensas" className="text-sm font-medium text-brand-strong hover:underline">
            Cómo ganar más
          </Link>
        </div>
        {summary.movimientos.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            Aún no tienes movimientos. Ganas puntos cuando recibes un pedido.
          </p>
        ) : (
          <ul className="mt-3 divide-y">
            {summary.movimientos.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{m.descripcion}</p>
                  <p className="text-xs text-muted-foreground">
                    {TYPE_LABEL[m.tipo]} · {date(m.creadoEn)}
                  </p>
                </div>
                <span className={cn("shrink-0 font-bold tabular-nums", m.puntos > 0 ? "text-brand-strong" : "text-muted-foreground")}>
                  {m.puntos > 0 ? "+" : "−"}
                  {formatPoints(Math.abs(m.puntos))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
