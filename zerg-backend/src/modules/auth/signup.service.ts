import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { Prisma } from "@prisma/client";
import { getPrisma } from "../../config/database.js";
import { AppError, BadRequestError, ConflictError } from "../../errors/appError.js";
import { hashPassword } from "../../utils/hash.js";
import { generateToken } from "../../utils/token.js";
import { assertDeliverableEmail, canonicalEmail } from "../../utils/emailDomain.js";
import type { RegisterDTO } from "../../validations/auth.schema.js";
import { CODE_TTL_MS, MAX_ATTEMPTS, RESEND_COOLDOWN_MS, coded, hashCode, newCode, sendCodeEmail } from "./verification.service.js";
import { resolveReferrer } from "../loyalty/loyalty.service.js";

// Registro en dos pasos: primero se envía un código al correo y la cuenta NO existe todavía.
// Solo quien lee ese correo y escribe el código (desde el mismo navegador que empezó) crea la cuenta.
// Un registro con un correo inventado o ajeno no deja ninguna cuenta: caduca y se borra solo.

/** Los registros sin confirmar se borran pasado este tiempo. */
export const PENDING_TTL_MS = 60 * 60 * 1000;

/** Tope de registros sin confirmar en la última hora, sumando todas las conexiones (freno a ataques repartidos en muchas IP). */
export function signupGlobalLimit() {
  const value = Number(process.env.SIGNUP_PENDING_PER_HOUR);
  return Number.isInteger(value) && value > 0 ? value : 60;
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const codeHashFor = (tokenHash: string, email: string, code: string) => hashCode(`signup:${tokenHash}`, "EMAIL", email, code);

const STALE = "Este registro venció. Vuelve a registrarte para recibir un código nuevo.";
const stale = () => coded(STALE, 400, "SIGNUP_EXPIRED");

const publicUser = (user: { id: string; nombre: string; email: string; rol: string; emailVerificado: boolean; telefonoVerificado: string | null; creadoEn: Date }) => ({
  id: user.id,
  nombre: user.nombre,
  email: user.email,
  rol: user.rol,
  emailVerificado: user.emailVerificado,
  telefonoVerificado: user.telefonoVerificado,
  creadoEn: user.creadoEn,
});

/** Ya hay una cuenta con ese correo (o con el mismo buzón escrito con alias). */
export async function assertEmailFree(email: string) {
  const existing = await getPrisma().user.findFirst({
    where: { OR: [{ email }, { emailCanonico: canonicalEmail(email) }] },
    select: { passwordHash: true },
  });
  if (!existing) return;
  throw new ConflictError(
    existing.passwordHash
      ? "Ya existe una cuenta con este correo. Inicia sesión."
      : "Este correo ya tiene una cuenta creada con Google. Usa “Continuar con Google”."
  );
}

function cooldownLeft(creadoEn: Date) {
  const wait = creadoEn.getTime() + RESEND_COOLDOWN_MS - Date.now();
  return wait > 0 ? Math.ceil(wait / 1000) : 0;
}

/** Paso 1: guarda el registro sin confirmar y envía el código. No crea ninguna cuenta. */
export async function startSignup(dto: RegisterDTO) {
  const prisma = getPrisma();
  await assertEmailFree(dto.email);
  await assertDeliverableEmail(dto.email);

  const previous = await prisma.pendingRegistration.findUnique({ where: { email: dto.email } });
  if (previous) {
    const seconds = cooldownLeft(previous.creadoEn);
    if (seconds) throw coded(`Ya enviamos un código a ese correo. Espera ${seconds} s para pedir otro.`, 429, "CODE_COOLDOWN", { retryAfter: seconds });
  }

  const since = new Date(Date.now() - PENDING_TTL_MS);
  const waiting = await prisma.pendingRegistration.count({ where: { creadoEn: { gte: since } } });
  if (waiting >= signupGlobalLimit()) {
    console.warn(`[auth] Registro en pausa: ${waiting} registros sin confirmar en la última hora`);
    throw coded("Hay demasiados registros en este momento. Continúa con Google o inténtalo en unos minutos.", 429, "SIGNUP_BUSY");
  }

  const signupToken = randomBytes(24).toString("base64url");
  const tokenHash = sha256(signupToken);
  const code = newCode();
  const data = {
    emailCanonico: canonicalEmail(dto.email),
    nombre: dto.nombre,
    passwordHash: await hashPassword(dto.password),
    codeHash: codeHashFor(tokenHash, dto.email, code),
    tokenHash,
    intentos: 0,
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
    creadoEn: new Date(),
    // Código de invitación: si no existe se ignora (no bloquea el registro)
    referidoPorId: await resolveReferrer(dto.referido),
  };
  await prisma.pendingRegistration.upsert({ where: { email: dto.email }, create: { email: dto.email, ...data }, update: data });

  try {
    await sendCodeEmail(dto.email, dto.nombre, code);
  } catch (err) {
    // Sin correo no hay forma de confirmar: no se deja el registro a medias
    await prisma.pendingRegistration.deleteMany({ where: { email: dto.email, tokenHash } });
    console.error("[auth] No se pudo enviar el código de registro:", (err as Error).message);
    throw new AppError("No pudimos enviar el código a ese correo. Revisa que esté bien escrito o continúa con Google.", 502);
  }

  return { pending: true as const, email: dto.email, signupToken };
}

async function findPending(email: unknown, signupToken: unknown) {
  if (typeof email !== "string" || typeof signupToken !== "string" || !email || !signupToken) throw stale();
  const row = await getPrisma().pendingRegistration.findUnique({ where: { email: email.trim().toLowerCase() } });
  // Otro navegador reinició el registro de este correo: este ya no vale
  if (!row || !sameHash(row.tokenHash, sha256(signupToken))) throw stale();
  if (row.creadoEn.getTime() + PENDING_TTL_MS < Date.now()) throw stale();
  return row;
}

/** Reenvía un código nuevo al mismo registro (misma espera de un minuto entre envíos). */
export async function resendSignupCode(email: unknown, signupToken: unknown) {
  const row = await findPending(email, signupToken);
  const seconds = cooldownLeft(row.creadoEn);
  if (seconds) throw coded(`Ya te enviamos un código. Espera ${seconds} s para pedir otro.`, 429, "CODE_COOLDOWN", { retryAfter: seconds });

  const code = newCode();
  await getPrisma().pendingRegistration.update({
    where: { id: row.id },
    data: { codeHash: codeHashFor(row.tokenHash, row.email, code), intentos: 0, expiresAt: new Date(Date.now() + CODE_TTL_MS), creadoEn: new Date() },
  });
  await sendCodeEmail(row.email, row.nombre, code);
  return { sent: true };
}

/** Paso 2: con el código correcto se crea la cuenta (ya verificada) y se inicia la sesión. */
export async function completeSignup(email: unknown, signupToken: unknown, input: unknown) {
  const code = typeof input === "string" ? input.replace(/\D/g, "") : "";
  if (code.length !== 6) throw new BadRequestError("Escribe el código de 6 dígitos");

  const prisma = getPrisma();
  const row = await findPending(email, signupToken);
  if (row.expiresAt.getTime() < Date.now()) throw coded("El código venció. Pide uno nuevo.", 400, "CODE_EXPIRED");
  if (row.intentos >= MAX_ATTEMPTS) throw coded("Demasiados intentos fallidos. Pide un código nuevo.", 400, "CODE_EXPIRED");

  if (!sameHash(row.codeHash, codeHashFor(row.tokenHash, row.email, code))) {
    await prisma.pendingRegistration.update({ where: { id: row.id }, data: { intentos: { increment: 1 } } });
    throw coded("El código no es correcto.", 400, "CODE_INVALID");
  }

  // Entre el envío del código y ahora pudo crearse la cuenta por otra vía (p. ej. con Google)
  await assertEmailFree(row.email);
  let user;
  try {
    user = await prisma.user.create({
      data: { nombre: row.nombre, email: row.email, emailCanonico: row.emailCanonico, passwordHash: row.passwordHash, emailVerificado: true, lastLoginAt: new Date(), ...(row.referidoPorId ? { referidoPorId: row.referidoPorId } : {}) },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new ConflictError("Ya existe una cuenta con este correo. Inicia sesión.");
    }
    throw err;
  }
  await prisma.pendingRegistration.deleteMany({ where: { id: row.id } });

  return { user: publicUser(user), token: generateToken({ userId: user.id, email: user.email, rol: user.rol }) };
}

/** Borra los registros que nadie confirmó. Devuelve cuántos. */
export async function purgePendingSignups(now = Date.now()) {
  const { count } = await getPrisma().pendingRegistration.deleteMany({ where: { creadoEn: { lt: new Date(now - PENDING_TTL_MS) } } });
  return count;
}
