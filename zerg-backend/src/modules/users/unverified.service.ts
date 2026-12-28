import { getPrisma } from "../../config/database.js";
import { isDisposableEmail } from "../../utils/disposableEmail.js";

// Cuentas sin confirmar y sin compras: lo que deja un ataque de registros masivos.
// El panel las lista con señales para distinguirlas y permite borrarlas en bloque.
// El borrado vuelve a aplicar este mismo filtro en el servidor: nunca toca administradores,
// cuentas de Google, cuentas con el correo o el WhatsApp confirmados ni clientes con una compra entregada.

const UNVERIFIED = {
  rol: "CLIENTE" as const,
  googleId: null,
  emailVerificado: false,
  telefonoVerificado: null,
  orders: { none: { status: { in: ["ENVIADO" as const, "COMPLETADO" as const] } } },
};

/** Cuentas creadas casi a la vez: una persona no crea 5 cuentas en 10 minutos. */
const BURST_WINDOW_MS = 10 * 60 * 1000;
const BURST_MIN = 5;

export const MAX_BULK_DELETE = 500;

export async function listUnverified() {
  const users = await getPrisma().user.findMany({
    where: UNVERIFIED,
    select: {
      id: true,
      nombre: true,
      email: true,
      isActive: true,
      lastLoginAt: true,
      creadoEn: true,
      _count: { select: { orders: true, reviews: true } },
    },
    orderBy: { creadoEn: "desc" },
  });

  // Ráfagas: se cuenta cuántas cuentas de la lista nacieron en la misma ventana de 10 minutos
  const times = users.map((u) => u.creadoEn.getTime()).sort((a, b) => a - b);
  const inBurst = (time: number) => {
    let count = 0;
    for (const other of times) {
      if (other > time + BURST_WINDOW_MS) break;
      if (other >= time - BURST_WINDOW_MS) count++;
    }
    return count >= BURST_MIN;
  };

  return users.map(({ _count, ...user }) => ({
    ...user,
    pedidos: _count.orders,
    resenas: _count.reviews,
    correoTemporal: isDisposableEmail(user.email),
    rafaga: inBurst(user.creadoEn.getTime()),
  }));
}

/** Borra las cuentas indicadas que siguen sin confirmar y sin compras (y sus reseñas). Devuelve cuántas. */
export async function deleteUnverified(ids: string[]) {
  const prisma = getPrisma();
  const rows = await prisma.user.findMany({ where: { ...UNVERIFIED, id: { in: ids } }, select: { id: true } });
  const safeIds = rows.map((r) => r.id);
  if (safeIds.length === 0) return { deleted: 0, skipped: ids.length };

  // Las reseñas impiden borrar la cuenta; los pedidos sin pagar quedan sin dueño y caducan solos
  await prisma.$transaction([
    prisma.review.deleteMany({ where: { userId: { in: safeIds } } }),
    prisma.user.deleteMany({ where: { id: { in: safeIds } } }),
  ]);
  return { deleted: safeIds.length, skipped: ids.length - safeIds.length };
}
