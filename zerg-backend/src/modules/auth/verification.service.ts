import { createHmac, randomInt, timingSafeEqual } from "crypto";
import type { TipoVerificacion } from "@prisma/client";
import { getPrisma } from "../../config/database.js";
import { AppError, BadRequestError, ConflictError, NotFoundError } from "../../errors/appError.js";
import { emailVerificationEnabled, otpTemplate, phoneVerificationEnabled } from "../../config/security.js";
import { escapeHtml, sendEmail } from "../../utils/email.js";
import { DISPOSABLE_MESSAGE, isDisposableEmail } from "../../utils/disposableEmail.js";
import type { TokenPayload } from "../../utils/token.js";
import { awardPhoneVerified } from "../loyalty/loyalty.service.js";
import { normalizePhone, sendOtpTemplate, whatsappConfig } from "../whatsapp/whatsapp.client.js";

// Códigos de 6 dígitos para confirmar el correo y el WhatsApp de una cuenta.
// Se guarda solo el hash; vencen a los 10 minutos y se anulan tras 5 intentos fallidos.

export const CODE_TTL_MS = 10 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const MAX_ATTEMPTS = 5;

function secret() {
  const value = process.env.JWT_SECRET;
  if (!value) throw new Error("JWT_SECRET no está definido en las variables de entorno");
  return value;
}

export const hashCode = (userId: string, tipo: TipoVerificacion, destino: string, code: string) =>
  createHmac("sha256", secret()).update(`${userId}:${tipo}:${destino}:${code}`).digest("hex");

export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

export function coded(message: string, statusCode: number, code: string, extra: Record<string, unknown> = {}) {
  const error = new AppError(message, statusCode);
  error.data = { code, ...extra };
  return error;
}

/** Guarda un código nuevo (reemplaza al anterior) respetando la espera entre envíos. */
async function issueCode(userId: string, tipo: TipoVerificacion, destino: string) {
  const prisma = getPrisma();
  const previous = await prisma.verificationCode.findUnique({ where: { userId_tipo: { userId, tipo } } });
  if (previous) {
    const wait = previous.creadoEn.getTime() + RESEND_COOLDOWN_MS - Date.now();
    if (wait > 0) {
      const seconds = Math.ceil(wait / 1000);
      throw coded(`Ya te enviamos un código. Espera ${seconds} s para pedir otro.`, 429, "CODE_COOLDOWN", { retryAfter: seconds });
    }
  }
  const code = newCode();
  const data = { destino, codeHash: hashCode(userId, tipo, destino, code), intentos: 0, expiresAt: new Date(Date.now() + CODE_TTL_MS), creadoEn: new Date() };
  await prisma.verificationCode.upsert({ where: { userId_tipo: { userId, tipo } }, create: { userId, tipo, ...data }, update: data });
  return code;
}

/** Comprueba el código y lo consume. Devuelve el destino (correo o teléfono) que quedó confirmado. */
async function consumeCode(userId: string, tipo: TipoVerificacion, input: unknown) {
  const code = typeof input === "string" ? input.replace(/\D/g, "") : "";
  if (code.length !== 6) throw new BadRequestError("Escribe el código de 6 dígitos");

  const prisma = getPrisma();
  const row = await prisma.verificationCode.findUnique({ where: { userId_tipo: { userId, tipo } } });
  if (!row || row.expiresAt.getTime() < Date.now()) {
    throw coded("El código venció. Pide uno nuevo.", 400, "CODE_EXPIRED");
  }
  if (row.intentos >= MAX_ATTEMPTS) {
    throw coded("Demasiados intentos fallidos. Pide un código nuevo.", 400, "CODE_EXPIRED");
  }

  const expected = Buffer.from(row.codeHash);
  const received = Buffer.from(hashCode(userId, tipo, row.destino, code));
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    await prisma.verificationCode.update({ where: { id: row.id }, data: { intentos: { increment: 1 } } });
    throw coded("El código no es correcto.", 400, "CODE_INVALID");
  }

  await prisma.verificationCode.delete({ where: { id: row.id } });
  return row.destino;
}

// ==================== Correo ====================

