import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import { mockOrder, mockPlan } from "../../../test/fixtures/index.js";
import * as orderService from "../order.service.js";

describe("Order Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getAll", () => {
    it("debería retornar todas las órdenes con items y usuario", async () => {
      const orderFull = {
        ...mockOrder,
        items: [{ id: "item-1", plan: { id: mockPlan.id, nombre: mockPlan.nombre, precio: mockPlan.precio } }],
        user: { id: "user-1", nombre: "Test", email: "test@test.com" },
      };
      mockPrisma.order.findMany.mockResolvedValue([orderFull]);

      const result = await orderService.getAll();

      expect(result).toEqual([{ ...orderFull, payment: null }]);
      expect(mockPrisma.order.findMany).toHaveBeenCalled();
    });
  });

  describe("getById", () => {
    it("debería retornar una orden por ID", async () => {
      const orderFull = {
        ...mockOrder,
        items: [],
        user: { id: "user-1", nombre: "Test", email: "test@test.com" },
      };
      mockPrisma.order.findUnique.mockResolvedValue(orderFull);

      const result = await orderService.getById("test-order-id");

      expect(result).toEqual(orderFull);
    });

    it("debería lanzar error si la orden no existe", async () => {
      mockPrisma.order.findUnique.mockResolvedValue(null);

      await expect(orderService.getById("non-existent-id")).rejects.toThrow("Orden no encontrada");
    });
  });

  describe("create", () => {
    it("debería crear una orden correctamente", async () => {
      mockPrisma.plan.findUnique.mockResolvedValue(mockPlan);
      mockPrisma.order.create.mockResolvedValue(mockOrder);

      const result = await orderService.create({
        nombreCliente: "Juan Pérez",
        email: "juan@test.com",
        telefono: "987654321",
        items: [{ planId: "test-plan-id", cantidad: 1 }],
      });

      expect(result).toEqual(mockOrder);
      expect(mockPrisma.order.create).toHaveBeenCalled();
    });

    it("el WhatsApp es obligatorio y el correo vacío usa el de la cuenta", async () => {
      mockPrisma.plan.findUnique.mockResolvedValue(mockPlan);
      mockPrisma.order.create.mockResolvedValue(mockOrder);
      const base = { nombreCliente: "Juan", items: [{ planId: "test-plan-id", cantidad: 1 }] };

      await expect(orderService.create({ ...base, email: "juan@test.com" })).rejects.toThrow("WhatsApp");
      await expect(orderService.create({ ...base, email: "juan@test.com", telefono: "12345" })).rejects.toThrow("WhatsApp");
      expect(mockPrisma.order.create).not.toHaveBeenCalled();

      await orderService.create({ ...base, email: "", accountEmail: "cuenta@test.com", telefono: "+51 987 654 321" });
      expect(mockPrisma.order.create.mock.calls[0]![0].data).toMatchObject({ email: "cuenta@test.com", telefono: "+51987654321" });

      await orderService.create({ ...base, email: " otro@test.com ", accountEmail: "cuenta@test.com", telefono: "987-654-321" });
      expect(mockPrisma.order.create.mock.calls[1]![0].data).toMatchObject({ email: "otro@test.com", telefono: "987654321" });
    });

    it("no permite comprar un producto agotado ni más unidades que el stock", async () => {
      const order = (cantidad: number) =>
        orderService.create({ nombreCliente: "Juan", email: "juan@test.com", telefono: "987654321", items: [{ planId: "test-plan-id", cantidad }] });
      const withProduct = (product: Record<string, unknown>) =>
        mockPrisma.plan.findUnique.mockResolvedValue({ ...mockPlan, product: { nombre: "Netflix", ...product } });

      withProduct({ disponible: false, stock: null });
      await expect(order(1)).rejects.toThrow("Netflix está agotado");
      withProduct({ disponible: true, stock: 0 });
      await expect(order(1)).rejects.toThrow("agotado");
      withProduct({ disponible: true, stock: 2 });
      await expect(order(3)).rejects.toThrow("Solo quedan 2");
      expect(mockPrisma.order.create).not.toHaveBeenCalled();

      mockPrisma.order.create.mockResolvedValue(mockOrder);
      await expect(order(2)).resolves.toEqual(mockOrder);
    });

    it("debería lanzar error si no hay items", async () => {
      await expect(
        orderService.create({
          nombreCliente: "Juan Pérez",
          email: "juan@test.com",
        telefono: "987654321",
          items: [],
        })
      ).rejects.toThrow("La orden debe tener al menos un item");
    });

    it("debería lanzar error si el plan no existe", async () => {
      mockPrisma.plan.findUnique.mockResolvedValue(null);

      await expect(
        orderService.create({
          nombreCliente: "Juan Pérez",
          email: "juan@test.com",
        telefono: "987654321",
          items: [{ planId: "non-existent-plan", cantidad: 1 }],
        })
      ).rejects.toThrow("Plan no encontrado");
    });

    it("debería lanzar error si el plan está inactivo", async () => {
      mockPrisma.plan.findUnique.mockResolvedValue({ ...mockPlan, isActivo: false });

      await expect(
        orderService.create({
          nombreCliente: "Juan Pérez",
          email: "juan@test.com",
        telefono: "987654321",
          items: [{ planId: "test-plan-id", cantidad: 1 }],
        })
      ).rejects.toThrow("Plan inactivo");
    });
  });

  describe("create: validaciones anti-abuso", () => {
    const base = { nombreCliente: "Test User", email: "test@test.com", telefono: "987654321" };

    it("rechaza cantidades negativas, decimales o enormes", async () => {
      for (const cantidad of [-5, 0, 1.5, 101, "2" as unknown as number]) {
        await expect(orderService.create({ ...base, items: [{ planId: "test-plan-id", cantidad }] })).rejects.toThrow(/cantidad entre 1 y 100/);
      }
      expect(mockPrisma.order.create).not.toHaveBeenCalled();
    });

    it("rechaza correos temporales en el pedido", async () => {
      await expect(
        orderService.create({ ...base, email: "bot@mailinator.com", items: [{ planId: "test-plan-id", cantidad: 1 }] })
      ).rejects.toThrow(/correos temporales/);
      expect(mockPrisma.order.create).not.toHaveBeenCalled();
    });
  });

  describe("expireUnpaidOrders", () => {
    it("borra los pedidos sin pagar más viejos que el límite y respeta los que tienen pago en curso", async () => {
      mockPrisma.order.findMany.mockResolvedValue([{ id: "o1", numeroOrden: "ORD-1", payments: [{ comprobante: null }] }]);
      const now = Date.parse("2026-11-30T12:00:00Z");

      await expect(orderService.expireUnpaidOrders(now)).resolves.toBe(1);

      const cutoff = new Date("2026-11-29T12:00:00Z");
      expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: "PENDIENTE",
            creadoEn: { lt: cutoff },
            payments: { some: {}, none: { OR: [{ estado: { in: ["EN_REVISION", "PAGADO"] } }, { actualizado: { gte: cutoff } }] } },
          },
        })
      );
      expect(mockPrisma.orderItem.deleteMany).toHaveBeenCalledWith({ where: { orderId: "o1" } });
      expect(mockPrisma.order.delete).toHaveBeenCalledWith({ where: { id: "o1" } });
    });

    it("ORDER_UNPAID_HOURS=0 la desactiva", async () => {
      process.env.ORDER_UNPAID_HOURS = "0";
      await expect(orderService.expireUnpaidOrders()).resolves.toBe(0);
      delete process.env.ORDER_UNPAID_HOURS;
      expect(mockPrisma.order.findMany).not.toHaveBeenCalled();
    });
  });

  describe("updateStatus", () => {
    it("debería actualizar el estado de una orden", async () => {
      mockPrisma.order.findUnique.mockResolvedValue(mockOrder);
      mockPrisma.order.update.mockResolvedValue({ ...mockOrder, status: "ENVIADO" });

      const result = await orderService.updateStatus("test-order-id", "ENVIADO");

      expect(result.status).toBe("ENVIADO");
    });

    it("debería lanzar error si la orden no existe", async () => {
      mockPrisma.order.findUnique.mockResolvedValue(null);

      await expect(
        orderService.updateStatus("non-existent-id", "ENVIADO")
      ).rejects.toThrow("Orden no encontrada");
    });
  });

  describe("remove", () => {
    it("debería eliminar una orden y sus items", async () => {
      mockPrisma.order.findUnique.mockResolvedValue(mockOrder);
      mockPrisma.orderItem.deleteMany.mockResolvedValue({ count: 1 });
      mockPrisma.order.delete.mockResolvedValue(mockOrder);

      const result = await orderService.remove("test-order-id");

      expect(result).toEqual({ message: "Orden eliminada exitosamente" });
      expect(mockPrisma.orderItem.deleteMany).toHaveBeenCalledWith({
        where: { orderId: "test-order-id" },
      });
    });

    it("debería lanzar error si la orden no existe", async () => {
      mockPrisma.order.findUnique.mockResolvedValue(null);

      await expect(orderService.remove("non-existent-id")).rejects.toThrow("Orden no encontrada");
    });
  });
});
