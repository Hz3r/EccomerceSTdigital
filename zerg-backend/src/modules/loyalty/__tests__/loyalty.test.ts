import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import { mockPlan } from "../../../test/fixtures/index.js";
import { checkinReward, DEFAULT_RULES, levelFor, limaDate, season, normalizeRules, pointsFor, quoteRedeem, resetRulesCache } from "../loyalty.rules.js";
import * as loyalty from "../loyalty.service.js";
import * as orderService from "../../orders/order.service.js";

const USER = "cliente-1";
const saldo = (puntos: number) => mockPrisma.pointMovement.aggregate.mockResolvedValue({ _sum: { puntos } });
const gasto = (total: number) => mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total } });
const created = () => mockPrisma.pointMovement.create.mock.calls.map((c) => (c[0] as { data: Record<string, unknown> }).data);

beforeEach(() => {
  vi.clearAllMocks();
  resetRulesCache(DEFAULT_RULES);
  saldo(0);
  gasto(0);
  mockPrisma.pointMovement.findMany.mockResolvedValue([]);
  mockPrisma.pointMovement.create.mockResolvedValue({ id: "mov-1" });
});

describe("reglas", () => {
  it("el rango sale de lo comprado en la temporada", () => {
    expect(levelFor(DEFAULT_RULES, 0)).toMatchObject({ nivel: { clave: "bronce" }, siguiente: { clave: "plata" }, falta: 60 });
    expect(levelFor(DEFAULT_RULES, 60).nivel.clave).toBe("plata");
    expect(levelFor(DEFAULT_RULES, 149.99)).toMatchObject({ nivel: { clave: "plata" }, falta: 0.01 });
    expect(levelFor(DEFAULT_RULES, 5000)).toMatchObject({ nivel: { clave: "diamante" }, siguiente: null, falta: 0 });
  });

  it("los puntos de una compra se redondean hacia abajo", () => {
    expect(pointsFor(89.9, 3)).toBe(269);
    expect(pointsFor(89.9, 7)).toBe(629);
    expect(pointsFor(-5, 3)).toBe(0);
  });

  it("el canje respeta el mínimo, el saldo y el tope del 30 %", () => {
    // Saldo bajo el mínimo: nada
    expect(quoteRedeem(DEFAULT_RULES, 499, 100)).toMatchObject({ puntos: 0, maximo: 0 });
    // Tope: 30 % de S/ 100 = S/ 30 = 3000 puntos
    expect(quoteRedeem(DEFAULT_RULES, 10_000, 100)).toEqual({ puntos: 3000, descuento: 30, maximo: 3000, descuentoMaximo: 30 });
    // Saldo menor que el tope
    expect(quoteRedeem(DEFAULT_RULES, 800, 100)).toMatchObject({ puntos: 800, descuento: 8 });
    // Pide menos de lo disponible, o más (se recorta)
    expect(quoteRedeem(DEFAULT_RULES, 10_000, 100, 1000)).toMatchObject({ puntos: 1000, descuento: 10 });
    expect(quoteRedeem(DEFAULT_RULES, 10_000, 100, 99_999).puntos).toBe(3000);
    expect(quoteRedeem(DEFAULT_RULES, 10_000, 100, -50).puntos).toBe(0);
  });

  it("normaliza reglas guardadas: completa lo que falta y acota lo absurdo", () => {
    const rules = normalizeRules({ canjeMaxPorcentaje: 500, canjeMinimo: -3, niveles: [{ nombre: "VIP", gastoMinimo: 300, puntosPorSol: 9 }, { nombre: "Base", gastoMinimo: 50, puntosPorSol: 2 }] });
    expect(rules.canjeMaxPorcentaje).toBe(90);
    expect(rules.canjeMinimo).toBe(0);
    expect(rules.puntosPorSolDescuento).toBe(100);
    // Ordenados por gasto y el primero siempre arranca en 0
    expect(rules.niveles.map((n) => [n.nombre, n.gastoMinimo])).toEqual([["Base", 0], ["VIP", 300]]);
    expect(normalizeRules(null)).toEqual(DEFAULT_RULES);
  });
});

