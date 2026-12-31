import { Router, type Response, type Router as RouterType } from "express";
import type { AuthRequest } from "../../types/index.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { roleMiddleware } from "../../middlewares/role.middleware.js";
import * as coupons from "./coupon.service.js";

const router: RouterType = Router();
router.use(authMiddleware);

router.get("/mine", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await coupons.mine(req.user!.userId) });
});

router.post("/quote", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await coupons.quote(req.user!.userId, req.body?.codigo, req.body?.subtotal) });
});

router.post("/claim", async (req: AuthRequest, res: Response) => {
  res.status(201).json({ success: true, message: "Cupón guardado", data: await coupons.claim(req.user!.userId, req.body?.codigo) });
});

// ==================== Admin ====================
router.use(roleMiddleware("ADMIN"));

router.get("/admin", async (_req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await coupons.adminList() });
});

router.post("/admin", async (req: AuthRequest, res: Response) => {
  res.status(201).json({ success: true, message: "Cupón creado", data: await coupons.adminCreate(req.body) });
});

router.put("/admin/:id", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Cupón guardado", data: await coupons.adminUpdate(String(req.params.id), req.body) });
});

router.delete("/admin/:id", async (req: AuthRequest, res: Response) => {
  await coupons.adminDelete(String(req.params.id));
  res.status(200).json({ success: true, message: "Cupón borrado" });
});

export default router;
