"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { safeRedirect } from "@/lib/auth-redirect";
import { useSecurityConfig, verifyHref } from "@/lib/security";

// Para /login y /register: adónde volver al terminar (?redirect=) y salida automática cuando hay sesión.
// Una cuenta que aún no confirma su correo pasa primero por /verificar.
export function useAuthRedirect() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const config = useSecurityConfig();
  const redirect = safeRedirect(useSearchParams().get("redirect"));
  const isCheckout = redirect.startsWith("/checkout");

  useEffect(() => {
    if (isLoading || !user || !config) return;
    const mustVerify = config.emailVerification && user.emailVerificado === false;
    router.replace(mustVerify ? verifyHref(redirect) : redirect);
  }, [isLoading, user, config, redirect, router]);

  return { redirect, isCheckout };
}
