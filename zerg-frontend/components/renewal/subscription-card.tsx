"use client";

import Link from "next/link";
import { Flame, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductCover } from "@/components/product/product-cover";
import { DAYS_PER_MONTH, EARLY_BONUS, dateIn, formatDate, monthsOf, planOf, productOf, statusOf, statusText, type DemoSubscription, type SubStatus } from "@/lib/demo/subscriptions-data";
import { cn } from "@/lib/utils";

const TONE: Record<SubStatus, { pill: string; bar: string; border: string }> = {
  vencido: { pill: "bg-destructive/15 text-destructive", bar: "bg-destructive", border: "border-destructive/40" },
  hoy: { pill: "bg-destructive/15 text-destructive", bar: "bg-destructive", border: "border-destructive/40" },
  urgente: { pill: "bg-orange-500/15 text-orange-600 dark:text-orange-400", bar: "bg-orange-500", border: "border-orange-500/50" },
  pronto: { pill: "bg-brand-yellow/25 text-foreground", bar: "bg-brand-yellow", border: "border-brand-yellow/60" },
  activo: { pill: "bg-brand/15 text-brand-strong", bar: "bg-brand", border: "" },
};

/** Una suscripción del cliente: cuánto le queda y el botón para renovarla. */
export function SubscriptionCard({ sub, onRenew }: { sub: DemoSubscription; onRenew: (sub: DemoSubscription) => void }) {
  const product = productOf(sub);
  const plan = planOf(sub);
  const status = statusOf(sub.diasRestantes);
  const tone = TONE[status];
  const total = monthsOf(plan) * DAYS_PER_MONTH;
  const left = Math.max(0, Math.min(100, (sub.diasRestantes / total) * 100));
  const expired = status === "vencido";

  return (
    <article className={cn("flex flex-col gap-4 rounded-3xl border bg-card p-4 sm:flex-row sm:items-center", tone.border)}>
      {/* Portada y datos van siempre en una fila; en móvil los botones quedan debajo */}
      <div className="flex min-w-0 flex-1 items-start gap-4 sm:items-center">
      <ProductCover product={product} variant="tarjeta" size="sm" className={cn("size-20 shrink-0 rounded-2xl", expired && "grayscale")} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="font-bold">{product.nombre}</h3>
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", tone.pill)}>{statusText(sub.diasRestantes)}</span>
          {sub.racha >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/10 px-2 py-0.5 text-[11px] font-semibold text-orange-600 dark:text-orange-400">
              <Flame className="size-3" />
              {sub.racha} renovaciones seguidas
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {plan.duracion} · {sub.perfil}
        </p>

        <div
          role="progressbar"
          aria-label={`Tiempo restante de ${product.nombre}`}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={Math.max(0, Math.min(total, sub.diasRestantes))}
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className={cn("h-full rounded-full", tone.bar)} style={{ width: `${left}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {sub.renovacion ? (
            <>
              <b className="text-foreground">Renovación en proceso</b> · pedido {sub.renovacion}. Tu nueva fecha aparece aquí cuando la confirmemos.
            </>
          ) : expired ? (
            <>Venció el {formatDate(dateIn(sub.diasRestantes))}. Reactívala y vuelve a disfrutarla hoy mismo.</>
          ) : (
            <>
              Hasta el {formatDate(dateIn(sub.diasRestantes))}
              {status !== "activo" && <b className="text-foreground"> · Renueva a tiempo y gana +{EARLY_BONUS * 100}% de Zcoins</b>}
            </>
          )}
        </p>
      </div>
      </div>

      <div className="flex shrink-0 flex-row gap-2 sm:w-40 sm:flex-col">
        {sub.renovacion ? (
          // La renovación ya está pedida: falta pagarla o que la entreguemos
          <Button className="h-10 flex-1 rounded-xl font-semibold sm:flex-none" render={<Link href={`/pago/${sub.renovacion}`} />} nativeButton={false}>
            <RefreshCw className="size-4" />
            Ver renovación
          </Button>
        ) : (
          <Button
            className={cn("h-10 flex-1 rounded-xl font-semibold sm:flex-none", status === "activo" && "bg-secondary text-secondary-foreground hover:bg-secondary/80")}
            onClick={() => onRenew(sub)}
          >
            <RefreshCw className="size-4" />
            {expired ? "Reactivar" : status === "activo" ? "Extender" : "Renovar"}
          </Button>
        )}
        {!expired && (
          <Button variant="outline" className="h-10 flex-1 rounded-xl sm:flex-none" render={<Link href="/account?tab=suscripciones" />} nativeButton={false}>
            <KeyRound className="size-4" />
            Ver accesos
          </Button>
        )}
        {!expired && (
          <Link href="/ayuda/garantia" className="hidden items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground sm:inline-flex">
            <ShieldCheck className="size-3.5 text-brand-strong" />
            ¿Falla? Te la reponemos
          </Link>
        )}
      </div>
    </article>
  );
}
