import type { Response } from "express";
import type { AuthRequest } from "../../types/index.js";
import * as authService from "./auth.service.js";
import { getGoogleClientId } from "../../utils/google.js";
import { BadRequestError } from "../../errors/appError.js";
import {
  validateRegister,
  validateLogin,
} from "../../validations/auth.schema.js";
import { verifyCaptcha } from "../../utils/captcha.js";
import { publicSecurityConfig } from "../../config/security.js";
import * as verification from "./verification.service.js";
import * as signup from "./signup.service.js";

export const register = async (req: AuthRequest, res: Response) => {
  const dto = validateRegister(req.body);
  await verifyCaptcha((req.body as { captchaToken?: unknown }).captchaToken, req.ip);
  const result = await authService.register(dto);

  // Con verificación de correo: aún no hay cuenta, solo un código enviado (202)
  if ("pending" in result) {
    res.status(202).json({ success: true, message: "Te enviamos un código para confirmar tu correo", data: result });
    return;
  }

  res.status(201).json({
    success: true,
    message: "Usuario registrado exitosamente",
    data: result,
  });
};

export const login = async (req: AuthRequest, res: Response) => {
  const dto = validateLogin(req.body);
  const result = await authService.login(dto);

  res.status(200).json({
    success: true,
    message: "Inicio de sesión exitoso",
    data: result,
  });
};

export const google = async (req: AuthRequest, res: Response) => {
  const credential = (req.body as { credential?: unknown } | undefined)?.credential;
  if (typeof credential !== "string" || !credential) {
    throw new BadRequestError("Falta el token de Google");
  }
  const result = await authService.google(credential, (req.body as { referido?: unknown }).referido);

  res.status(200).json({
    success: true,
    message: "Inicio de sesión exitoso",
    data: result,
  });
};

// La tienda pregunta si Google está configurado (y con qué Client ID) para mostrar el botón.
export const googleConfig = (_req: AuthRequest, res: Response) => {
  const clientId = getGoogleClientId();
  res.status(200).json({ success: true, data: { enabled: Boolean(clientId), clientId } });
};

export const getProfile = async (req: AuthRequest, res: Response) => {
  const userId = req.user?.userId;

  if (!userId) {
    res.status(401).json({ success: false, message: "No autenticado" });
    return;
  }

  const user = await authService.getProfile(userId);

  res.status(200).json({
    success: true,
    data: user,
  });
};

export const updateProfile = async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Datos guardados", data: await authService.updateProfile(req.user!.userId, req.body ?? {}) });
};

// La tienda pregunta qué protecciones están activas (captcha y verificación de correo / WhatsApp).
export const securityConfig = (_req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: publicSecurityConfig() });
};

const bodyField = (req: AuthRequest, field: string) => (req.body as Record<string, unknown> | undefined)?.[field];

export const sendEmailCode = async (req: AuthRequest, res: Response) => {
  const data = await verification.sendEmailCode(req.user!.userId);
  res.status(200).json({ success: true, message: data.alreadyVerified ? "Tu correo ya está verificado" : "Te enviamos un código a tu correo", data });
};

export const verifyEmail = async (req: AuthRequest, res: Response) => {
  const data = await verification.verifyEmailCode(req.user!.userId, bodyField(req, "code"));
  res.status(200).json({ success: true, message: "Correo verificado", data });
};

export const sendPhoneCode = async (req: AuthRequest, res: Response) => {
  const data = await verification.sendPhoneCode(req.user!.userId, bodyField(req, "telefono"));
  res.status(200).json({ success: true, message: data.alreadyVerified ? "Tu WhatsApp ya está verificado" : "Te enviamos un código por WhatsApp", data });
};

export const verifyPhone = async (req: AuthRequest, res: Response) => {
  const data = await verification.verifyPhoneCode(req.user!.userId, bodyField(req, "code"));
  res.status(200).json({ success: true, message: "WhatsApp verificado", data });
};

// Registro en dos pasos: confirmar el código crea la cuenta; reenviar pide un código nuevo.
export const verifySignup = async (req: AuthRequest, res: Response) => {
  const data = await signup.completeSignup(bodyField(req, "email"), bodyField(req, "signupToken"), bodyField(req, "code"));
  res.status(201).json({ success: true, message: "Usuario registrado exitosamente", data });
};

export const resendSignup = async (req: AuthRequest, res: Response) => {
  const data = await signup.resendSignupCode(bodyField(req, "email"), bodyField(req, "signupToken"));
  res.status(200).json({ success: true, message: "Código enviado", data });
};
