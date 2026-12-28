import { createRequire } from "module";

// Correos temporales (mailinator, yopmail, 10minutemail…): se rechazan al registrarse y al comprar.
// La lista viene del paquete disposable-email-domains (se actualiza con `pnpm update`).
// EXTRA_BLOCKED_EMAIL_DOMAINS="dominio1.com,dominio2.net" añade dominios propios sin tocar el código.
const require = createRequire(import.meta.url);
const exact = new Set<string>(require("disposable-email-domains/index.json") as string[]);
const wildcard = new Set<string>(require("disposable-email-domains/wildcard.json") as string[]);

const extra = () =>
  (process.env.EXTRA_BLOCKED_EMAIL_DOMAINS || "")
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);

/** true si el correo es de un servicio de correo temporal. */
export const isDisposableEmail = (email: string) => isDisposableDomain(email.trim().toLowerCase().split("@").pop() ?? "");

/** true si el dominio (o uno de sus dominios padre) es de un servicio de correo temporal. */
export function isDisposableDomain(rawDomain: string) {
  const domain = rawDomain.trim().toLowerCase().replace(/\.$/, "");
  if (!domain) return false;
  const blocked = extra();
  const parts = domain.split(".");
  // sub.mailinator.com también cuenta: se prueba cada dominio padre (sin llegar al TLD solo)
  for (let i = 0; i < parts.length - 1; i++) {
    const candidate = parts.slice(i).join(".");
    if (blocked.includes(candidate)) return true;
    if (i === 0 ? exact.has(candidate) : wildcard.has(candidate) || exact.has(candidate)) return true;
  }
  return false;
}

export const DISPOSABLE_MESSAGE = "No aceptamos correos temporales. Usa tu correo personal (Gmail, Outlook, etc.) o continúa con Google.";
