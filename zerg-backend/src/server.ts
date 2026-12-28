import dotenv from "dotenv";
dotenv.config();

import app from "./app.js";
import { warnPendingMigrations } from "./config/migrations.js";
import { loadWhatsappSettings } from "./modules/whatsapp/whatsapp.settings.js";
import { expireUnpaidOrders } from "./modules/orders/order.service.js";
import { unpaidOrderHours } from "./config/security.js";
import { purgePendingSignups } from "./modules/auth/signup.service.js";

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
    schedulePendingSignupPurge();
})