describe("puntos por pedido", () => {
  const order = { numeroOrden: "ORD-1", userId: USER, status: "ENVIADO", total: 89.9 };

  it("un pedido entregado da los puntos del nivel y el bono de primera compra", async () => {
    gasto(40);
    await loyalty.syncOrderPoints(order);
    expect(created()).toEqual([
      expect.objectContaining({ userId: USER, tipo: "COMPRA", puntos: 269, referencia: "ORD-1" }),
      expect.objectContaining({ tipo: "BONO", puntos: 200, clave: `primera-compra:${USER}` }),
    ]);
    expect(mockPrisma.notification.create).toHaveBeenCalledWith({ data: expect.objectContaining({ titulo: "Ganaste 469 Zcoins" }) });
  });

  it("un cliente Oro gana 5 puntos por sol", async () => {
    gasto(200);
    await loyalty.syncOrderPoints({ ...order, total: 100 });
    expect(created()[0]).toMatchObject({ tipo: "COMPRA", puntos: 500 });
  });

  it("no paga dos veces el mismo pedido ni el bono de primera compra", async () => {
    mockPrisma.pointMovement.findMany.mockResolvedValue([{ tipo: "COMPRA", puntos: 269 }]);
    await loyalty.syncOrderPoints({ ...order, status: "COMPLETADO" });
    expect(mockPrisma.pointMovement.create).not.toHaveBeenCalled();

    // Segundo pedido: el bono único choca con su clave y no se suma
    mockPrisma.pointMovement.findMany.mockResolvedValue([]);
    mockPrisma.pointMovement.create.mockResolvedValueOnce({ id: "m" }).mockRejectedValueOnce({ code: "P2002" });
    await loyalty.syncOrderPoints({ ...order, numeroOrden: "ORD-2" });
    expect(mockPrisma.notification.create).toHaveBeenCalledWith({ data: expect.objectContaining({ titulo: "Ganaste 269 Zcoins" }) });
  });

  it("un pedido pendiente o sin cuenta no da puntos", async () => {
    await loyalty.syncOrderPoints({ ...order, status: "PENDIENTE" });
    await loyalty.syncOrderPoints({ ...order, userId: null });
    expect(mockPrisma.pointMovement.create).not.toHaveBeenCalled();
  });

  it("cancelar devuelve los puntos canjeados y quita los ganados, una sola vez", async () => {
    mockPrisma.pointMovement.findMany.mockResolvedValue([{ tipo: "CANJE", puntos: -1000 }, { tipo: "COMPRA", puntos: 240 }]);
    await loyalty.syncOrderPoints({ ...order, status: "CANCELADO" });
    expect(created()).toEqual([
      expect.objectContaining({ tipo: "DEVOLUCION", puntos: 1000, referencia: "ORD-1" }),
      expect.objectContaining({ tipo: "REVERSA", puntos: -240, referencia: "ORD-1" }),
    ]);

    mockPrisma.pointMovement.create.mockClear();
    mockPrisma.pointMovement.findMany.mockResolvedValue([
      { tipo: "CANJE", puntos: -1000 }, { tipo: "COMPRA", puntos: 240 }, { tipo: "DEVOLUCION", puntos: 1000 }, { tipo: "REVERSA", puntos: -240 },
    ]);
    await loyalty.syncOrderPoints({ ...order, status: "CANCELADO" });
    await loyalty.syncOrderPoints({ ...order, status: "PENDIENTE" }, { removed: true });
    expect(mockPrisma.pointMovement.create).not.toHaveBeenCalled();
  });
});

