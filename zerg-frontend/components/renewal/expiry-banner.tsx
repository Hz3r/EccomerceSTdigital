"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlarmClock, X } from "lucide-react";
import { RenewDialog } from "@/components/renewal/renew-dialog";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { EARLY_BONUS, needsAttention, productOf, statusText, type DemoSubscription } from "@/lib/demo/subscriptions-data";

/** Aviso en toda la tienda: la suscripción más próxima a vencer, con su botón de renovar. */
export function ExpiryBanner() {
  const { subscriptions } = useDemoRewards();
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [renewing, setRenewing] = useState<DemoSubscription | null>(null);

  // La más urgente que todavía se puede renovar a tiempo; si no hay, la vencida más reciente
  const pending = subscriptions.filter(needsAttention).sort((a, b) => Math.abs(a.diasRestantes) - Math.abs(b.diasRestantes));
  const sub = pending.find((s) => s.diasRestantes >= 0) ?? pending[0];
  const dialog = <RenewDialog sub={renewing} onClose={() => setRenewing(null)} />;

  // En la página de suscripciones ya está todo a la vista
  if (!sub || dismissed === sub.id || pathname === "/suscripciones") return dialog;
  const product = productOf(sub);
  const expired = sub.diasRestantes < 0;

  return (
    <>
      <div role="region" aria-label="Aviso de vencimiento" className="border-b bg-card">
        <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-1.5 text-[13px] md:px-6">
          <AlarmClock className="size-4 shrink-0 text-orange-500" />
          <p className="min-w-0 flex-1">
            <b>
              {product.nombre}: {statusText(sub.diasRestantes).toLowerCase()}.
            </b>{" "}
            <span className="text-muted-foreground">
              {expired ? "Reactívala hoy y sigue viendo sin perder tu perfil." : `Renueva a tiempo y gana +${EARLY_BONUS * 100}% de Zcoins.`}
              {pending.length > 1 && (
                <>
                  {" "}
                  <Link href="/suscripciones" className="underline hover:text-foreground">
                    y {pending.length - 1} más
                  </Link>
                </>
              )}
            </span>
          </p>
          <button
            type="button"
            onClick={() => setRenewing(sub)}
            className="shrink-0 rounded-full border border-orange-500/60 px-3 py-1 text-xs font-semibold text-orange-600 hover:bg-orange-500/10 dark:text-orange-400 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {expired ? "Reactivar" : "Renovar"}
          </button>
          <button
            type="button"
            aria-label="Cerrar aviso"
            onClick={() => setDismissed(sub.id)}
            className="shrink-0 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
      {dialog}
    </>
  );
}
