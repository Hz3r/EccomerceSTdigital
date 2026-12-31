import { Router, type Response, type Router as RouterType } from "express";
import type { AuthRequest } from "../../types/index.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { roleMiddleware } from "../../middlewares/role.middleware.js";
import { getRules, updateRules } from "./loyalty.rules.js";
import * as loyalty from "./loyalty.service.js";
import * as games from "./games.service.js";
import * as community from "./community.service.js";
import { assertTrustedAccount } from "../auth/verification.service.js";

const router: RouterType = Router();

// Reglas públicas: la tienda las usa para la página del programa y para estimar los puntos de una compra.
router.get("/rules", async (_req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await getRules() });
});

// Ranking del mes: lo ve cualquiera (solo primer nombre e inicial)
router.get("/ranking", async (_req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: { ...(await community.ranking(null)), misiones: await community.missionList() } });
});

router.use(authMiddleware);

// Ranking con mi posición, mis insignias y mi antigüedad (paga los premios recién conseguidos)
router.get("/community", async (req: AuthRequest, res: Response) => {
  const userId = req.user!.userId;
  const [progress, weekly] = [await community.progress(userId), await community.missions(userId)];
  res.status(200).json({ success: true, data: { ranking: await community.ranking(userId), ...progress, misiones: weekly.misiones, ganado: progress.ganado + weekly.ganado } });
});

router.get("/me", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await loyalty.summary(req.user!.userId) });
});

// Check-in diario y canje de puntos por cupones: solo cuentas con el correo confirmado
router.post("/checkin", async (req: AuthRequest, res: Response) => {
  await assertTrustedAccount(req.user!);
  res.status(200).json({ success: true, message: "Check-in reclamado", data: await loyalty.checkIn(req.user!.userId) });
});

router.post("/redeem-coupon", async (req: AuthRequest, res: Response) => {
  await assertTrustedAccount(req.user!);
  res.status(201).json({ success: true, message: "Cupón canjeado", data: await loyalty.redeemCoupon(req.user!.userId, req.body?.clave) });
});

// Juegos y sorteos con Zcoins: el servidor cobra, sortea y entrega
router.post("/games/:clave/play", async (req: AuthRequest, res: Response) => {
  await assertTrustedAccount(req.user!);
  res.status(200).json({ success: true, message: "Partida jugada", data: await games.play(req.user!.userId, req.params.clave) });
});

router.get("/raffles", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Sorteos", data: await games.raffles(req.user!.userId) });
});

router.post("/raffles/:clave/tickets", async (req: AuthRequest, res: Response) => {
  await assertTrustedAccount(req.user!);
  res.status(201).json({ success: true, message: "Tickets comprados", data: await games.buyTickets(req.user!.userId, req.params.clave, req.body?.cantidad) });
});

router.get("/referrals", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await loyalty.referralSummary(req.user!.userId) });
});

// ==================== Admin ====================
router.use(roleMiddleware("ADMIN"));

router.put("/rules", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, message: "Reglas guardadas", data: await updateRules(req.body) });
});

router.get("/admin/users", async (_req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await loyalty.adminList() });
});

router.get("/admin/users/:id", async (req: AuthRequest, res: Response) => {
  res.status(200).json({ success: true, data: await loyalty.summary(req.params.id as string) });
});

router.post("/admin/users/:id/adjust", async (req: AuthRequest, res: Response) => {
  const body = (req.body ?? {}) as { puntos?: unknown; motivo?: unknown };
  const data = await loyalty.adminAdjust(req.params.id as string, body.puntos, body.motivo);
  res.status(200).json({ success: true, message: "Puntos actualizados", data });
});

export default router;
