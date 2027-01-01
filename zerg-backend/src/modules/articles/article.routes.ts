import { Router, type Request, type Response, type Router as RouterType } from "express";
import type { AuthRequest } from "../../types/index.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { roleMiddleware } from "../../middlewares/role.middleware.js";
import * as articles from "./article.service.js";
import * as watch from "../watch/watch.service.js";

const router: RouterType = Router();

// Tienda: novedades publicadas y estrenos de la semana
router.get("/", async (_req: Request, res: Response) => {
  // Estrenos: los automáticos de TMDB si están activos y hay alguno; si no, los cargados a mano
  const [novedades, manuales, automaticos] = await Promise.all([articles.published(), articles.releases(), watch.autoReleases().catch(() => null)]);
  res.status(200).json({ success: true, data: { novedades, estrenos: automaticos ?? manuales, dondeVer: watch.storeStatus().activo } });
});

// ==================== Admin ====================
router.use(authMiddleware, roleMiddleware("ADMIN"));

router.get("/admin", async (_req: AuthRequest, res: Response) => {
  const [novedades, estrenos] = await Promise.all([articles.adminList(), articles.adminReleases()]);
  res.status(200).json({ success: true, data: { novedades, estrenos } });
});

router.put("/admin/releases", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Estrenos guardados", data: await articles.adminSetReleases(req.body?.items) });
});

router.post("/admin", async (req: AuthRequest, res: Response) => {
  res.status(201).json({ success: true, message: "Artículo creado", data: await articles.adminCreate(req.body) });
});

router.put("/admin/:id", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Artículo guardado", data: await articles.adminUpdate(String(req.params.id), req.body) });
});

router.delete("/admin/:id", async (req: AuthRequest, res: Response) => {
  await articles.adminDelete(String(req.params.id));
  res.status(200).json({ success: true, message: "Artículo borrado" });
});

export default router;
