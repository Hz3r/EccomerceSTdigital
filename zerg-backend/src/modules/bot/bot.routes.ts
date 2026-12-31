import { Router, type Request, type Response, type Router as RouterType } from "express";
import { botKeyMiddleware } from "./bot.middleware.js";
import * as botService from "./bot.service.js";

// Entrada de Zerg (el bot de WhatsApp). No hay, ni debe haber, ruta para confirmar o rechazar pagos.
const router: RouterType = Router();

router.use(botKeyMiddleware);

router.get("/orders", async (req: Request, res: Response) => {
  res.status(200).json({ success: true, data: { pedidos: await botService.orders(req.query.ids) } });
});
router.get("/payments/:id/proof", async (req: Request, res: Response) => {
  res.sendFile(await botService.proof(req.params.id as string));
});
router.put("/items/:itemId/accesos/:clave", async (req: Request, res: Response) => {
  const data = await botService.ponerAcceso(req.params.itemId as string, req.params.clave as string, req.body ?? {});
  res.status(200).json({ success: true, data });
});
router.post("/orders/:id/completar", async (req: Request, res: Response) => {
  res.status(200).json({ success: true, data: await botService.completar(req.params.id as string) });
});

export default router;
