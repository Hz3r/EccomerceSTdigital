import rateLimit, { ipKeyGenerator, type Options } from "express-rate-limit";
import type { Request } from "express";
import { verifyToken } from "../utils/token.js";

const MIN = 60 * 1000;

const limiter = (options: Partial<Options> & { message: string }) =>
  rateLimit({
    standardHeaders: true,
    legacyHeaders: false,
    ...options,
    message: { success: false, message: options.message },
  });

const ipKey = (req: Request) => ipKeyGenerator(req.ip ?? "");

/** Cuenta del token (si es válido) o, sin sesión, la IP: el límite sigue al usuario aunque cambie de IP. */
const userKey = (req: Request) => {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) {
    try {
      return `u:${verifyToken(header.slice(7)).userId}`;
    } catch {
      // Token inválido: se limita por IP
    }
  }
  return ipKey(req);
};

const onlyPost = (req: Request) => req.method !== "POST";
// Solo la creación (POST a la raíz del recurso): cancelar un pedido o responder una reseña no cuentan
const onlyCreate = (req: Request) => req.method !== "POST" || req.path !== "/";

// Límite general por IP. Ajustable con RATE_LIMIT_MAX.
export const generalLimiter = limiter({
  windowMs: 15 * MIN,
  max: Number(process.env.RATE_LIMIT_MAX) || 1000,
  message: "Demasiadas peticiones, intenta más tarde",
});

// Intentos de acceso (login, registro y Google) por IP.
export const authLimiter = limiter({
  windowMs: 15 * MIN,
  max: 10,
  skip: onlyPost,
  message: "Demasiados intentos de login, intenta más tarde",
});

// Intentos fallidos de login contra un mismo correo, vengan de la IP que vengan (fuerza bruta distribuida).
export const loginEmailLimiter = limiter({
  windowMs: 15 * MIN,
  max: 10,
  skip: onlyPost,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const email = (req.body as { email?: unknown } | undefined)?.email;
    return typeof email === "string" && email.trim() ? `e:${email.trim().toLowerCase().slice(0, 254)}` : ipKey(req);
  },
  message: "Demasiados intentos fallidos con este correo. Espera 15 minutos e inténtalo de nuevo.",
});

// Cuentas nuevas creadas desde una misma IP (solo cuentan los registros que sí se crearon).
export const registerLimiter = limiter({
  windowMs: 60 * MIN,
  max: Number(process.env.REGISTER_LIMIT_PER_HOUR) || 3,
  skip: onlyPost,
  skipFailedRequests: true,
  message: "Se crearon demasiadas cuentas desde esta conexión. Inténtalo más tarde.",
});

// Pedidos y reseñas por cuenta.
export const orderLimiter = limiter({
  windowMs: 60 * MIN,
  max: Number(process.env.ORDER_LIMIT_PER_HOUR) || 10,
  skip: onlyCreate,
  keyGenerator: userKey,
  message: "Hiciste demasiados pedidos en poco tiempo. Inténtalo más tarde.",
});

export const reviewLimiter = limiter({
  windowMs: 60 * MIN,
  max: 10,
  skip: onlyCreate,
  keyGenerator: userKey,
  message: "Enviaste demasiadas reseñas en poco tiempo. Inténtalo más tarde.",
});

// Códigos de verificación: pedir uno (envía un correo o un WhatsApp) y comprobarlo.
export const codeSendLimiter = limiter({
  windowMs: 60 * MIN,
  max: 6,
  keyGenerator: userKey,
  message: "Pediste demasiados códigos. Espera una hora e inténtalo de nuevo.",
});

export const codeCheckLimiter = limiter({
  windowMs: 15 * MIN,
  max: 20,
  keyGenerator: userKey,
  message: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
});

// Buscador "¿Dónde verlo?": cada búsqueda nueva sale a TMDB, así que se limita por IP.
export const watchSearchLimiter = limiter({
  windowMs: MIN,
  max: Number(process.env.WATCH_SEARCH_LIMIT) || 30,
  message: "Demasiadas búsquedas seguidas. Espera un momento.",
});
