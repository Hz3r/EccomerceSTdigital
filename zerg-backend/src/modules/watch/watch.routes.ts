import { Router, type Request, type Response, type Router as RouterType } from "express";
import type { AuthRequest } from "../../types/index.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { roleMiddleware } from "../../middlewares/role.middleware.js";
import { watchSearchLimiter } from "../../middlewares/rateLimit.js";
import * as watch from "./watch.service.js";

const router: RouterType = Router();

// Tienda: ¿está disponible el buscador?
router.get("/status", async (_req: Request, res: Response) => {
  res.status(200).json({ success: true, data: { activo: (await watch.checkedStatus()).activo } });
});

// Tienda: ¿dónde se ve este título?
router.get("/search", watchSearchLimiter, async (req: Request, res: Response) => {
  try {
    res.status(200).json({ success: true, data: await watch.search(req.query.q) });
  } catch (err) {
    // Una caída de TMDB no es un error de la tienda: se avisa y el cliente puede reintentar
    if ((err as { statusCode?: number }).statusCode) throw err;
    res.status(503).json({ success: false, message: "El buscador no está disponible en este momento. Inténtalo en unos minutos." });
  }
});

// ==================== Admin ====================
router.use("/admin", authMiddleware, roleMiddleware("ADMIN"));

router.get("/admin", async (_req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await watch.adminState() });
});

router.put("/admin", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Guardado", data: await watch.adminUpdate(req.body) });
});

router.post("/admin/refresh", async (_req: AuthRequest, res: Response) => {
  try {
    const total = await watch.refreshTrending();
    res.status(200).json({ success: true, message: `${total} títulos actualizados`, data: await watch.adminState() });
  } catch (err) {
    res.status(502).json({ success: false, message: (err as Error).message });
  }
});

export default router;