describe("canje al crear el pedido", () => {
  const input = { nombreCliente: "Ana Pérez", email: "ana@gmail.com", telefono: "987654321", userId: USER, items: [{ planId: "test-plan-id", cantidad: 1 }] };

  beforeEach(() => {
    mockPrisma.order.findFirst.mockResolvedValue(null);
    mockPrisma.plan.findUnique.mockResolvedValue({ ...mockPlan, precio: 100, isActivo: true, product: { nombre: "Netflix", disponible: true, stock: null } });
    mockPrisma.order.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ id: "o1", ...data }));
  });

  it("descuenta los puntos del total y registra el canje", async () => {
    saldo(5000);
    mockPrisma.pointMovement.aggregate.mockResolvedValueOnce({ _sum: { puntos: 5000 } }).mockResolvedValue({ _sum: { puntos: 3000 } });

    const order = await orderService.create({ ...input, puntos: 2000 });

    expect(order).toMatchObject({ total: 80, puntosUsados: 2000, descuentoPuntos: 20 });
    expect(created()).toEqual([expect.objectContaining({ userId: USER, tipo: "CANJE", puntos: -2000 })]);
    // El pago se crea por el total ya descontado
    expect(mockPrisma.payment.create).toHaveBeenCalledWith({ data: expect.objectContaining({ monto: 80 }) });
  });

  it("rechaza canjear más del 30 % del pedido o con saldo insuficiente", async () => {
    saldo(10_000);
    await expect(orderService.create({ ...input, puntos: 3001 })).rejects.toThrow(/hasta 3000 Zcoins/);
    saldo(400);
    await expect(orderService.create({ ...input, puntos: 400 })).rejects.toThrow(/al menos 500 Zcoins/);
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
    expect(mockPrisma.pointMovement.create).not.toHaveBeenCalled();
  });

  it("si dos pedidos gastan el mismo saldo a la vez, el segundo se anula", async () => {
    mockPrisma.pointMovement.aggregate.mockResolvedValueOnce({ _sum: { puntos: 1000 } }).mockResolvedValue({ _sum: { puntos: -1000 } });
    await expect(orderService.create({ ...input, puntos: 1000 })).rejects.toThrow(/saldo de puntos cambió/);
    expect(mockPrisma.pointMovement.delete).toHaveBeenCalledWith({ where: { id: "mov-1" } });
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("si la orden no se crea, el canje reservado se libera", async () => {
    saldo(5000);
    mockPrisma.order.create.mockRejectedValue(new Error("db caída"));
    await expect(orderService.create({ ...input, puntos: 1000 })).rejects.toThrow("db caída");
    expect(mockPrisma.pointMovement.deleteMany).toHaveBeenCalledWith({ where: { referencia: expect.stringMatching(/^ORD-/), tipo: "CANJE" } });
  });

  it("sin puntos pedidos no toca el saldo", async () => {
    const order = await orderService.create(input);
    expect(order).toMatchObject({ total: 100, puntosUsados: 0, descuentoPuntos: 0 });
    expect(mockPrisma.pointMovement.create).not.toHaveBeenCalled();
  });
});

