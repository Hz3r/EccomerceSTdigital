"use client";

import { useEffect, useState } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import api from "@/lib/axios";
import { apiErrorMessage } from "@/lib/auth-redirect";
import { retryAfterSeconds } from "@/lib/security";

/** Cuenta regresiva para volver a pedir un código. */
export function useCooldown() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  return [seconds, setSeconds] as const;
}

/**
 * Confirma el WhatsApp del pedido: envía un código al número y lo comprueba.
 * Va dentro del formulario del checkout, por eso no usa <form> (los botones son type="button").
 */
export function PhoneVerify({ telefono, onVerified }: { telefono: string; onVerified: () => void }) {
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"send" | "check" | null>(null);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useCooldown();

  const send = async () => {
    setError("");
    setBusy("send");
    try {
      const res = await api.post<{ data: { alreadyVerified: boolean; telefono: string } }>("/auth/verify-phone/send", { telefono });
      if (res.data.data.alreadyVerified) return onVerified();
      setSentTo(telefono);
      setCode("");
      setCooldown(60);
    } catch (err) {
      const wait = retryAfterSeconds(err);
      if (wait) {
        // Ya hay un código en camino: se deja escribirlo
        setSentTo(telefono);
        setCooldown(wait);
      }
      setError(apiErrorMessage(err, "No pudimos enviar el código. Inténtalo de nuevo."));
    } finally {
      setBusy(null);
    }
  };

  const check = async () => {
    setError("");
    setBusy("check");
    try {
      await api.post("/auth/verify-phone", { code });
      onVerified();
    } catch (err) {
      setError(apiErrorMessage(err, "No pudimos comprobar el código. Inténtalo de nuevo."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div id="phone-verify" role="group" aria-label="Confirma tu WhatsApp" className="scroll-mt-32 rounded-2xl border border-brand/40 bg-brand/5 p-4">
      <p className="flex items-center gap-2 font-bold">
        <MessageCircle className="size-4 shrink-0 text-[#25D366]" />
        Confirma tu WhatsApp
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {sentTo ? (
          <>
            Enviamos un código de 6 dígitos por WhatsApp al <b className="text-foreground">{sentTo}</b>. Escríbelo aquí.
          </>
        ) : (
          <>
            Para proteger tu compra, te enviamos un código por WhatsApp al <b className="text-foreground">{telefono}</b>. Solo se pide una vez por número.
          </>
        )}
      </p>

      {sentTo && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input
            aria-label="Código de WhatsApp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            className="h-11 rounded-xl text-center font-mono text-lg tracking-[0.4em] sm:w-44"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => {
              // Enter aquí comprueba el código en vez de enviar el pedido
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (code.length === 6 && !busy) void check();
            }}
          />
          <Button type="button" className="h-11 rounded-xl" disabled={code.length !== 6 || busy !== null} onClick={check}>
            {busy === "check" && <Loader2 className="size-4 animate-spin" />}
            Confirmar código
          </Button>
        </div>
      )}

      <Button
        type="button"
        variant={sentTo ? "ghost" : "default"}
        className="mt-3 h-10 rounded-xl"
        disabled={busy !== null || cooldown > 0}
        onClick={send}
      >
        {busy === "send" && <Loader2 className="size-4 animate-spin" />}
        {cooldown > 0 ? `Reenviar código en ${cooldown} s` : sentTo ? "Reenviar código" : "Enviar código por WhatsApp"}
      </Button>

      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