/** El correo con el código de 6 dígitos (registro y confirmación de cuentas ya creadas). */
export async function sendCodeEmail(to: string, fullName: string, code: string) {
  const nombre = fullName.split(" ")[0] || fullName;
  await sendEmail({
    to,
    subject: `${code} es tu código de verificación`,
    text: `Hola ${nombre}:\n\nTu código de verificación es ${code}. Vence en 10 minutos.\n\nSi no creaste una cuenta, ignora este correo.`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#111">
<p>Hola ${escapeHtml(nombre)}:</p>
<p>Usa este código para confirmar tu correo:</p>
<p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:24px 0">${code}</p>
<p style="color:#555">Vence en 10 minutos. Si no creaste una cuenta, ignora este correo.</p>
</div>`,
  });
}

/** Envía (o reenvía) el código al correo de la cuenta. */
export async function sendEmailCode(userId: string) {
  if (!emailVerificationEnabled()) throw new AppError("La verificación por correo no está disponible.", 503);
  const user = await getPrisma().user.findUnique({ where: { id: userId }, select: { nombre: true, email: true, emailVerificado: true } });
  if (!user) throw new NotFoundError("Usuario no encontrado");
  if (user.emailVerificado) return { alreadyVerified: true };

  const code = await issueCode(userId, "EMAIL", user.email);
  await sendCodeEmail(user.email, user.nombre, code);
  return { alreadyVerified: false };
}

export async function verifyEmailCode(userId: string, input: unknown) {
  const prisma = getPrisma();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerificado: true } });
  if (!user) throw new NotFoundError("Usuario no encontrado");
  if (user.emailVerificado) return { emailVerificado: true };

  const destino = await consumeCode(userId, "EMAIL", input);
  // El código se envió a un correo concreto: si la cuenta cambió de correo, ya no vale
  if (destino !== user.email) throw coded("El código venció. Pide uno nuevo.", 400, "CODE_EXPIRED");
  await prisma.user.update({ where: { id: userId }, data: { emailVerificado: true } });
  return { emailVerificado: true };
}

// ==================== WhatsApp ====================

const phoneTaken = () => new ConflictError("Este número de WhatsApp ya está verificado en otra cuenta. Ingresa con esa cuenta o usa otro número.");

/** Envía el código por WhatsApp (plantilla de autenticación) al número indicado. */
export async function sendPhoneCode(userId: string, rawPhone: unknown) {
  const config = whatsappConfig();
  if (!config || !phoneVerificationEnabled()) throw new AppError("La verificación por WhatsApp no está disponible.", 503);
  const phone = normalizePhone(typeof rawPhone === "string" ? rawPhone : "", config.countryCode);
  if (!phone) throw new BadRequestError("Escribe tu número de WhatsApp (ej. 987 654 321)");

  const prisma = getPrisma();
  const owner = await prisma.user.findUnique({ where: { telefonoVerificado: phone }, select: { id: true } });
  if (owner && owner.id !== userId) throw phoneTaken();
  if (owner) return { alreadyVerified: true, telefono: phone };

  const code = await issueCode(userId, "TELEFONO", phone);
  await sendOtpTemplate(config, phone, otpTemplate(), code);
  return { alreadyVerified: false, telefono: phone };
}

export async function verifyPhoneCode(userId: string, input: unknown) {
  const phone = await consumeCode(userId, "TELEFONO", input);
  const prisma = getPrisma();
  const owner = await prisma.user.findUnique({ where: { telefonoVerificado: phone }, select: { id: true } });
  if (owner && owner.id !== userId) throw phoneTaken();
  await prisma.user.update({ where: { id: userId }, data: { telefonoVerificado: phone } });
  await awardPhoneVerified(userId);
  return { telefonoVerificado: phone };
}

// ==================== Requisitos para comprar y reseñar ====================

/**
 * Corta la acción si la cuenta usa un correo temporal o aún no confirmó su correo (y, al comprar,
 * el WhatsApp del pedido). Cada verificación solo aplica cuando está activa; los administradores pasan siempre.
 */
export async function assertTrustedAccount(account: TokenPayload, options: { telefono?: string } = {}) {
  if (account.rol === "ADMIN") return;
  // Cuentas creadas con correos temporales antes de que se bloquearan en el registro
  if (isDisposableEmail(account.email)) throw coded(DISPOSABLE_MESSAGE, 403, "DISPOSABLE_EMAIL");

  const needsEmail = emailVerificationEnabled();
  const needsPhone = options.telefono !== undefined && phoneVerificationEnabled();
  if (!needsEmail && !needsPhone) return;

  const user = await getPrisma().user.findUnique({
    where: { id: account.userId },
    select: { emailVerificado: true, telefonoVerificado: true },
  });
  if (!user) throw new NotFoundError("Usuario no encontrado");

  if (needsEmail && !user.emailVerificado) {
    throw coded("Confirma tu correo para continuar: te enviamos un código de 6 dígitos.", 403, "EMAIL_NOT_VERIFIED");
  }
  if (needsPhone) {
    const phone = normalizePhone(options.telefono, whatsappConfig()?.countryCode);
    if (!phone || phone !== user.telefonoVerificado) {
      throw coded("Confirma tu número de WhatsApp con el código que te enviamos.", 403, "PHONE_NOT_VERIFIED");
    }
  }
}
