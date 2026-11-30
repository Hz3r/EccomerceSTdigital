import { emailConfigured } from "../utils/email.js";
import { captchaEnabled, captchaSiteKey } from "../utils/captcha.js";
import { whatsappConfig } from "../modules/whatsapp/whatsapp.client.js";

// Protecciones contra cuentas y pedidos falsos. Cada una se enciende sola cuando su servicio está
// configurado (mismo criterio que el resto del backend: variable vacía = función apagada).

/** Verificar el correo con un código: activo si hay correo configurado (Resend). EMAIL_VERIFICATION=off lo apaga. */
export const emailVerificationEnabled = () =>
  emailConfigured() && process.env.EMAIL_VERIFICATION?.trim().toLowerCase() !== "off";

/** Plantilla de autenticación aprobada en Meta para enviar el código por WhatsApp. */
export const otpTemplate = () => process.env.WHATSAPP_TEMPLATE_OTP?.trim() || "";

/** Verificar el WhatsApp con un código: activo si WhatsApp Business está conectado y hay plantilla OTP. */
export const phoneVerificationEnabled = () => Boolean(whatsappConfig() && otpTemplate());

/** Horas que vive un pedido sin pagar antes de borrarse solo. 0 = no caducan. */
export function unpaidOrderHours() {
  const raw = process.env.ORDER_UNPAID_HOURS?.trim();
  if (!raw) return 24;
  const hours = Number(raw);
  return Number.isFinite(hours) && hours >= 0 ? hours : 24;
}

/**
 * Proxies de confianza delante del backend (para que el límite por IP vea la IP real del cliente y no
 * la del proxy). TRUST_PROXY=1 con un proxy (Railway, Render, Nginx, Cloudflare→Nginx = 2…), false sin proxy.
 * Sin definir: 1 en Railway/Render (siempre hay un proxy) y false en cualquier otro caso.
 * No lo actives sin proxy: el cliente podría falsear su IP con la cabecera X-Forwarded-For.
 */
export function trustProxySetting(): number | boolean {
  const raw = process.env.TRUST_PROXY?.trim().toLowerCase();
  if (raw) {
    if (raw === "true") return 1;
    if (raw === "false") return false;
    const hops = Number(raw);
    if (Number.isInteger(hops) && hops >= 0) return hops;
  }
  return process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_ENVIRONMENT || process.env.RENDER ? 1 : false;
}

/** Lo que la tienda necesita saber para mostrar el captcha y los pasos de verificación. */
export const publicSecurityConfig = () => ({
  captchaSiteKey: captchaEnabled() ? captchaSiteKey() : "",
  emailVerification: emailVerificationEnabled(),
  phoneVerification: phoneVerificationEnabled(),
});
