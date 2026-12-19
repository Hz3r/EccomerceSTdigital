"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSecurityConfig } from "@/lib/security";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let scriptPromise: Promise<void> | null = null;
function loadScript() {
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    if (window.turnstile) return resolve();
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("No se pudo cargar la verificación anti-robots"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/** Widget de Cloudflare Turnstile. Entrega el token a `onToken` ("" cuando vence o falla). */
function Captcha({ siteKey, resetKey, onToken }: { siteKey: string; resetKey: number; onToken: (token: string) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onTokenRef.current = onToken;
  });

  // Cada token sirve una sola vez: al cambiar resetKey se vuelve a montar el widget y se pide otro.
  useEffect(() => {
    let cancelled = false;
    let widgetId: string | undefined;
    loadScript()
      .then(() => {
        const el = containerRef.current;
        if (cancelled || !el || !window.turnstile) return;
        setFailed(false);
        widgetId = window.turnstile.render(el, {
          sitekey: siteKey,
          language: "es",
          size: "flexible",
          theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
          callback: (token) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(""),
          "error-callback": () => onTokenRef.current(""),
        });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [siteKey, resetKey]);

  return (
    <div>
      <div ref={containerRef} className="min-h-[65px]" />
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          No se pudo cargar la verificación anti-robots. Revisa tu conexión o desactiva el bloqueador de anuncios y recarga la página.
        </p>
      )}
    </div>
  );
}

/**
 * Captcha para un formulario. Si el backend no tiene captcha configurado, `element` es null y `ready` es true.
 * Tras cada envío (salga bien o mal) hay que llamar a `reset()`: el token ya quedó usado.
 */
export function useCaptcha() {
  const config = useSecurityConfig();
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const siteKey = config?.captchaSiteKey ?? "";

  const reset = useCallback(() => {
    setToken("");
    setResetKey((n) => n + 1);
  }, []);

  return {
    token: token || undefined,
    /** false mientras se consulta la configuración o el visitante aún no pasa el captcha */
    ready: config !== null && (!siteKey || Boolean(token)),
    element: siteKey ? <Captcha siteKey={siteKey} resetKey={resetKey} onToken={setToken} /> : null,
    reset,
  };
}
