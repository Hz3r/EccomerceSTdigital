import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import * as coupons from "../coupon.service.js";

const USER = "cliente-1";
const coupon = (extra: Record<string, unknown> = {}) => ({
  id: "cup-1", codigo: "ZERG10", titulo: "10% de descuento", tipo: "PORCENTAJE", valor: 10, tope: 15, minimo: 30,
  venceEn: new Date(Date.now() + 5 * 86_400_000), maxUsos: null, origen: "Promoción", isActivo: true, userId: null, creadoEn: new Date(), ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.coupon.findUnique.mockResolvedValue(coupon());
  mockPrisma.order.count.mockResolvedValue(0);
  mockPrisma.userCoupon.findUnique.mockResolvedValue(null);
});

describe("descuento", () => {
  it("porcentaje con tope, monto y mínimo", () => {
    expect(coupons.discountFor(coupon(), 80)).toBe(8);
    expect(coupons.discountFor(coupon(), 400)).toBe(15);
    expect(coupons.discountFor(coupon(), 29.99)).toBe(0);
    expect(coupons.discountFor(coupon({ tipo: "MONTO", valor: 5, tope: null, minimo: 0 }), 3)).toBe(3);
  });
});

describe("usar un cupón", () => {
  it("cotiza el descuento sin importar mayúsculas ni espacios", async () => {
    const res = await coupons.quote(USER, " zerg10 ", 80);
    expect(mockPrisma.coupon.findUnique).toHaveBeenCalledWith({ where: { codigo: "ZERG10" } });
    expect(res).toMatchObject({ descuento: 8, cupon: { codigo: "ZERG10", tipo: "porcentaje", estado: "disponible" } });
  });

  it("rechaza un código inexistente, apagado o de otro cliente con el mismo mensaje", async () => {
    for (const row of [null, coupon({ isActivo: false }), coupon({ userId: "otro" })]) {
      mockPrisma.coupon.findUnique.mockResolvedValue(row);
      await expect(coupons.quote(USER, "ZERG10", 80)).rejects.toThrow("Ese código no existe");
    }
  });

  it("rechaza vencido, ya usado, agotado y por debajo del mínimo", async () => {
    mockPrisma.coupon.findUnique.mockResolvedValue(coupon({ venceEn: new Date(Date.now() - 1000) }));
    await expect(coupons.quote(USER, "ZERG10", 80)).rejects.toThrow("ya venció");

    mockPrisma.coupon.findUnique.mockResolvedValue(coupon());
    mockPrisma.order.count.mockResolvedValueOnce(1);
    await expect(coupons.quote(USER, "ZERG10", 80)).rejects.toThrow("Ya usaste");

    mockPrisma.coupon.findUnique.mockResolvedValue(coupon({ maxUsos: 2 }));
    mockPrisma.order.count.mockResolvedValueOnce(0).mockResolvedValueOnce(2);
    await expect(coupons.quote(USER, "ZERG10", 80)).rejects.toThrow("se agotó");

    mockPrisma.coupon.findUnique.mockResolvedValue(coupon());
    await expect(coupons.quote(USER, "ZERG10", 20)).rejects.toThrow("Te faltan S/ 10.00");
  });

  it("los pedidos cancelados no cuentan como uso", async () => {
    await coupons.quote(USER, "ZERG10", 80);
    expect(mockPrisma.order.count).toHaveBeenCalledWith({ where: { couponId: "cup-1", status: { not: "CANCELADO" }, userId: USER } });
  });

  it("en el pedido: sin código no descuenta y sin cuenta no se puede", async () => {
    expect(await coupons.applyToOrder(USER, undefined, 80)).toEqual({ couponId: null, cuponCodigo: null, descuento: 0 });
    await expect(coupons.applyToOrder(undefined, "ZERG10", 80)).rejects.toThrow("Inicia sesión");
    expect(await coupons.applyToOrder(USER, "zerg10", 80)).toEqual({ couponId: "cup-1", cuponCodigo: "ZERG10", descuento: 8 });
  });
});

describe("mis cupones", () => {
  it("guardar un código lo añade una sola vez", async () => {
    await coupons.claim(USER, "ZERG10");
    expect(mockPrisma.userCoupon.create).toHaveBeenCalledWith({ data: { userId: USER, couponId: "cup-1" } });
    mockPrisma.userCoupon.findUnique.mockResolvedValue({ id: "uc-1" });
    await expect(coupons.claim(USER, "ZERG10")).rejects.toThrow("Ya tienes ese cupón");
  });

  it("lista guardados y personales, marcando los usados", async () => {
    mockPrisma.userCoupon.findMany.mockResolvedValue([{ coupon: coupon() }]);
    mockPrisma.coupon.findMany.mockResolvedValue([coupon({ id: "cup-2", codigo: "CUMPLE", userId: USER })]);
    mockPrisma.order.findMany.mockResolvedValue([{ couponId: "cup-1", coupon: coupon() }, { couponId: "cup-3", coupon: coupon({ id: "cup-3", codigo: "ESCRITO" }) }]);
    const list = await coupons.mine(USER);
    // ESCRITO no estaba guardado: se usó escribiéndolo en el carrito y aun así sale como usado
    expect(list.map((c) => [c.codigo, c.estado])).toEqual([["CUMPLE", "disponible"], ["ZERG10", "usado"], ["ESCRITO", "usado"]]);
  });
});

describe("admin", () => {
  it("valida el cupón al crearlo", async () => {
    await expect(coupons.adminCreate({ codigo: "a", titulo: "Promo", tipo: "MONTO", valor: 5 })).rejects.toThrow("código");
    await expect(coupons.adminCreate({ codigo: "PROMO", titulo: "Promo", tipo: "PORCENTAJE", valor: 150 })).rejects.toThrow("100");
    await expect(coupons.adminCreate({ codigo: "PROMO", titulo: "Promo", tipo: "MONTO", valor: 0 })).rejects.toThrow("valor");
    mockPrisma.coupon.create.mockResolvedValue(coupon({ codigo: "PROMO5", tipo: "MONTO", valor: 5 }));
    await coupons.adminCreate({ codigo: " promo5 ", titulo: "S/ 5 de descuento", tipo: "MONTO", valor: "5", minimo: 20, maxUsos: "100" });
    expect(mockPrisma.coupon.create.mock.calls[0]![0].data).toEqual({ codigo: "PROMO5", titulo: "S/ 5 de descuento", tipo: "MONTO", valor: 5, minimo: 20, maxUsos: 100 });
  });
});
