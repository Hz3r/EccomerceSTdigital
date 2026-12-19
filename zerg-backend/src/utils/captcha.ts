import { AppError } from "../errors/appError.js";

// Captcha con Cloudflare Turnstile (gratis): dash.cloudflare.com → Turnstile → Add widget.
// TURNSTILE_SITE_KEY (pública, la tienda la pide al backend) y TURNSTILE_SECRET_KEY. Vacío = sin captcha.
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const captchaSiteKey = () => process.env.TURNSTILE_SITE_KEY?.trim() || "";
export const captchaEnabled = () => Boolean(captchaSiteKey() && process.env.TURNSTILE_SECRET_KEY?.trim());

function captchaError(message: string) {
  const error = new AppError(message, 400);
  error.data = { code: "CAPTCHA_FAILED" };
  return error;
}

/** Valida el token del widget. Sin captcha configurado no hace nada. Cada token sirve una sola vez. */
export async function verifyCaptcha(token: unknown, ip?: string) {
  if (!captchaEnabled()) return;
  if (typeof token !== "string" || !token || token.length > 2048) {
    throw captchaError("Confirma que no eres un robot para continuar.");
  }

  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!.trim(), response: token });
  if (ip) body.set("remoteip", ip);
  // TURNSTILE_VERIFY_URL solo para pruebas locales; en producción no se define.
  const res = await fetch(process.env.TURNSTILE_VERIFY_URL?.trim() || VERIFY_URL, { method: "POST", body }).catch(() => null);
  const result = (await res?.json().catch(() => null)) as { success?: boolean; "error-codes"?: string[] } | null;

  if (!res?.ok || !result) {
    // Cloudflare caído: se rechaza (si se dejara pasar, bastaría bloquear esa petición para saltarse el captcha)
    console.error("[captcha] No se pudo validar con Cloudflare:", res?.status ?? "sin respuesta");
    throw new AppError("No pudimos validar la verificación anti-robots. Intenta de nuevo en unos segundos.", 503);
  }
  if (!result.success) {
    throw captchaError("La verificación anti-robots venció o no es válida. Inténtalo de nuevo.");
  }
}
