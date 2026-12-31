import type { Response } from "express";
import type { AuthRequest } from "../../types/index.js";
import * as userService from "./user.service.js";
import * as unverified from "./unverified.service.js";
import { BadRequestError } from "../../errors/appError.js";

export const getAll = async (_req: AuthRequest, res: Response) => {
  const users = await userService.getAll();

  res.status(200).json({
    success: true,
    data: users,
  });
};

export const getById = async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const user = await userService.getById(id);

  res.status(200).json({
    success: true,
    data: user,
  });
};

export const update = async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const { nombre, rol, isActive } = req.body;

  const user = await userService.update(id, { nombre, rol, isActive });

  res.status(200).json({
    success: true,
    message: "Usuario actualizado",
    data: user,
  });
};

export const remove = async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;

  if (req.user?.userId === id) {
    res.status(400).json({
      success: false,
      message: "No puedes eliminar tu propio usuario",
    });
    return;
  }

  const result = await userService.remove(id);

  res.status(200).json({
    success: true,
    ...result,
  });
};

// Cuentas sin confirmar y sin compras (limpieza tras un ataque de registros masivos)
export const getUnverified = async (_req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await unverified.listUnverified() });
};

export const removeUnverified = async (req: AuthRequest, res: Response) => {
  const ids = (req.body as { ids?: unknown } | undefined)?.ids;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > unverified.MAX_BULK_DELETE || !ids.every((id) => typeof id === "string" && id)) {
    throw new BadRequestError(`Indica entre 1 y ${unverified.MAX_BULK_DELETE} cuentas para borrar`);
  }
  const result = await unverified.deleteUnverified([...new Set(ids as string[])]);
  res.status(200).json({ success: true, message: `${result.deleted} cuenta(s) eliminadas`, data: result });
};
