import { notifyUserOrFail } from "../notifications/notification.service.js";

// El único lugar donde se le avisa al cliente que sus accesos están listos.
// Aquí va después el mensaje en el chat de la web.
// Si el aviso no se pudo crear, lanza el error: quien llama decide si reintentar.
export async function avisarAccesosListos(order: { id: string; numeroOrden: string; userId: string | null }): Promise<void> {
  if (!order.userId) return;
  await notifyUserOrFail(order.userId, {
    tipo: "PEDIDO",
    titulo: "Tus accesos están listos",
    mensaje: `Ya puedes ver los accesos de tu pedido ${order.numeroOrden} en "Mis accesos".`,
    href: "/account?tab=accesos",
    orderId: order.id,
  });
}
