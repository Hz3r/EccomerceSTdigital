import type { Response } from "express";
import type { AuthRequest } from "../../types/index.js";
import * as orderService from "./order.service.js";
import { parseMetodo } from "../payments/payment.service.js";
import { verifyCaptcha } from "../../utils/captcha.js";
import { assertTrustedAccount } from "../auth/verification.service.js";

export const getAll = async (_req: AuthRequest, res: Response) => {
  const orders = await orderService.getAll();

  res.status(200).json({
    success: true,
    data: orders,
  });
};

export const getMine = async (req: AuthRequest, res: Response) => {
  const orders = await orderService.getMine(req.user!.userId);

  res.status(200).json({
    success: true,
    data: orders,
  });
};

export const getUnpaid = async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await orderService.getUnpaid(req.user!.userId) });
};

export const cancelMine = async (req: AuthRequest, res: Response) => {
  const data = await orderService.cancelUnpaid(req.user!.userId, req.params.numero as string);
  res.status(200).json({ success: true, message: "Pedido cancelado", data });
};

export const getById = async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const order = await orderService.getById(id, req.user);

  res.status(200).json({
    success: true,
    data: order,
  });
};

export const create = async (req: AuthRequest, res: Response) => {
  const { nombreCliente, email, telefono, whatsappLink, notas, items, metodoPago, captchaToken, puntos, cupon } =
    (req.body ?? {}) as Record<string, any>;
  const userId = req.user?.userId;

  // Anti-abuso: captcha y cuenta real (correo confirmado y, si está activo, el WhatsApp del pedido)
  if (req.user!.rol !== "ADMIN") await verifyCaptcha(captchaToken, req.ip);
  await assertTrustedAccount(req.user!, { telefono: typeof telefono === "string" ? telefono : "" });

  const order = await orderService.create({
    nombreCliente,
    email,
    accountEmail: req.user?.email,
    telefono,
    whatsappLink,
    notas,
    userId,
    // Del cliente solo se aceptan el plan y la cantidad de cada producto
    items: Array.isArray(items) ? items.map((i: { planId?: unknown; cantidad?: unknown }) => ({ planId: i?.planId as string, cantidad: i?.cantidad as number })) : items,
    puntos: typeof puntos === "number" ? puntos : undefined,
    cupon: typeof cupon === "string" ? cupon : undefined,
    metodoPago: parseMetodo(metodoPago),
  });

  res.status(201).json({
    success: true,
    message: "Orden creada exitosamente",
    data: order,
  });
};

export const updateStatus = async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const { status } = req.body;

  const order = await orderService.updateStatus(id, status);

  res.status(200).json({
    success: true,
    message: "Estado de orden actualizado",
    data: order,
  });
};

export const remove = async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const result = await orderService.remove(id);

  res.status(200).json({
    success: true,
    ...result,
  });
};