describe("vencimiento y ajustes", () => {
  it("vence el saldo de quien lleva más de 6 meses sin comprar", async () => {
    const now = new Date("2026-12-19T00:00:00Z");
    mockPrisma.pointMovement.groupBy
      .mockResolvedValueOnce([
        { userId: "viejo", _sum: { puntos: 700 }, _min: { creadoEn: new Date("2026-01-01") } },
        { userId: "activo", _sum: { puntos: 300 }, _min: { creadoEn: new Date("2026-01-01") } },
        { userId: "sin-compras", _sum: { puntos: 100 }, _min: { creadoEn: new Date("2026-02-01") } },
      ])
      .mockResolvedValueOnce([
        { userId: "viejo", _max: { creadoEn: new Date("2026-05-01") } },
        { userId: "activo", _max: { creadoEn: new Date("2026-11-01") } },
      ]);

    await expect(loyalty.expirePoints(now)).resolves.toBe(2);
    expect(created()).toEqual([
      expect.objectContaining({ userId: "viejo", tipo: "VENCIMIENTO", puntos: -700 }),
      expect.objectContaining({ userId: "sin-compras", tipo: "VENCIMIENTO", puntos: -100 }),
    ]);
  });

  it("el ajuste del admin exige motivo y no deja el saldo en negativo", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: USER });
    await expect(loyalty.adminAdjust(USER, 100, "")).rejects.toThrow(/motivo/);
    await expect(loyalty.adminAdjust(USER, 1.5, "regalo")).rejects.toThrow(/entero/);
    saldo(50);
    await expect(loyalty.adminAdjust(USER, -100, "corrección")).rejects.toThrow(/no tiene tantos puntos/);
    await loyalty.adminAdjust(USER, 100, "compensación por demora");
    expect(created()).toEqual([expect.objectContaining({ tipo: "AJUSTE", puntos: 100, descripcion: "Ajuste de la tienda: compensación por demora" })]);
  });

  it("el bono de reseña se paga una vez por producto", async () => {
    await loyalty.awardReview(USER, "prod-1", "Netflix");
    expect(created()).toEqual([expect.objectContaining({ tipo: "BONO", puntos: 100, clave: `resena:${USER}:prod-1` })]);
    mockPrisma.pointMovement.create.mockRejectedValueOnce({ code: "P2002" });
    await expect(loyalty.awardReview(USER, "prod-1", "Netflix")).resolves.toBeUndefined();
  });
});

