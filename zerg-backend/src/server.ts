import { drawRaffles } from "./modules/loyalty/games.service.js";
import { closeRanking } from "./modules/loyalty/community.service.js";
import { refreshIfStale } from "./modules/watch/watch.service.js";
import { generate as generateNews } from "./modules/articles/auto.service.js";
import dotenv from "dotenv";
dotenv.config();

import app from "./app.js";
import { warnPendingMigrations } from "./config/migrations.js";
import { loadWhatsappSettings } from "./modules/whatsapp/whatsapp.settings.js";
import { expireUnpaidOrders } from "./modules/orders/order.service.js";
import { unpaidOrderHours } from "./config/security.js";
import { expirePoints } from "./modules/loyalty/loyalty.service.js";
import { purgePendingSignups } from "./modules/auth/signup.service.js";
import { sendExpiryReminders } from "./modules/subscriptions/subscription.service.js";

// Vencimiento de puntos: al arrancar y luego una vez al día.
function schedulePointsExpiry() {
  const run = () =>
    expirePoints()
      .then((count) => count > 0 && console.log(`[loyalty] Vencieron los puntos de ${count} cuenta(s)`))
      .catch((err: unknown) => console.error("[loyalty] Falló el vencimiento de puntos:", (err as Error).message));
  void run();
  setInterval(run, 24 * 60 * 60 * 1000).unref();
}

// Sorteos: se sortean los periodos cerrados poco después de arrancar y cada 5 minutos.
function scheduleRaffleDraws() {
  const run = () =>
    drawRaffles()
      .then((count) => count > 0 && console.log(`[loyalty] ${count} sorteo(s) con ganador`))
      .catch((err: unknown) => console.error("[loyalty] Falló un sorteo:", (err as Error).message))
      // Al empezar un mes, premia el ranking del anterior
      .then(() => closeRanking())
      .then((count) => count && console.log(`[loyalty] Ranking cerrado: ${count} premio(s)`))
      .catch((err: unknown) => console.error("[loyalty] Falló el cierre del ranking:", (err as Error).message));
  setTimeout(run, 30_000).unref();
  setInterval(run, 5 * 60 * 1000).unref();
}

// Estrenos automáticos (TMDB): poco después de arrancar y cada 6 horas, si lo guardado ya tiene un día.
function scheduleWatchRefresh() {
  const run = () =>
    refreshIfStale()
      .then((count) => count > 0 && console.log(`[watch] ${count} títulos de la semana actualizados`))
      .catch((err: unknown) => console.error("[watch] No se actualizaron los estrenos:", (err as Error).message));
  setTimeout(run, 20_000).unref();
  setInterval(run, 6 * 60 * 60 * 1000).unref();
}

// Novedades automáticas: borradores con las series de la semana, productos nuevos, ofertas y ranking.
function scheduleAutoNews() {
  const run = () =>
    generateNews()
      .then((count) => count > 0 && console.log(`[novedades] ${count} borrador(es) automático(s) creados`))
      .catch((err: unknown) => console.error("[novedades] No se generaron los borradores:", (err as Error).message));
  setTimeout(run, 60_000).unref();
  setInterval(run, 6 * 60 * 60 * 1000).unref();
}

// Avisos de vencimiento de suscripciones (7 y 3 días antes y el último día): poco después de arrancar y cada hora.
function scheduleExpiryReminders() {
  const run = () =>
    sendExpiryReminders()
      .then((count) => count > 0 && console.log(`[subscriptions] ${count} aviso(s) de vencimiento enviados`))
      .catch((err: unknown) => console.error("[subscriptions] Fallaron los avisos de vencimiento:", (err as Error).message));
  setTimeout(run, 60_000).unref();
  setInterval(run, 60 * 60 * 1000).unref();
}

// Registros que nadie confirmó con el código: se borran al arrancar y cada 30 minutos.
function schedulePendingSignupPurge() {
  const run = () =>
    purgePendingSignups()
      .then((count) => count > 0 && console.log(`[auth] ${count} registro(s) sin confirmar borrados`))
      .catch((err: unknown) => console.error("[auth] Falló la limpieza de registros sin confirmar:", (err as Error).message));
  void run();
  setInterval(run, 30 * 60 * 1000).unref();
}

// Limpieza de pedidos sin pagar vencidos: al arrancar y luego cada 30 minutos.
function scheduleOrderExpiry() {
  if (unpaidOrderHours() <= 0) return;
  const run = () =>
    expireUnpaidOrders()
      .then((count) => count > 0 && console.log(`[orders] ${count} pedido(s) sin pagar caducaron`))
      .catch((err: unknown) => console.error("[orders] Falló la limpieza de pedidos sin pagar:", (err as Error).message));
  void run();
  setInterval(run, 30 * 60 * 1000).unref();
}

const PORT = process.env.PORT || 3001;

app.listen(PORT,()=>{
    console.log(`Server is running on port ${PORT}`);
    void warnPendingMigrations();
    void loadWhatsappSettings();
    scheduleOrderExpiry();
    schedulePointsExpiry();
    schedulePendingSignupPurge();
  scheduleExpiryReminders();
  scheduleWatchRefresh();
  scheduleAutoNews();
    scheduleRaffleDraws();
})

