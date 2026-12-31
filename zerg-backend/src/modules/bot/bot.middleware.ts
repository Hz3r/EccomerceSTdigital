import { createHash, timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../errors/appError.js";

const MIN_CLAVE = 32;

// Se comparan los hashes: siempre miden lo mismo, así que el tiempo no delata ni el largo de la clave.
const hash = (value: string) => createHash("sha256").update(value).digest();

/** Entrada de Zerg: su propia clave en `x-api-key`. Sin BOT_API_KEY (o muy corta) estas rutas no existen. */
export function botKeyMiddleware(req: Request, res: Response, next: NextFunction) {
  const clave = process.env.BOT_API_KEY?.trim() ?? "";
  if (clave.length < MIN_CLAVE) return next("router");

  res.setHeader("Cache-Control", "no-store");
  const recibida = req.headers["x-api-key"];
  if (typeof recibida !== "string" || !timingSafeEqual(hash(recibida), hash(clave))) throw new UnauthorizedError("Clave no válida");
  next();
}
