"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, KeyRound, Mail, MessageCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SubscriptionCard } from "@/components/renewal/subscription-card";
import { RenewDialog } from "@/components/renewal/renew-dialog";
import { formatPrice } from "@/lib/catalog";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { EARLY_BONUS, LIVE_REMINDERS, REMINDERS, monthsOf, needsAttention, planOf, productOf, type DemoSubscription } from "@/lib/demo/subscriptions-data";
import { USE_MOCKS } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";

const CHANNEL_ICON: Record<string, typeof Mail> = { Correo: Mail, WhatsApp: MessageCircle, "WhatsApp y web": Bell };

// Mis suscripciones: qué tiene activo el cliente, cuánto le queda a cada una y la renovación en 1 clic.
export default function SubscriptionsPage() {
  const { profile, subscriptions, signedIn } = useDemoRewards();
  const { user } = useAuth();
  // Con backend: los avisos que se envían de verdad y el nombre de la cuenta
  const reminders = USE_MOCKS ? REMINDERS : LIVE_REMINDERS;
  const firstName = USE_MOCKS ? profile.nombre : (user?.nombre.split(" ")[0] ?? "");
  const [renewing, setRenewing] = useState<DemoSubscription | null>(null);

  const attention = subscriptions.filter(needsAttention).sort((a, b) => a.diasRestantes - b.diasRestantes);
  const active = subscriptions.filter((s) => !needsAttention(s)).sort((a, b) => a.diasRestantes - b.diasRestantes);
  const running = subscriptions.filter((s) => s.diasRestantes >= 0);
  const monthly = running.reduce((sum, s) => sum + planOf(s).precio / monthsOf(planOf(s)), 0);
  // La que el cliente verá en el mensaje de ejemplo
  const sample = attention.find((s) => s.diasRestantes >= 0) ?? running[0];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Mis suscripciones</h1>
      <p className="mt-1 text-sm text-muted-foreground">Todo lo que tienes activo, cuánto le queda y cómo renovarlo sin perder tu perfil.</p>

      {subscriptions.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-3xl border border-dashed px-6 py-14 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-brand/15 text-brand-strong">
            <KeyRound className="size-6" />
          </span>
          <p className="mt-4 font-bold">{signedIn ? "Aún no tienes suscripciones" : "Inicia sesión para ver tus suscripciones"}</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            Cuando compres un plan aparecerá aquí con su fecha de vencimiento y te avisaremos antes de que se acabe.
          </p>
          <Button className="mt-5 rounded-xl" render={<Link href={signedIn ? "/products" : "/login?redirect=%2Fsuscripciones"} />} nativeButton={false}>
            {signedIn ? "Ver productos" : "Ingresar"}
          </Button>
        </div>
      ) : (
        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div>
          <dl className="grid grid-cols-3 gap-3">
            {[
              ["Activas", String(running.length)],
              ["Por renovar", String(attention.length)],
              ["Al mes", formatPrice(monthly)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border bg-card px-3 py-4 text-center">
                <dd className="text-lg font-black tracking-tight whitespace-nowrap tabular-nums sm:text-2xl">{value}</dd>
                <dt className="text-xs text-muted-foreground">{label}</dt>
              </div>
            ))}
          </dl>

          {attention.length > 0 && (
            <section aria-labelledby="atencion-title" className="mt-8">
              <h2 id="atencion-title" className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
                <RefreshCw className="size-4 text-orange-500" />
                Renueva pronto
              </h2>
              <p className="text-sm text-muted-foreground">
                Si renuevas antes de que venza conservas tu perfil y ganas +{EARLY_BONUS * 100}% de Zcoins.
              </p>
              <div className="mt-3 space-y-3">
                {attention.map((sub) => (
                  <SubscriptionCard key={sub.id} sub={sub} onRenew={setRenewing} />
                ))}
              </div>
            </section>
          )}

          {active.length > 0 && (
            <section aria-labelledby="activas-title" className="mt-8">
              <h2 id="activas-title" className="text-lg font-extrabold tracking-tight">
                Al día
              </h2>
              <div className="mt-3 space-y-3">
                {active.map((sub) => (
                  <SubscriptionCard key={sub.id} sub={sub} onRenew={setRenewing} />
                ))}
              </div>
            </section>
          )}

          </div>

          {/* Columna lateral: cómo avisamos y la garantía. Acompaña al bajar en escritorio. */}
          <aside className="space-y-4 self-start lg:sticky lg:top-36">
          <section aria-labelledby="avisos-title" className="rounded-3xl border bg-card p-6">
            <div>
              <h2 id="avisos-title" className="text-lg font-extrabold tracking-tight">
                Te avisamos antes de que venza
              </h2>
              <p className="text-sm text-muted-foreground">No tienes que estar pendiente de las fechas: te escribimos nosotros.</p>
              <ol className="mt-4 space-y-3">
                {reminders.map((reminder) => {
                  const Icon = CHANNEL_ICON[reminder.canal] ?? Bell;
                  return (
                    <li key={reminder.cuando} className="flex gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-brand-strong">
                        <Icon className="size-4" />
                      </span>
                      <span className="text-sm">
                        <b>{reminder.cuando}</b> <span className="text-muted-foreground">· {reminder.canal}</span>
                        <span className="block text-muted-foreground">{reminder.texto}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            {sample && (
              <figure className="mt-5">
                <figcaption className="mb-2 text-xs font-semibold text-muted-foreground">{USE_MOCKS ? "Así se ve el aviso por WhatsApp" : "Así dice el aviso"}</figcaption>
                <div className="rounded-2xl bg-[#0b141a] p-3">
                  <div className="rounded-xl rounded-tl-none bg-[#1f2c34] p-3 text-sm leading-snug text-[#e9edef]">
                    <p>
                      Hola {firstName} 👋 Tu <b>{productOf(sample).nombre}</b> {sample.diasRestantes === 0 ? "vence hoy" : `vence en ${sample.diasRestantes} días`}.
                    </p>
                    <p className="mt-2">Renueva en 1 clic y conserva tu perfil. Si lo haces a tiempo ganas +{EARLY_BONUS * 100}% de Zcoins.</p>
                    {USE_MOCKS && <p className="mt-2 text-[#53bdeb] underline">zerg.store/renovar/{sample.id}</p>}
                    <p className="mt-1 text-right text-[10px] text-[#8696a0]">9:41 a. m.</p>
                  </div>
                </div>
              </figure>
            )}
          </section>

          <section className="flex flex-col items-start gap-3 rounded-3xl bg-brand-mint p-6 ring-1 ring-brand/15">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand/15 text-brand-strong">
              <ShieldCheck className="size-6" />
            </span>
            <div className="flex-1">
              <h2 className="font-bold">Garantía durante todo tu plan</h2>
              <p className="text-sm text-muted-foreground">Si una cuenta falla, te la reponemos sin costo. Escríbenos y lo resolvemos el mismo día.</p>
            </div>
            <Button variant="outline" className="rounded-xl" render={<Link href="/ayuda/garantia" />} nativeButton={false}>
              Cómo funciona
            </Button>
          </section>
          </aside>
        </div>
      )}

      <RenewDialog sub={renewing} onClose={() => setRenewing(null)} />
    </div>
  );
}
