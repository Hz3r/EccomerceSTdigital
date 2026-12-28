"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useAuth, type PendingSignup } from "@/hooks/useAuth";
import type { User } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { AuthShell } from "@/components/auth/auth-shell";
import { useCooldown } from "@/components/security/phone-verify";
import api from "@/lib/axios";
import { apiErrorMessage } from "@/lib/auth-redirect";
import { apiErrorCode, retryAfterSeconds } from "@/lib/security";

const STORAGE_KEY = "zerg:signup";

/** El registro a medias sobrevive a una recarga de la pestaña (no a cerrarla). */
export function loadPendingSignup(): PendingSignup | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as Partial<PendingSignup> | null;
    return value && typeof value.email === "string" && typeof value.signupToken === "string"
      ? { pending: true, email: value.email, signupToken: value.signupToken }
      : null;
  } catch {
    return null;
  }
}

export function savePendingSignup(value: PendingSignup | null) {
  try {
    if (value) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sin sessionStorage (modo privado estricto): el registro sigue en memoria
  }
}

/**
 * Segundo paso del registro: escribir el código de 6 dígitos que llegó al correo.
 * La cuenta se crea recién aquí; al iniciar la sesión, la página de registro redirige sola.
 */
export function SignupCodeStep({
  signup,
  initialWait,
  onDone,
  onCancel,
}: {
  signup: PendingSignup;
  initialWait: number;
  onDone: (user: User) => void;
  onCancel: () => void;
}) {
  const { completeSignup } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"send" | "check" | null>(null);
  const [expired, setExpired] = useState(false);
  const [cooldown, setCooldown] = useCooldown();
  const [started, setStarted] = useState(false);
  if (!started) {
    setStarted(true);
    setCooldown(initialWait);
  }

  const fail = (err: unknown, fallback: string) => {
    // El registro caducó o se reinició desde otro navegador: hay que empezar de nuevo
    if (apiErrorCode(err) === "SIGNUP_EXPIRED") setExpired(true);
    setError(apiErrorMessage(err, fallback));
  };

  const check = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy("check");
    try {
      const user = await completeSignup(signup, code);
      savePendingSignup(null);
      onDone(user);
    } catch (err) {
      fail(err, "No pudimos comprobar el código. Inténtalo de nuevo.");
      setBusy(null);
    }
  };

  const resend = async () => {
    setError("");
    setBusy("send");
    try {
      await api.post("/auth/verify-signup/send", { email: signup.email, signupToken: signup.signupToken });
      setCode("");
      setCooldown(60);
      toast.success("Código enviado", "Revisa tu bandeja de entrada y la carpeta de spam.");
    } catch (err) {
      const wait = retryAfterSeconds(err);
      if (wait) setCooldown(wait);
      fail(err, "No pudimos enviar el código. Inténtalo de nuevo.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <AuthShell
      title="Confirma tu correo"
      subtitle={`Enviamos un código de 6 dígitos a ${signup.email}. Escríbelo para crear tu cuenta.`}
      footer={
        <>
          ¿Te equivocaste de correo?{" "}
          <button type="button" onClick={onCancel} className="font-semibold text-brand-strong hover:underline">
            Cambiarlo
          </button>
        </>
      }
    >
      <form onSubmit={check} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}
        {expired ? (
          <Button type="button" className="h-11 w-full rounded-xl font-semibold" onClick={onCancel}>
            Volver al registro
          </Button>
        ) : (
          <>
            <div className="space-y-2">
              <Label htmlFor="signup-code">Código de verificación</Label>
              <Input
                id="signup-code"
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
              Crear mi cuenta
            </Button>
            <Button type="button" variant="ghost" className="h-10 w-full rounded-xl" disabled={busy !== null || cooldown > 0} onClick={resend}>
              {busy === "send" && <Loader2 className="size-4 animate-spin" />}
              {cooldown > 0 ? `Reenviar código en ${cooldown} s` : "Reenviar código"}
            </Button>
          </>
        )}
      </form>
    </AuthShell>
  );
}
