import Link from "next/link";
import { ArrowRight, Headphones, Percent, RefreshCw, ShieldCheck, Store, Users } from "lucide-react";

export function GrowWithZerg() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <GrowCard
          icon={Users}
          eyebrow="Programa de referidos"
          title="Gana 500 Zcoins por cada amigo que compre"
          text="Comparte tu enlace: tu amigo recibe 300 Zcoins de bienvenida y tú 500 cuando hace su primera compra."
          cta="Quiero mi enlace"
          tone="dark"
          href="/referidos"
        />
        <GrowCard
          icon={Store}
          eyebrow="Distribuidores"
          title="Arma tu negocio con precios por mayor"
          text="Stock permanente, panel de pedidos y soporte prioritario para revendedores."
          cta="Ser distribuidor"
          tone="brand"
        />
      </div>

      {/* Compra protegida */}
      <section className="relative isolate overflow-hidden rounded-3xl bg-surface-ink p-6 text-white md:p-8">
        <div>
          <div>
            <h3 className="text-2xl leading-tight font-extrabold tracking-tight md:text-3xl">
              Compra tranquilo con <span className="text-brand">ZERG Shield</span>
            </h3>
            <p className="mt-3 max-w-lg text-sm text-white/70">
              Cada compra está protegida desde el pago hasta el último día de tu plan.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {[
                { icon: ShieldCheck, title: "Pago protegido", text: "Si no recibes tu acceso, te devolvemos el dinero." },
                { icon: RefreshCw, title: "Reemplazo gratis", text: "Si algo falla durante tu plan, lo cambiamos sin costo." },
                { icon: Headphones, title: "Soporte real", text: "Personas reales por WhatsApp todos los días." },
              ].map(({ icon: Icon, title, text }) => (
                <div key={title} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
                  <Icon className="size-5 text-brand" />
                  <p className="mt-3 text-sm font-bold">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-white/60">{text}</p>
                </div>
              ))}
            </div>
          </div>

        </div>
      </section>
    </div>
  );
}

function GrowCard({
  icon: Icon,
  eyebrow,
  title,
  text,
  cta,
  tone,
  href = "#",
}: {
  icon: React.ComponentType<{ className?: string }>;
  eyebrow: string;
  title: string;
  text: string;
  cta: string;
  tone: "dark" | "brand";
  href?: string;
}) {
  return (
    <Link
      href={href}
      className="group relative flex min-h-52 flex-col justify-between overflow-hidden rounded-3xl border bg-card p-6 transition-colors hover:border-foreground/25 md:p-8"
    >
      <Icon className="absolute -right-4 -bottom-4 size-36 text-muted" />
      <div className="relative">
        <p className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
          <Percent className="size-3.5" />
          {eyebrow}
        </p>
        <h3 className="mt-2 max-w-sm text-2xl font-extrabold tracking-tight">{title}</h3>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">{text}</p>
      </div>
      <span
        className={
          "relative mt-6 inline-flex w-fit items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold " +
          (tone === "dark" ? "bg-brand text-brand-ink" : "bg-muted text-foreground")
        }
      >
        {cta}
        <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
