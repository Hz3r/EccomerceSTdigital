"use client";

import Link from "next/link";
import { BrandIcon } from "@/components/brand/logo";
import { ArrowRight, Check, Headphones, RefreshCw, ShieldCheck, Store, Users } from "lucide-react";
import { CoinIcon } from "@/components/rewards/coin";
import { useSite } from "@/hooks/useSiteSettings";
import { useQuality } from "@/lib/perf";
import { cn } from "@/lib/utils";

const GUARANTEES = [
  { icon: ShieldCheck, title: "Pago protegido", text: "Si no recibes tu acceso, te devolvemos el dinero." },
  { icon: RefreshCw, title: "Reemplazo gratis", text: "Si algo falla durante tu plan, lo cambiamos sin costo." },
  { icon: Headphones, title: "Soporte real", text: "Personas reales por WhatsApp todos los días." },
];

/** Compra protegida: las tres garantías junto al emblema de la marca. */
export function ZergShield() {
  const float = useQuality() !== "baja";
  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-surface-ink p-6 text-white ring-1 ring-white/10 md:p-10">
      <div className="absolute inset-0 -z-10 bg-grid-soft opacity-60" />
      <div className="absolute top-1/2 right-10 -z-10 size-80 -translate-y-1/2 rounded-full bg-brand/25 blur-3xl" />
      <div className="grid items-center gap-8 md:grid-cols-[1.5fr_1fr]">
        <div>
          <h3 className="text-2xl leading-tight font-extrabold tracking-tight md:text-4xl">
            Compra tranquilo con <span className="text-brand-bright">ZERG Shield</span>
          </h3>
          <p className="mt-3 max-w-lg text-sm text-white/70 md:text-base">
            Cada compra está protegida desde el pago hasta el último día de tu plan.
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {GUARANTEES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                <span className="flex size-10 items-center justify-center rounded-xl bg-brand/20 text-brand-bright ring-1 ring-brand/40">
                  <Icon className="size-5" />
                </span>
                <p className="mt-3 font-bold">{title}</p>
                <p className="mt-1 text-sm leading-relaxed text-white/65">{text}</p>
              </div>
            ))}
          </div>
        </div>

        {/* El emblema flota despacio; los rombos van a destiempo. Oculto en móvil, así que allí no cuesta nada. */}
        <div className="relative mx-auto hidden aspect-square w-full max-w-[17rem] md:block">
          <div className="absolute inset-4 rounded-full bg-brand-neon/20 blur-2xl" />
          <div className={cn("size-full", float && "rank-float")}>
            <BrandIcon className="relative size-full rounded-full object-cover shadow-[0_0_80px_-10px_var(--brand-neon)]" />
          </div>
          <span aria-hidden style={{ animationDelay: "-1.3s" }} className={cn("absolute top-6 -left-3 size-8 rotate-45 rounded-md bg-brand-yellow shadow-lg", float && "rank-float")} />
          <span aria-hidden style={{ animationDelay: "-2.6s" }} className={cn("absolute -right-2 bottom-16 size-6 rotate-45 rounded-md bg-brand-neon", float && "rank-float")} />
          <span aria-hidden style={{ animationDelay: "-0.6s" }} className={cn("absolute right-10 -bottom-1 size-4 rotate-45 rounded bg-brand-yellow", float && "rank-float")} />
        </div>
      </div>
    </section>
  );
}

/** Dos formas de ganar con la tienda: invitar amigos o revender. */
export function GrowWithZerg() {
  const { contacto } = useSite().settings;
  const whatsapp = contacto.whatsapp.replace(/\D/g, "");
  const dealerText = "Hola, quiero ser distribuidor.";
  const dealerHref = whatsapp
    ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(dealerText)}`
    : contacto.email
      ? `mailto:${contacto.email}?subject=${encodeURIComponent("Quiero ser distribuidor")}`
      : undefined;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <GrowCard
        icon={Users}
        label="Programa de referidos"
        title="Invita a un amigo y ganan los dos"
        text="Comparte tu enlace. Los Zcoins llegan cuando tu amigo hace su primera compra."
        cta="Quiero mi enlace"
        tone="dark"
        href="/referidos"
      >
        <div className="grid max-w-md grid-cols-2 gap-3">
          {[
            { who: "Tú ganas", coins: "500", note: "por cada amigo" },
            { who: "Tu amigo recibe", coins: "300", note: "de bienvenida" },
          ].map((r) => (
            <div key={r.who} className="rounded-2xl bg-white/6 p-4 ring-1 ring-white/10">
              <p className="text-xs text-white/60">{r.who}</p>
              <p className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold tabular-nums">
                <CoinIcon className="size-5" />
                {r.coins}
              </p>
              <p className="text-xs text-white/60">Zcoins {r.note}</p>
            </div>
          ))}
        </div>
      </GrowCard>

      <GrowCard
        icon={Store}
        label="Distribuidores"
        title="Arma tu negocio con precios por mayor"
        text="Para revendedores que compran por volumen."
        cta={whatsapp ? "Hablar por WhatsApp" : "Ser distribuidor"}
        tone="brand"
        href={dealerHref}
      >
        <ul className="space-y-2 text-sm font-medium">
          {["Stock permanente", "Panel de pedidos", "Soporte prioritario"].map((item) => (
            <li key={item} className="flex items-center gap-2.5">
              <span className="flex size-5 items-center justify-center rounded-full bg-brand-ink text-white">
                <Check className="size-3" strokeWidth={3} />
              </span>
              {item}
            </li>
          ))}
        </ul>
      </GrowCard>
    </div>
  );
}

function GrowCard({
  icon: Icon,
  label,
  title,
  text,
  cta,
  tone,
  href,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  title: string;
  text: string;
  cta: string;
  tone: "dark" | "brand";
  /** Sin destino (p. ej. contacto sin configurar) la tarjeta se muestra sin botón. */
  href?: string;
  children: React.ReactNode;
}) {
  const dark = tone === "dark";
  const className = cn(
    "group relative isolate flex flex-col overflow-hidden rounded-3xl p-6 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none md:p-8",
    dark ? "bg-[linear-gradient(130deg,#0b2236,#071512_70%)] text-white ring-1 ring-white/10" : "bg-brand-gradient text-brand-ink"
  );
  const body = (
    <>
      <div className="absolute inset-y-0 right-0 -z-10 w-1/2 bg-checker opacity-50 [mask-image:linear-gradient(to_left,black,transparent)]" />
      <p className="inline-flex items-center gap-2 text-sm font-semibold opacity-80">
        <Icon className="size-4" />
        {label}
      </p>
      <h3 className="mt-3 max-w-lg text-2xl font-extrabold tracking-tight text-balance md:text-3xl">{title}</h3>
      <p className="mt-2 max-w-md text-sm opacity-75">{text}</p>
      <div className="mt-5 flex-1">{children}</div>
      {href && (
        <span
          className={cn(
            "mt-6 inline-flex w-fit items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold",
            dark ? "bg-brand text-brand-ink" : "bg-brand-ink text-white"
          )}
        >
          {cta}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      )}
    </>
  );
  if (!href) return <div className={className}>{body}</div>;
  return href.startsWith("/") ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {body}
    </a>
  );
}
