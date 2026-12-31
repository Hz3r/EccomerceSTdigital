import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import * as offers from "../offer.service.js";

const NOW = new Date("2027-01-15T12:00:00.000Z");
const plan = (id: string, precio: number, productId = `prod-${id}`) => ({ id, nombre: id, slug: id, duracion: "1 mes", perfiles: null, precio, precioOriginal: null, productId, isActivo: true, product: { id: productId, nombre: id } });
const offer = (id: string, planId: string, precio: number, extra: Record<string, unknown> = {}) => ({ id, planId, precio, unidades: 10, destacada: false, titulo: null, motivo: null, terminaEn: new Date("2027-01-16T00:00:00.000Z"), plan: plan(planId, 30), ...extra });

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.offer.findMany.mockResolvedValue([]);
  mockPrisma.orderItem.groupBy.mockResolvedValue([]);
});

describe("ofertas", () => {
  it("por plan gana la más barata, y una agotada no cuenta", async () => {
    mockPrisma.offer.findMany.mockResolvedValue([offer("a", "netflix", 25), offer("b", "netflix", 20), offer("c", "spotify", 9)]);
    mockPrisma.orderItem.groupBy.mockResolvedValue([{ offerId: "b", _sum: { cantidad: 10 } }, { offerId: "c", _sum: { cantidad: 3 } }]);
    const byPlan = await offers.offersByPlan(["netflix", "spotify", "otro"], NOW);
    expect(byPlan.get("netflix")).toMatchObject({ id: "a", precio: 25 });
    expect(byPlan.get("spotify")).toMatchObject({ id: "c", vendidas: 3 });
    expect(byPlan.has("otro")).toBe(false);
  });

  it("una oferta que no baja el precio se ignora", async () => {
    mockPrisma.offer.findMany.mockResolvedValue([offer("a", "netflix", 30), offer("b", "netflix", 45)]);
    expect((await offers.offersByPlan(["netflix"], NOW)).size).toBe(0);
  });

  it("al crear exige un precio menor que el normal, fechas en orden y unidades", async () => {
    mockPrisma.plan.findUnique.mockResolvedValue({ precio: 30, nombre: "Netflix" });
    const base = { planId: "netflix", precio: 20, terminaEn: "2030-01-01T00:00:00.000Z", unidades: 5 };
    await expect(offers.adminCreateOffer({ ...base, precio: 30 })).rejects.toThrow("menor que el normal");
    await expect(offers.adminCreateOffer({ ...base, iniciaEn: "2031-01-01T00:00:00.000Z" })).rejects.toThrow("después de empezar");
    await expect(offers.adminCreateOffer({ ...base, unidades: 0 })).rejects.toThrow("unidades");
    await expect(offers.adminCreateOffer({ ...base, precio: "20" })).rejects.toThrow("no es válido");
    expect(mockPrisma.offer.create).not.toHaveBeenCalled();
    await offers.adminCreateOffer(base);
    expect(mockPrisma.offer.create).toHaveBeenCalledWith({ data: expect.objectContaining({ planId: "netflix", precio: 20, unidades: 5, destacada: false }) });
  });
});

describe("packs", () => {
  const maraton = { id: "p1", nombre: "Pack Maratón", precio: 49.9, planIds: ["netflix", "disney", "max"] };
  const duo = { id: "p2", nombre: "Pack Dúo", precio: 30, planIds: ["netflix", "spotify"] };
  const line = (planId: string, precioUnitario: number, cantidad = 1) => ({ planId, cantidad, precioUnitario });

  it("con todos los planes del pack, el grupo cuesta el precio del pack", () => {
    const result = offers.packSavings([line("netflix", 24.9), line("disney", 17.9), line("max", 17.9), line("canva", 12)], [maraton]);
    expect(result).toEqual({ descuento: 10.8, packs: [{ id: "p1", nombre: "Pack Maratón", veces: 1, ahorro: 10.8 }] });
  });

  it("si falta un plan no hay descuento", () => {
    expect(offers.packSavings([line("netflix", 24.9), line("disney", 17.9)], [maraton]).descuento).toBe(0);
  });

  it("dos packs completos cuentan dos veces", () => {
    expect(offers.packSavings([line("netflix", 24.9, 2), line("disney", 17.9, 2), line("max", 17.9, 3)], [maraton])).toMatchObject({ descuento: 21.6, packs: [{ veces: 2 }] });
  });

  it("un producto no cuenta para dos packs: gana el que más ahorra", () => {
    const result = offers.packSavings([line("netflix", 24.9), line("disney", 17.9), line("max", 17.9), line("spotify", 14.9)], [duo, maraton]);
    // Maratón ahorra 10.80; Dúo, 9.80, pero Netflix ya se usó
    expect(result.packs.map((p) => p.id)).toEqual(["p1"]);
  });

  it("si una oferta ya dejó el grupo más barato que el pack, no se cobra de más", () => {
    expect(offers.packSavings([line("netflix", 10), line("disney", 17.9), line("max", 17.9)], [maraton]).descuento).toBe(0);
  });

  it("un pack no puede costar más que sus planes ni repetir producto", async () => {
    mockPrisma.plan.findMany.mockResolvedValue([{ id: "a", precio: 20, productId: "x" }, { id: "b", precio: 15, productId: "y" }]);
    await expect(offers.adminCreatePack({ nombre: "Pack", precio: 35, planIds: ["a", "b"] })).rejects.toThrow("menos que sus planes");
    await expect(offers.adminCreatePack({ nombre: "Pack", precio: 30, planIds: ["a"] })).rejects.toThrow("al menos 2");
    mockPrisma.plan.findMany.mockResolvedValue([{ id: "a", precio: 20, productId: "x" }, { id: "b", precio: 15, productId: "x" }]);
    await expect(offers.adminCreatePack({ nombre: "Pack", precio: 30, planIds: ["a", "b"] })).rejects.toThrow("un solo plan de cada producto");
    expect(mockPrisma.pack.create).not.toHaveBeenCalled();
  });
});
