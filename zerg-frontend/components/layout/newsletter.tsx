"use client";

import { useState } from "react";
import { Check, Loader2, Send } from "lucide-react";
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
    <section className="px-4 py-16 md:px-6 md:py-20">
      <div className="relative mx-auto max-w-4xl overflow-hidden rounded-3xl border bg-card">
        
        <div className="relative px-6 py-8 md:px-10 md:py-10">
          <h2 className="max-w-md text-2xl font-extrabold tracking-tight md:text-3xl">
            {boletin.titulo}
          </h2>
          {boletin.descripcion && <p className="mt-2 max-w-md text-sm text-muted-foreground">{boletin.descripcion}</p>}

          {sent ? (
            <p className="mt-8 inline-flex items-center gap-2 rounded-xl bg-muted px-4 py-3 text-sm font-medium">
              <Check className="size-4 text-brand-strong dark:text-brand" />
              {sent}
            </p>
          ) : (
            <form onSubmit={submit} className="mt-6 flex max-w-xl flex-col gap-3 sm:flex-row">
              <input
                required
                maxLength={80}
                autoComplete="name"
                value={nombre ?? user?.nombre ?? ""}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Nombre"
                aria-label="Nombre"
                className="h-11 rounded-xl border border-input bg-background px-4 text-sm outline-none placeholder:text-muted-foreground focus:border-brand/60 focus:ring-3 focus:ring-brand/15 sm:w-40"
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
                className="h-11 flex-1 rounded-xl border border-input bg-background px-4 text-sm outline-none placeholder:text-muted-foreground focus:border-brand/60 focus:ring-3 focus:ring-brand/15"
              />
              <button
                type="submit"
                disabled={sending}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand-bright disabled:opacity-70"
              >
                {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                {boletin.boton || "Suscribirme"}
              </button>
            </form>
          )}
          {error && !sent && (
            <p role="alert" className="mt-3 max-w-xl text-xs font-medium text-destructive">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
