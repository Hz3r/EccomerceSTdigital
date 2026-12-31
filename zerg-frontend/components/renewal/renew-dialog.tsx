"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, CheckCircle2, Flame, Loader2, Lock, Sparkles, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ProductCover } from "@/components/product/product-cover";
import { Coins } from "@/components/rewards/coin";
import { formatPrice } from "@/lib/catalog";
import { USE_MOCKS, renewSubscription as requestRenewal } from "@/lib/api";
import { apiErrorMessage } from "@/lib/auth-redirect";
import { COIN } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import {
  EARLY_BONUS,
  LOYAL_DISCOUNT,
  LOYAL_STREAK,
  dateIn,
  formatDate,
  productOf,
  renewalQuote,
  statusText,
  type DemoSubscription,
} from "@/lib/demo/subscriptions-data";
import { cn } from "@/lib/utils";

/** Renovación en 1 clic: elegir duración, ver el bono y pagar con el método guardado. */
export function RenewDialog({ sub, onClose }: { sub: DemoSubscription | null; onClose: () => void }) {
  return (
    <Dialog open={sub !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">{sub && <RenewForm key={sub.id} sub={sub} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function RenewForm({ sub, onClose }: { sub: DemoSubscription; onClose: () => void }) {
  const { renewSubscription, refreshSubscriptions } = useDemoRewards();
  const router = useRouter();
  const [error, setError] = useState("");
  const product = productOf(sub);
  const plans = product.plans ?? [];
  const [planIndex, setPlanIndex] = useState(Math.min(sub.planIndex, plans.length - 1));
  const [stage, setStage] = useState<"choose" | "paying" | "done">("choose");
  // Lo que se pagó, para la pantalla final (la suscripción ya cambió al terminar)
  const [receipt, setReceipt] = useState<{ dias: number; zcoins: number; precio: number } | null>(null);

  const plan = plans[planIndex];
  const quote = renewalQuote(sub, plan);
  const monthlyBase = plans[0].precio / Math.max(1, parseInt(plans[0].duracion, 10) || 1);
  const expired = sub.diasRestantes < 0;

  const pay = async () => {
    setStage("paying");
    // Con backend: se crea el pedido de renovación y se pasa a pagarlo
    if (!USE_MOCKS) {
      setError("");
      try {
        const order = await requestRenewal(sub.id, plan.id);
        refreshSubscriptions();
        onClose();
        router.push(`/pago/${order.numeroOrden}`);
      } catch (err) {
        setError(apiErrorMessage(err, "No pudimos crear tu renovación. Inténtalo de nuevo en unos segundos."));
        setStage("choose");
      }
      return;
    }
    setTimeout(() => {
      setReceipt({ dias: quote.nuevosDias, zcoins: quote.zcoins, precio: quote.precio });
      renewSubscription(sub.id, { planIndex, diasRestantes: quote.nuevosDias, zcoins: quote.zcoins, titulo: `Renovación · ${product.nombre} ${plan.duracion}` });
      setStage("done");
    }, 1100);
  };

  if (stage === "done" && receipt) {
    return (
      <div role="status" aria-live="polite" className="flex flex-col items-center py-2 text-center">
        <span className="animate-prize-pop flex size-20 items-center justify-center rounded-full bg-brand/15">
          <CheckCircle2 className="size-10 text-brand-strong" />
        </span>
        <DialogTitle className="mt-4 text-xl font-extrabold">¡Renovación lista!</DialogTitle>
        <DialogDescription className="mt-1">
          {product.nombre} sigue activo hasta el <b className="text-foreground">{formatDate(dateIn(receipt.dias))}</b>. Tus accesos no cambian.
        </DialogDescription>
        <dl className="mt-5 grid w-full grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-muted/60 p-3">
            <dt className="text-xs text-muted-foreground">Pagaste</dt>
            <dd className="text-base font-bold">{formatPrice(receipt.precio)}</dd>
          </div>
          <div className="rounded-xl bg-brand-yellow/15 p-3">
            <dt className="text-xs text-muted-foreground">Ganaste</dt>
            <dd>
              <Coins amount={receipt.zcoins} signed className="text-base" />
            </dd>
          </div>
        </dl>
        <Button className="mt-5 h-11 w-full rounded-xl font-semibold" onClick={onClose}>
          Listo
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="flex gap-4">
        <ProductCover product={product} variant="tarjeta" size="sm" className="size-20 shrink-0 rounded-xl" />
        <DialogHeader className="min-w-0 text-left">
          <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">{expired ? "Reactivar" : "Renovar"}</p>
          <DialogTitle className="text-lg font-extrabold">{product.nombre}</DialogTitle>
          <DialogDescription>
            {statusText(sub.diasRestantes)} · {sub.perfil}. {expired ? "Al reactivarla recibes accesos nuevos." : "Conservas el mismo perfil y tus accesos."}
          </DialogDescription>
        </DialogHeader>
      </div>

      <fieldset>
        <legend className="text-sm font-semibold">¿Por cuánto tiempo?</legend>
        <div className="mt-2 space-y-2">
          {plans.map((option, i) => {
            const q = renewalQuote(sub, option);
            const saving = Math.round((1 - q.mensual / monthlyBase) * 100);
            const selected = i === planIndex;
            return (
              <label
                key={option.id}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                  selected ? "border-brand bg-brand/10" : "border-border hover:border-brand/50"
                )}
              >
                <input type="radio" name="plan" className="sr-only" checked={selected} onChange={() => setPlanIndex(i)} />
                <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border-2", selected ? "border-brand bg-brand text-brand-ink" : "border-muted-foreground/40")}>
                  {selected && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-bold">
                    {option.duracion}
                    {i === sub.planIndex && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">Tu plan actual</span>}
                    {saving > 0 && <span className="rounded-full bg-brand-yellow px-2 py-0.5 text-[10px] font-bold text-brand-ink">Ahorras {saving}%</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatPrice(q.mensual)} al mes · ganas {q.zcoins} {COIN}
                  </span>
                </span>
                <span className="text-right font-bold tabular-nums">{formatPrice(q.precio)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <ul className="space-y-2 rounded-xl bg-muted/50 p-3 text-sm">
        <li className="flex items-start gap-2">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-brand-strong" />
          <span>
            Nueva fecha de vencimiento: <b>{formatDate(dateIn(quote.nuevosDias))}</b>
            {sub.diasRestantes > 0 && <span className="text-muted-foreground"> (se suman tus {sub.diasRestantes} días restantes)</span>}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-yellow" />
          {quote.aTiempo ? (
            <span>
              Bono por renovar a tiempo: <Coins amount={quote.bono} signed /> <span className="text-muted-foreground">(+{EARLY_BONUS * 100}% de {COIN})</span>
            </span>
          ) : (
            <span className="text-muted-foreground">Renueva antes del vencimiento la próxima vez y gana +{EARLY_BONUS * 100}% de {COIN}.</span>
          )}
        </li>
        <li className="flex items-start gap-2">
          <Flame className="mt-0.5 size-4 shrink-0 text-orange-500" />
          {!USE_MOCKS ? (
            quote.aTiempo ? (
              <span>Será tu renovación n.º {sub.racha + 1} seguida.</span>
            ) : (
              <span className="text-muted-foreground">Tu racha de renovaciones empieza de nuevo.</span>
            )
          ) : quote.descuentoFiel > 0 ? (
            <span>
              Precio de cliente fiel: <b>−{formatPrice(quote.descuentoFiel)}</b> por tus {sub.racha} renovaciones seguidas.
            </span>
          ) : quote.aTiempo ? (
            <span>
              Será tu renovación n.º {sub.racha + 1} seguida. A las {LOYAL_STREAK} tienes {LOYAL_DISCOUNT * 100}% de descuento fijo.
            </span>
          ) : (
            <span className="text-muted-foreground">Tu racha de renovaciones empieza de nuevo.</span>
          )}
        </li>
      </ul>

      <div className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm">
        <span className="flex items-center gap-2">
          <Zap className="size-4 text-brand-strong" />
          {USE_MOCKS ? (
            <span>
              Pagas con <b>Yape</b> <span className="text-muted-foreground">· 987 ••• 321</span>
            </span>
          ) : (
            <span>Usamos los datos de tu pedido anterior. Pagas en el siguiente paso.</span>
          )}
        </span>
        {USE_MOCKS && (
          <button type="button" className="text-xs font-semibold text-brand-strong hover:underline">
            Cambiar
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {error}
        </p>
      )}

      <Button className="h-12 rounded-xl text-base font-semibold" disabled={stage === "paying"} onClick={pay}>
        {stage === "paying" ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Procesando…
          </>
        ) : (
          <>
            <Lock className="size-4" />
            {USE_MOCKS ? `${expired ? "Reactivar" : "Renovar"} en 1 clic` : "Continuar al pago"} · {formatPrice(quote.precio)}
          </>
        )}
      </Button>
    </>
  );
}
