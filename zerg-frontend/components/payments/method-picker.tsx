"use client";

import { Bitcoin, Check, CreditCard, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { MethodLogos } from "./payment-logos";
import type { MetodoPago, PaymentMethodOption } from "@/types";

export const METHOD_INFO: Record<MetodoPago, { icon: typeof CreditCard; title: string; text: string }> = {
  DIRECTO: { icon: Smartphone, title: "Yape, Plin o transferencia", text: "Pagas desde tu app y subes la captura. Lo confirmamos en minutos." },
  IZIPAY: { icon: CreditCard, title: "Pago en línea con Izipay", text: "Tarjeta de crédito o débito y otros medios disponibles. Confirmación inmediata, sin enviar capturas." },
  BINANCE_PAY: { icon: Bitcoin, title: "Binance Pay (USDT)", text: "Paga con tu cuenta de Binance escaneando un QR." },
};

// Métodos de pago como tarjetas grandes y fáciles de elegir. Los no configurados se ven como "Próximamente".
export function MethodPicker({ methods, value, onChange, className }: {
  methods: PaymentMethodOption[];
  value: MetodoPago | null;
  onChange: (metodo: MetodoPago) => void;
  className?: string;
}) {
  // El pago directo apagado desde el admin no se muestra (no es "próximamente": se desactivó a propósito)
  const soon = methods.filter((m) => !m.disponible && m.metodo !== "DIRECTO");
  return (
    <div className={cn("grid gap-3", className)}>
    <div role="radiogroup" aria-label="Método de pago" className="grid gap-3">
      {methods.filter((m) => m.disponible).map((m) => {
        const info = METHOD_INFO[m.metodo];
        const selected = value === m.metodo;
        return (
          <button
            key={m.metodo}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(m.metodo)}
            className={cn(
              "flex items-center gap-4 rounded-2xl border p-4 text-left transition-all",
              selected ? "border-brand-strong bg-brand-mint ring-3 ring-brand/20" : "hover:border-foreground/25"
            )}
          >
            <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", selected ? "bg-brand text-brand-ink" : "bg-muted text-foreground")}>
              <info.icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{info.title}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{info.text}</span>
              <MethodLogos metodo={m.metodo} className="mt-2.5" />
            </span>
            <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border", selected && "border-brand-strong bg-brand-strong text-white")}>
              {selected && <Check className="size-3.5" />}
            </span>
          </button>
        );
      })}
    </div>
      {/* Lo que aún no se puede elegir va en una línea, sin ocupar el sitio de una opción real */}
      {soon.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-muted-foreground">
          <span className="text-xs font-semibold tracking-wide uppercase">Próximamente</span>
          {soon.map((m) => {
            const Icon = METHOD_INFO[m.metodo].icon;
            return (
              <span key={m.metodo} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium">
                <Icon className="size-3.5" />
                {METHOD_INFO[m.metodo].title}
              </span>
            );
          })}
        </p>
      )}
    </div>
  );
}
