"use client";

import { useEffect, useState } from "react";
import api from "@/lib/axios";
import { USE_MOCKS } from "@/lib/api";

// Protecciones anti-abuso que el backend tiene activas (se configuran allá, en su .env).
export interface SecurityConfig {
  /** Clave pública de Cloudflare Turnstile. Vacía = sin captcha. */
  captchaSiteKey: string;
  /** Las cuentas nuevas confirman su correo con un código. */
  emailVerification: boolean;
  /** Al comprar se confirma el WhatsApp con un código. */
  phoneVerification: boolean;
}

const OFF: SecurityConfig = { captchaSiteKey: "", emailVerification: false, phoneVerification: false };

let configPromise: Promise<SecurityConfig> | null = null;
export function getSecurityConfig(): Promise<SecurityConfig> {
  if (USE_MOCKS) return Promise.resolve(OFF);
  configPromise ??= api
    .get<{ data: SecurityConfig }>("/auth/security-config")
    .then((res) => ({ ...OFF, ...res.data.data }))
    .catch(() => {
      // Sin respuesta: se reintenta la próxima vez. Si el backend sí exige algo, lo dirá al enviar.
      configPromise = null;
      return OFF;
    });
  return configPromise;
}

/** La configuración de seguridad; null mientras se consulta. */
export function useSecurityConfig() {
  const [config, setConfig] = useState<SecurityConfig | null>(null);
  useEffect(() => {
    let cancelled = false;
    getSecurityConfig().then((value) => !cancelled && setConfig(value));
    return () => {
      cancelled = true;
    };
  }, []);
  return config;
}

/** Código de error que el backend adjunta en `data.code` (EMAIL_NOT_VERIFIED, PHONE_NOT_VERIFIED, CAPTCHA_FAILED…). */
export function apiErrorCode(err: unknown): string | null {
  const code = (err as { response?: { data?: { data?: { code?: unknown } } } } | null)?.response?.data?.data?.code;
  return typeof code === "string" ? code : null;
}

/** Segundos que faltan para poder pedir otro código (cuando el backend responde CODE_COOLDOWN). */
export function retryAfterSeconds(err: unknown): number {
  const value = (err as { response?: { data?: { data?: { retryAfter?: unknown } } } } | null)?.response?.data?.data?.retryAfter;
  return typeof value === "number" && value > 0 ? Math.ceil(value) : 0;
}

export const verifyHref = (redirect: string) => `/verificar?redirect=${encodeURIComponent(redirect)}`;
