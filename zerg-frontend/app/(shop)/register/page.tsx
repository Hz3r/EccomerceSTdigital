"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth, type PendingSignup } from "@/hooks/useAuth";
import { useAuthRedirect } from "@/hooks/useAuthRedirect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell } from "@/components/auth/auth-shell";
import { GoogleButton } from "@/components/auth/google-button";
import { announceGoogle, announceRegister } from "@/components/auth/auth-toasts";
import { apiErrorMessage } from "@/lib/auth-redirect";
import { useCaptcha } from "@/components/security/captcha";
import { apiErrorCode, getSecurityConfig, retryAfterSeconds } from "@/lib/security";
import { SignupCodeStep, loadPendingSignup, savePendingSignup } from "@/components/auth/signup-code-step";
import { Gift, Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { readReferral, saveReferral } from "@/lib/referral";
import { formatPoints, useLoyaltyRules } from "@/lib/loyalty";

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}

function RegisterForm() {
  const { register, loginWithGoogle } = useAuth();
  const { redirect, isCheckout } = useAuthRedirect();
  const [error, setError] = useState("");
  const [pending, setPending] = useState<"email" | "google" | null>(null);
  const [form, setForm] = useState({ nombre: "", email: "", password: "" });
  const captcha = useCaptcha();
  // Invitación de un amigo (?ref= en el enlace, o guardada de una visita anterior)
  const refParam = useSearchParams().get("ref");
  const rules = useLoyaltyRules();
  const [invited, setInvited] = useState(false);
  useEffect(() => {
    if (refParam) saveReferral(refParam);
    const timer = setTimeout(() => setInvited(Boolean(readReferral())), 0);
    return () => clearTimeout(timer);
  }, [refParam]);
  // Registro a la espera del código del correo (se recuerda si se recarga la página)
  const [signup, setSignup] = useState<PendingSignup | null>(null);
  const [resendWait, setResendWait] = useState(60);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo existe en el navegador
    setSignup(loadPendingSignup());
  }, []);
  const showCodeStep = (value: PendingSignup | null, wait = 60) => {
    savePendingSignup(value);
    setResendWait(wait);
    setSignup(value);
    setPending(null);
  };

  const run = async (kind: "email" | "google", action: () => Promise<void>) => {
    setError("");
    setPending(kind);
    try {
      // Con la sesión iniciada, useAuthRedirect lleva a /verificar o al destino
      await action();
    } catch (err) {
      setError(apiErrorMessage(err, "No pudimos crear tu cuenta. Inténtalo de nuevo."));
      setPending(null);
    }
  };

  const loginHref = redirect === "/" ? "/login" : `/login?redirect=${encodeURIComponent(redirect)}`;

  if (signup) {
    return <SignupCodeStep signup={signup} initialWait={resendWait} onDone={announceRegister} onCancel={() => showCodeStep(null)} />;
  }

  return (
    <AuthShell
      title="Crea tu cuenta"
      subtitle={
        isCheckout
          ? "Crea tu cuenta para confirmar tu pedido. Tu carrito se mantiene."
          : "Regístrate en segundos y guarda el historial de tus compras."
      }
      footer={
        <>
          ¿Ya tienes cuenta?{" "}
          <Link href={loginHref} className="font-semibold text-brand-strong hover:underline">
            Ingresa aquí
          </Link>
        </>
      }
    >
      {invited && rules && rules.bonos.referido > 0 && (
        <p className="mb-5 flex items-start gap-2 rounded-xl bg-brand/10 p-3 text-sm">
          <Gift className="mt-0.5 size-4 shrink-0 text-brand-strong" />
          <span>
            Te invitó un amigo: ganarás <b>{formatPoints(rules.bonos.referido)} {rules.nombreMoneda}</b> extra cuando recibas tu primera compra.
          </span>
        </p>
      )}
      <GoogleButton
        className="mb-6"
        text="signup_with"
        busy={pending === "google"}
        onCredential={(credential) => run("google", async () => announceGoogle(await loginWithGoogle(credential), "register"))}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run("email", async () => {
            try {
              const result = await register(form.nombre, form.email, form.password, captcha.token);
              // La cuenta se crea al escribir el código que llega al correo
              if ("pending" in result) return showCodeStep(result);
              // Si falta confirmar el correo, el aviso de bienvenida llega al verificarlo
              const { emailVerification } = await getSecurityConfig();
              if (!(emailVerification && result.emailVerificado === false)) announceRegister(result);
            } catch (err) {
              captcha.reset();
              // Ya se envió un código a este correo desde este navegador hace un momento: se sigue con ese
              const saved = loadPendingSignup();
              if (apiErrorCode(err) === "CODE_COOLDOWN" && saved?.email === form.email.trim().toLowerCase()) {
                return showCodeStep(saved, retryAfterSeconds(err) || 60);
              }
              throw err;
            }
          });
        }}
        className="space-y-4"
      >
        {error && (
          <div role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="nombre">Nombre</Label>
          <Input
            id="nombre"
            autoComplete="name"
            className="h-11 rounded-xl"
            value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })}
            required
            minLength={2}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Correo electrónico</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            className="h-11 rounded-xl"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Contraseña</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            className="h-11 rounded-xl"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
            minLength={6}
          />
          <p className="text-xs text-muted-foreground">Mínimo 6 caracteres.</p>
        </div>
        {captcha.element}
        <Button type="submit" className="h-11 w-full rounded-xl font-semibold" disabled={pending !== null || !captcha.ready}>
          {pending === "email" ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Creando cuenta...
            </>
          ) : (
            "Crear cuenta"
          )}
        </Button>
      </form>
    </AuthShell>
  );
}
