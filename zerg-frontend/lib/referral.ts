"use client";

// Invitación de un amigo: el enlace trae ?ref=CODIGO. Se recuerda 30 días en este navegador
// para aplicarlo cuando la persona cree su cuenta (aunque antes navegue por la tienda).
const KEY = "zerg:ref";
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const clean = (value: string | null | undefined) => (value ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);

export function saveReferral(value: string | null | undefined) {
  const code = clean(value);
  if (code.length < 6) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // Sin almacenamiento (modo privado): la invitación solo vale en esta visita
  }
}

export function readReferral(): string {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { code?: string; at?: number } | null;
    if (!saved?.code || !saved.at || Date.now() - saved.at > MAX_AGE_MS) return "";
    return clean(saved.code);
  } catch {
    return "";
  }
}

export function clearReferral() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nada que limpiar
  }
}

export const referralLink = (code: string) => `${typeof window === "undefined" ? "" : window.location.origin}/register?ref=${code}`;