describe("referidos", () => {
  const order = { numeroOrden: "ORD-9", userId: USER, status: "ENVIADO", total: 100, telefono: "987654321" };
  const users = (invitee: Record<string, unknown> | null, referrer: Record<string, unknown> | null) =>
    mockPrisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string } }) => (where.id === USER ? invitee : where.id === "amigo" ? referrer : null));

  beforeEach(() => {
    mockPrisma.pointMovement.findFirst.mockResolvedValue(null);
    mockPrisma.pointMovement.count.mockResolvedValue(0);
    mockPrisma.order.findMany.mockResolvedValue([]);
  });

  it("al recibir su primera compra premia al invitado y a quien lo invitó", async () => {
    users({ nombre: "Carla Ríos", referidoPorId: "amigo", telefonoVerificado: null }, { isActive: true, telefonoVerificado: "51911222333" });

    await loyalty.syncOrderPoints(order);

    expect(created()).toEqual([
      expect.objectContaining({ userId: USER, tipo: "COMPRA", puntos: 300 }),
      expect.objectContaining({ userId: USER, clave: `primera-compra:${USER}`, puntos: 200 }),
      expect.objectContaining({ userId: USER, clave: `referido:${USER}`, puntos: 300 }),
      expect.objectContaining({ userId: "amigo", clave: `referidor:${USER}`, puntos: 500, descripcion: "Invitaste a Carla" }),
    ]);
    const titles = mockPrisma.notification.create.mock.calls.map((c) => (c[0] as { data: { userId: string; titulo: string } }).data);
    expect(titles).toEqual([
      expect.objectContaining({ userId: "amigo", titulo: "Ganaste 500 Zcoins" }),
      expect.objectContaining({ userId: USER, titulo: "Ganaste 800 Zcoins" }),
    ]);
  });

  it("al tercer amigo del mes paga la meta de 3, una sola vez", async () => {
    users({ nombre: "Carla Ríos", referidoPorId: "amigo", telefonoVerificado: null }, { isActive: true, telefonoVerificado: null });
    // Ya tenía 2 invitados premiados esta temporada
    mockPrisma.pointMovement.count.mockResolvedValue(2);
    await loyalty.syncOrderPoints(order);
    const goals = created().filter((m) => String(m.clave).startsWith("refmeta:"));
    expect(goals).toEqual([expect.objectContaining({ userId: "amigo", puntos: 300, clave: expect.stringMatching(/^refmeta:amigo:\d{4}-\d{2}:3$/) })]);
  });

  it("no paga si el invitado usa el mismo WhatsApp que quien lo invitó", async () => {
    users({ nombre: "Carla", referidoPorId: "amigo", telefonoVerificado: null }, { isActive: true, telefonoVerificado: "51987654321" });
    await loyalty.syncOrderPoints(order);
    expect(created().map((m) => m.clave ?? m.tipo)).toEqual(["COMPRA", `primera-compra:${USER}`]);

    // Tampoco si coincide con el teléfono de algún pedido de quien invitó
    mockPrisma.pointMovement.create.mockClear();
    users({ nombre: "Carla", referidoPorId: "amigo", telefonoVerificado: null }, { isActive: true, telefonoVerificado: null });
    mockPrisma.order.findMany.mockResolvedValue([{ telefono: "+51 987 654 321" }]);
    await loyalty.syncOrderPoints({ ...order, numeroOrden: "ORD-10" });
    expect(created().some((m) => String(m.clave).startsWith("referid"))).toBe(false);
  });

  it("respeta el tope mensual de quien invita, pero el invitado sí recibe su bono", async () => {
    users({ nombre: "Carla", referidoPorId: "amigo", telefonoVerificado: null }, { isActive: true, telefonoVerificado: null });
    mockPrisma.pointMovement.count.mockResolvedValue(10);
    await loyalty.syncOrderPoints(order);
    const claves = created().map((m) => m.clave);
    expect(claves).toContain(`referido:${USER}`);
    expect(claves).not.toContain(`referidor:${USER}`);
  });

  it("no paga dos veces ni a cuentas sin invitación", async () => {
    users({ nombre: "Carla", referidoPorId: "amigo", telefonoVerificado: null }, { isActive: true, telefonoVerificado: null });
    mockPrisma.pointMovement.findFirst.mockResolvedValue({ id: "ya-pagado" });
    await loyalty.syncOrderPoints(order);
    users({ nombre: "Carla", referidoPorId: null, telefonoVerificado: null }, null);
    mockPrisma.pointMovement.findFirst.mockResolvedValue(null);
    await loyalty.syncOrderPoints({ ...order, numeroOrden: "ORD-11" });
    expect(created().some((m) => String(m.clave).startsWith("referid"))).toBe(false);
  });

  it("el código de invitación se crea una vez y solo vale el de un cliente activo", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ codigoReferido: null });
    mockPrisma.user.update.mockResolvedValue({});
    const code = await loyalty.getReferralCode(USER);
    expect(code).toMatch(/^[A-Z2-9]{8}$/);
    expect(mockPrisma.user.update).toHaveBeenCalledWith({ where: { id: USER }, data: { codigoReferido: code } });

    mockPrisma.user.findUnique.mockResolvedValue({ codigoReferido: "ABCD2345" });
    await expect(loyalty.getReferralCode(USER)).resolves.toBe("ABCD2345");

    mockPrisma.user.findUnique.mockResolvedValue({ id: "amigo", isActive: true, rol: "CLIENTE" });
    await expect(loyalty.resolveReferrer(" abcd-2345 ")).resolves.toBe("amigo");
    expect(mockPrisma.user.findUnique).toHaveBeenLastCalledWith(expect.objectContaining({ where: { codigoReferido: "ABCD2345" } }));
    mockPrisma.user.findUnique.mockResolvedValue({ id: "amigo", isActive: false, rol: "CLIENTE" });
    await expect(loyalty.resolveReferrer("ABCD2345")).resolves.toBeNull();
    await expect(loyalty.resolveReferrer("x")).resolves.toBeNull();
    await expect(loyalty.resolveReferrer({ $ne: "" })).resolves.toBeNull();
  });
});

