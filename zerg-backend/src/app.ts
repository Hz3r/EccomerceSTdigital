import express, {
  type Application,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cors from "cors";
import helmet from "helmet";
import authRoutes from "./modules/auth/auth.routes.js";
import userRoutes from "./modules/users/user.routes.js";
import categoryRoutes from "./modules/categories/category.routes.js";
import productRoutes from "./modules/products/product.routes.js";
import planRoutes from "./modules/plans/plan.routes.js";
import orderRoutes from "./modules/orders/order.routes.js";
import reviewRoutes from "./modules/reviews/review.routes.js";
import uploadRoutes from "./modules/upload/upload.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import settingsRoutes from "./modules/settings/settings.routes.js";
import notificationRoutes from "./modules/notifications/notification.routes.js";
import paymentRoutes from "./modules/payments/payment.routes.js";
import supportRoutes from "./modules/support/support.routes.js";
import favoriteRoutes from "./modules/favorites/favorite.routes.js";
import pageRoutes from "./modules/pages/page.routes.js";
import credentialRoutes from "./modules/credentials/credential.routes.js";
import newsletterRoutes from "./modules/newsletter/newsletter.routes.js";
import loyaltyRoutes from "./modules/loyalty/loyalty.routes.js";
import couponRoutes from "./modules/coupons/coupon.routes.js";
import subscriptionRoutes from "./modules/subscriptions/subscription.routes.js";
import offerRoutes from "./modules/offers/offer.routes.js";
import watchRoutes from "./modules/watch/watch.routes.js";
import proofRoutes from "./modules/proofs/proof.routes.js";
import articleRoutes from "./modules/articles/article.routes.js";
import whatsappRoutes from "./modules/whatsapp/whatsapp.routes.js";
import { AppError } from "./errors/appError.js";
import { UPLOADS_DIR } from "./config/paths.js";
import { databaseConnectionError } from "./errors/database.js";
import { emitOnMutation, eventsHandler } from "./realtime/events.js";
import { trustProxySetting } from "./config/security.js";
import {
  authLimiter,
  generalLimiter,
  loginEmailLimiter,
  orderLimiter,
  registerLimiter,
  reviewLimiter,
} from "./middlewares/rateLimit.js";

const app: Application = express();

// Detrás de un proxy (Railway, Nginx…) la IP real del cliente llega en X-Forwarded-For: sin esto,
// todos los visitantes compartirían la IP del proxy y los límites por IP no distinguirían a nadie.
app.set("trust proxy", trustProxySetting());

// Las imágenes subidas se muestran en la tienda y el admin (otros orígenes).
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

// CORS va antes del límite para que un 429 llegue con sus cabeceras y el navegador pueda leerlo.
app.use(
  cors({
    origin: [
      process.env.FRONTEND_URL || "http://localhost:3000",
      process.env.ADMIN_URL || "http://localhost:3002",
      // Dominios extra permitidos (p. ej. dominio propio con y sin www), separados por coma.
      ...(process.env.EXTRA_CORS_ORIGINS || "")
        .split(",")
        .map((o) => o.trim().replace(/\/$/, ""))
        .filter(Boolean),
    ],
    credentials: true,
  })
);

// Tiempo real: la tienda y el admin escuchan aquí los cambios (fuera del límite general).
app.get("/api/events", eventsHandler);

// WhatsApp Business (webhook de Meta y estado de la conexión). Va antes de express.json y del límite general:
// el webhook necesita el cuerpo sin procesar para verificar la firma y Meta puede enviar ráfagas.
app.use("/api/whatsapp", whatsappRoutes);

app.use(generalLimiter);

// Webhooks de pago: cuerpo sin procesar para verificar la firma (express.json ya no lo toca).
app.use("/api/payments/webhooks", express.raw({ type: "*/*", limit: "1mb" }));
app.use(express.json({ limit: "1mb" }));

app.use(
  "/api/uploads",
  // Cada archivo subido tiene un nombre único y no cambia: el navegador (y el optimizador de imágenes
  // de la tienda) lo guardan en caché un año y no lo vuelven a pedir al recargar.
  express.static(UPLOADS_DIR, { maxAge: "365d", immutable: true })
);

app.get("/", (_req: Request, res: Response) => {
  res.send("ZERG-BACKEND: ONLINE");
});

app.use(emitOnMutation);

// El límite estricto es solo para intentos de acceso (login, registro y Google);
// /auth/profile se consulta en cada carga de página y no debe cerrar la sesión.
app.use(["/api/auth/login", "/api/auth/register", "/api/auth/google"], authLimiter);
app.use("/api/auth/login", loginEmailLimiter);
app.use("/api/auth/register", registerLimiter);
// Pedidos y reseñas: tope por cuenta (solo al crear)
app.use("/api/orders", orderLimiter);
app.use("/api/reviews", reviewLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/products", productRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/favorites", favoriteRoutes);
app.use("/api/pages", pageRoutes);
app.use("/api/credentials", credentialRoutes);
app.use("/api/newsletter", newsletterRoutes);
app.use("/api/loyalty", loyaltyRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api/offers", offerRoutes);
app.use("/api/articles", articleRoutes);
app.use("/api/watch", watchRoutes);
app.use("/api/proofs", proofRoutes);

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.data && { data: err.data }),
    });
    return;
  }

  // Archivo más grande que el límite (imágenes 5 MB, videos MAX_VIDEO_MB)
  if ((err as { code?: string }).code === "LIMIT_FILE_SIZE") {
    res.status(413).json({ success: false, message: "El archivo es demasiado grande" });
    return;
  }

  const dbError = databaseConnectionError(err);
  if (dbError) {
    res.status(dbError.statusCode).json({ success: false, message: dbError.message });
    return;
  }

  console.error("Unhandled error:", err);
  res.status(500).json({
    success: false,
    message: "Error interno del servidor",
  });
});

export default app;
