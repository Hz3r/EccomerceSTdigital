import { Router, type Response, type Router as RouterType } from "express";
import type { AuthRequest } from "../../types/index.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import * as subscriptions from "./subscription.service.js";

const router: RouterType = Router();
router.use(authMiddleware);

router.get("/mine", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await subscriptions.mine(req.user!.userId) });
});

// Renovar en 1 clic: crea el pedido y devuelve su número para ir a pagarlo
router.post("/:itemId/renew", async (req: AuthRequest, res: Response) => {
  const order = await subscriptions.renew(req.user!.userId, String(req.params.itemId), req.body?.planId);
  res.status(201).json({ success: true, message: "Pedido de renovación creado", data: { numeroOrden: order.numeroOrden, total: Number(order.total) } });
});

export default router;