describe("temporada, check-in y canje por cupones", () => {
  const order = { numeroOrden: "ORD-7", userId: USER, status: "ENVIADO", total: 100 };
  // 15 de enero de 2027, mediodía en Perú
  const NOW = Date.UTC(2027, 0, 15, 17);
  const checkins = (...days: string[]) => mockPrisma.pointMovement.findMany.mockResolvedValue(days.map((d) => ({ clave: `checkin:${USER}:${d}` })));

  it("la temporada es el mes en hora de Perú", () => {
    // 1 de febrero a las 03:00 UTC todavía es 31 de enero en Perú
    const late = Date.UTC(2027, 1, 1, 3);
    expect(limaDate(late)).toBe("2027-01-31");
    expect(season(late)).toMatchObject({ clave: "2027-01", inicio: new Date("2027-01-01T05:00:00.000Z") });
    expect(season(Date.UTC(2027, 1, 1, 6)).clave).toBe("2027-02");
  });

  it("al llegar a Oro paga el bono de cada rango alcanzado, una vez por temporada", async () => {
    gasto(160);
    await loyalty.syncOrderPoints(order);
    const claves = created().filter((m) => String(m.clave).startsWith("rango:")).map((m) => [String(m.clave).split(":").slice(2).join(":"), m.puntos]);
    const mes = season().clave;
    expect(claves).toEqual([[`${mes}:plata`, 300], [`${mes}:oro`, 500]]);
  });

  it("el check-in paga según el día de la racha y no se repite el mismo día", async () => {
    expect([1, 3, 7, 8].map((d) => checkinReward(DEFAULT_RULES, d))).toEqual([5, 15, 50, 5]);
    checkins("2027-01-14", "2027-01-13");
    await expect(loyalty.checkIn(USER, NOW)).resolves.toMatchObject({ puntos: 15, racha: 3, premioRacha: 0 });
    expect(created()[0]).toMatchObject({ tipo: "BONO", puntos: 15, clave: `checkin:${USER}:2027-01-15` });

    checkins("2027-01-15", "2027-01-14");
    await expect(loyalty.checkIn(USER, NOW)).rejects.toThrow("Ya reclamaste");
  });

  it("un día sin check-in reinicia la racha, y el día 7 paga la meta", async () => {
    checkins("2027-01-13", "2027-01-12");
    await expect(loyalty.streak(USER, NOW)).resolves.toMatchObject({ racha: 0, checkInHoy: false });
    await expect(loyalty.checkIn(USER, NOW)).resolves.toMatchObject({ puntos: 5, racha: 1 });

    vi.clearAllMocks();
    checkins("2027-01-14", "2027-01-13", "2027-01-12", "2027-01-11", "2027-01-10", "2027-01-09");
    await expect(loyalty.checkIn(USER, NOW)).resolves.toMatchObject({ puntos: 50, racha: 7, premioRacha: 60 });
    expect(created()[1]).toMatchObject({ puntos: 60, clave: `racha:${USER}:2027-01-09:7` });
  });

  it("canjea puntos por un cupón personal de un solo uso", async () => {
    saldo(600);
    mockPrisma.coupon.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => data);
    const result = await loyalty.redeemCoupon(USER, "cupon-5");
    expect(created()[0]).toMatchObject({ tipo: "CANJE", puntos: -500 });
    expect(mockPrisma.coupon.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tipo: "MONTO", valor: 5, minimo: 20, maxUsos: 1, userId: USER }) });
    expect(result).toMatchObject({ valor: 5, saldo: 100 });
    expect(result.codigo).toMatch(/^ZC-[0-9A-F]{8}$/);
  });

  it("sin saldo suficiente no hay canje, y un canje desconocido se rechaza", async () => {
    saldo(499);
    await expect(loyalty.redeemCoupon(USER, "cupon-5")).rejects.toThrow("Te faltan 1 Zcoins");
    await expect(loyalty.redeemCoupon(USER, { $ne: "" })).rejects.toThrow("ya no está disponible");
    expect(mockPrisma.pointMovement.create).not.toHaveBeenCalled();
    expect(mockPrisma.coupon.create).not.toHaveBeenCalled();
  });
});
