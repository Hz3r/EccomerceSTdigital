import { AppError } from "../errors/appError.js";
import { DISPOSABLE_MESSAGE, isDisposableEmail } from "../utils/disposableEmail.js";

export interface RegisterDTO {
  nombre: string;
  email: string;
  password: string;
  /** Código de invitación de otro cliente (opcional) */
  referido?: string;
}

export interface LoginDTO {
  email: string;
  password: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateRegister = (data: unknown): RegisterDTO => {
  if (!data || typeof data !== "object") {
    throw new AppError("Request body is required", 400);
  }

  const { nombre, email, password, referido } = data as Record<string, unknown>;

  if (!nombre || typeof nombre !== "string" || nombre.trim().length < 2 || nombre.trim().length > 80) {
    throw new AppError("Nombre es requerido (de 2 a 80 caracteres)", 400);
  }

  if (!email || typeof email !== "string" || email.length > 254 || !EMAIL_REGEX.test(email.trim())) {
    throw new AppError("Email válido es requerido", 400);
  }

  if (isDisposableEmail(email)) {
    throw new AppError(DISPOSABLE_MESSAGE, 400);
  }

  // bcrypt solo usa los primeros 72 bytes: más que eso no suma seguridad y sí carga al servidor
  if (!password || typeof password !== "string" || password.length < 6 || password.length > 72) {
    throw new AppError("Password es requerido (de 6 a 72 caracteres)", 400);
  }

  return {
    nombre: nombre.trim(),
    email: email.toLowerCase().trim(),
    password,
    ...(typeof referido === "string" && referido.trim() ? { referido: referido.trim().slice(0, 32) } : {}),
  };
};

export const validateLogin = (data: unknown): LoginDTO => {
  if (!data || typeof data !== "object") {
    throw new AppError("Request body is required", 400);
  }

  const { email, password } = data as Record<string, unknown>;

  if (!email || typeof email !== "string" || !EMAIL_REGEX.test(email)) {
    throw new AppError("Email válido es requerido", 400);
  }

  if (!password || typeof password !== "string") {
    throw new AppError("Password es requerido", 400);
  }

  return {
    email: email.toLowerCase().trim(),
    password,
  };
};
