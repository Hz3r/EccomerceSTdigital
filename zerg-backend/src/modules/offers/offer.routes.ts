import { Router, type Response, type Router as RouterType } from "express";
import type { AuthRequest } from "../../types/index.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { roleMiddleware } from "../../middlewares/role.middleware.js";
import * as offers from "./offer.service.js";

const router: RouterType = Router();

// Público: lo que la tienda muestra
router.get("/", async (_req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await offers.storefront() });
});

// ==================== Admin ====================
router.use(authMiddleware, roleMiddleware("ADMIN"));

router.get("/admin", async (_req: AuthRequest, res: Response) => {
  const [ofertas, packs, codigo] = await Promise.all([offers.adminOffers(), offers.adminPacks(), offers.adminCode()]);
  res.status(200).json({ success: true, data: { ofertas, packs, ...codigo } });
});
router.post("/admin", async (req: AuthRequest, res: Response) => {
  res.status(201).json({ success: true, message: "Oferta creada", data: await offers.adminCreateOffer(req.body) });
});
router.put("/admin/code", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Código del día guardado", data: await offers.adminSetCode(req.body?.codigo) });
});
router.post("/admin/packs", async (req: AuthRequest, res: Response) => {
  res.status(201).json({ success: true, message: "Pack creado", data: await offers.adminCreatePack(req.body) });
});
router.put("/admin/packs/:id", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Pack guardado", data: await offers.adminUpdatePack(String(req.params.id), req.body) });
});
router.delete("/admin/packs/:id", async (req: AuthRequest, res: Response) => {
  await offers.adminDeletePack(String(req.params.id));
  res.status(200).json({ success: true, message: "Pack borrado" });
});
router.put("/admin/:id", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Oferta guardada", data: await offers.adminUpdateOffer(String(req.params.id), req.body) });
});
router.delete("/admin/:id", async (req: AuthRequest, res: Response) => {
  await offers.adminDeleteOffer(String(req.params.id));
  res.status(200).json({ success: true, message: "Oferta borrada" });
});

export default router;
