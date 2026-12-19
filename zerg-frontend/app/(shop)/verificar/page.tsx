"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { AuthShell } from "@/components/auth/auth-shell";
import { useCooldown } from "@/components/security/phone-verify";
import api from "@/lib/axios";
import { apiErrorMessage, loginHref, safeRedirect } from "@/lib/auth-redirect";
import { apiErrorCode, retryAfterSeconds, useSecurityConfig, verifyHref } from "@/lib/security";

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmail />
    </Suspense>
  );
}

// Confirmar el correo de la cuenta con el código de 6 dígitos que llega por correo.
function VerifyEmail() {
  const { user, isLoading, refreshUser } = useAuth();
  const config = useSecurityConfig();
  const router = useRouter();
  const redirect = safeRedirect(useSearchParams().get("redirect"));
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"send" | "check" | null>(null);
  const [cooldown, setCooldown] = useCooldown();

  const needsLogin = !isLoading && !user;
  // Nada que verificar: la cuenta ya está confirmada o el backend no lo pide
  const nothingToDo = Boolean(user && config && (!config.emailVerification || user.emailVerificado !== false));

  useEffect(() => {
    if (needsLogin) router.replace(loginHref(verifyHref(redirect)));
    else if (nothingToDo) router.replace(redirect);
  }, [needsLogin, nothingToDo, redirect, router]);

  const send = async (silent = false) => {
    setError("");
    setBusy("send");
    try {
      const res = await api.post<{ data: { alreadyVerified: boolean } }>("/auth/verify-email/send");
      if (res.data.data.alreadyVerified) {
        await refreshUser();
        return;
      }
      setCooldown(60);
      if (!silent) toast.success("Código enviado", "Revisa tu bandeja de entrada y la carpeta de spam.");
    } catch (err) {
      const wait = retryAfterSeconds(err);
      if (wait) setCooldown(wait);
      // Al entrar: si el registro ya envió un código hace un momento, no es un error para el cliente
      if (!(silent && apiErrorCode(err) === "CODE_COOLDOWN")) {
        setError(apiErrorMessage(err, "No pudimos enviar el código. Inténtalo de nuevo."));
      }
    } finally {
      setBusy(null);
    }
  };

  // Al llegar se pide un código (el backend no reenvía si mandó uno hace menos de un minuto)
  const waiting = Boolean(user && config?.emailVerification && user.emailVerificado === false);
  const requested = useRef(false);
  useEffect(() => {
    if (!waiting || requested.current) return;
    requested.current = true;
    void send(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo una vez, al saber que falta verificar
  }, [waiting]);

  if (!user || !waiting) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy("check");
    try {
      await api.post("/auth/verify-email", { code });
      await refreshUser();
      toast.success("¡Correo verificado!", "Tu cuenta está lista. Ya puedes comprar.");
      router.replace(redirect);
    } catch (err) {
      setError(apiErrorMessage(err, "No pudimos comprobar el código. Inténtalo de nuevo."));
      setBusy(null);
    }
  };

  return (
    <AuthShell
      title="Confirma tu correo"
      subtitle={`Enviamos un código de 6 dígitos a ${user.email}. Escríbelo para activar tu cuenta.`}
      footer={
        <>
          ¿Lo harás después?{" "}
          <Link href={redirect.startsWith("/checkout") ? "/" : redirect} className="font-semibold text-brand-strong hover:underline">
            Seguir viendo la tienda
          </Link>
        </>
      }
    >
      <form onSubmit={check} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="code">Código de verificación</Label>
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={6}
            placeholder="000000"
            className="h-12 rounded-xl text-center font-mono text-xl tracking-[0.5em]"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            required
          />
          <p className="text-xs text-muted-foreground">Vence en 10 minutos. Si no lo ves, revisa la carpeta de spam.</p>
        </div>
        <Button type="submit" className="h-11 w-full rounded-xl font-semibold" disabled={code.length !== 6 || busy !== null}>
          {busy === "check" && <Loader2 className="size-4 animate-spin" />}
          Verificar correo
        </Button>
        <Button type="button" variant="ghost" className="h-10 w-full rounded-xl" disabled={busy !== null || cooldown > 0} onClick={() => send()}>
          {busy === "send" && <Loader2 className="size-4 animate-spin" />}
          {cooldown > 0 ? `Reenviar código en ${cooldown} s` : "Reenviar código"}
        </Button>
      </form>
    </AuthShell>
  );
}
