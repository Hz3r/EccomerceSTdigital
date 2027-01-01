import { Router, type Request, type Response, type Router as RouterType } from "express";
import type { AuthRequest } from "../../types/index.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { roleMiddleware } from "../../middlewares/role.middleware.js";
import * as proofs from "./proof.service.js";

const router: RouterType = Router();

// Tienda: comprobantes de pago para la portada
router.get("/", async (_req: Request, res: Response) => {
  res.status(200).json({ success: true, data: await proofs.published() });
});

router.use("/admin", authMiddleware, roleMiddleware("ADMIN"));

router.get("/admin", async (_req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: { items: await proofs.adminList(), maximo: proofs.MAX_PROOFS } });
});

router.put("/admin", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Comprobantes guardados", data: { items: await proofs.adminSet(req.body?.items) } });
});

export default router;
