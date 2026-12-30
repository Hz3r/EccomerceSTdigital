"use client";

import { useState } from "react";
import { Check, Loader2, Send } from "lucide-react";
import { RevealMark } from "@/components/ui/reveal";
import { useAuth } from "@/hooks/useAuth";
import { useSite } from "@/hooks/useSiteSettings";
import api from "@/lib/axios";
import { USE_MOCKS } from "@/lib/api";
import { apiErrorMessage } from "@/lib/auth-redirect";
import { track } from "@/lib/analytics";

// Formulario del boletín: guarda el suscriptor en el backend (Suscriptores en el admin).
// Los textos se editan en el admin (Portada → Boletín) y la sección se oculta desde "Secciones visibles".
export function Newsletter() {
  const { user } = useAuth();
  const { boletin, secciones } = useSite().settings.portada;
  // null = aún no escrito: se propone el nombre y correo de la cuenta (si inició sesión)
  const [nombre, setNombre] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  if (!secciones.boletin) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSending(true);
    try {
      const body = { nombre: nombre ?? user?.nombre ?? "", email: email ?? user?.email ?? "" };
      const message = USE_MOCKS
        ? boletin.mensajeExito
        : (await api.post<{ message?: string }>("/newsletter/subscribe", body)).data.message;
      setSent(boletin.mensajeExito || message || "¡Listo!");
      track("generate_lead", { lead_source: "boletin" });
    } catch (err) {
      setError(apiErrorMessage(err, "No pudimos suscribirte. Intenta de nuevo."));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-7xl px-4 pt-14 pb-16 md:px-6 md:pt-16 md:pb-20">
      <RevealMark />
      <div className="relative overflow-hidden rounded-3xl bg-brand-gradient">
        {/* Cuadros decorativos inspirados en los rombos del logo */}
        <div className="absolute inset-y-0 right-0 w-1/2 bg-checker [mask-image:linear-gradient(to_left,black,transparent)]" />
        <span aria-hidden className="absolute top-5 right-6 size-5 rotate-45 rounded bg-brand-yellow" />

        <div className="relative grid items-center gap-x-10 gap-y-6 px-6 py-8 md:px-8 md:py-10 lg:grid-cols-[1fr_auto]">
          <div>
          <h2 className="max-w-md text-2xl font-extrabold tracking-tight text-brand-ink md:text-3xl">
            {boletin.titulo}
          </h2>
          {boletin.descripcion && <p className="mt-2 max-w-sm text-sm text-brand-ink/75">{boletin.descripcion}</p>}
          </div>
          <div className="lg:w-[36rem]">

          {sent ? (
            <p className="inline-flex items-center gap-2 rounded-xl bg-surface-ink px-4 py-3 text-sm font-medium text-white">
              <Check className="size-4 text-brand" />
              {sent}
            </p>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
              <input
                required
                maxLength={80}
                autoComplete="name"
                value={nombre ?? user?.nombre ?? ""}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Nombre"
                aria-label="Nombre"
                className="h-11 rounded-xl border border-brand-ink/15 bg-white/90 px-4 text-sm text-brand-ink outline-none placeholder:text-brand-ink/50 focus:bg-white focus:ring-3 focus:ring-brand-ink/20 sm:w-40"
              />
              <input
                required
                type="email"
                maxLength={160}
                autoComplete="email"
                value={email ?? user?.email ?? ""}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Correo electrónico"
                aria-label="Correo electrónico"
                className="h-11 min-h-11 rounded-xl sm:flex-1 border border-brand-ink/15 bg-white/90 px-4 text-sm text-brand-ink outline-none placeholder:text-brand-ink/50 focus:bg-white focus:ring-3 focus:ring-brand-ink/20"
              />
              <button
                type="submit"
                disabled={sending}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-surface-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-surface-ink-hover disabled:opacity-70"
              >
                {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {boletin.boton || "Suscribirme"}
              </button>
            </form>
          )}
          {error && !sent && (
            <p role="alert" className="mt-3 max-w-xl rounded-lg bg-surface-ink/85 px-3 py-2 text-xs font-medium text-white">
              {error}
            </p>
          )}
          </div>
        </div>
      </div>
    </section>
  );
}
