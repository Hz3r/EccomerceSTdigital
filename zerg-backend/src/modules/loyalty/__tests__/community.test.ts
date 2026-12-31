import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import * as community from "../community.service.js";

const NOW = new Date("2027-02-10T15:00:00.000Z").getTime();
const created = () => mockPrisma.pointMovement.create.mock.calls.map((c) => (c[0] as { data: Record<string, unknown> }).data);

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.siteSetting.findUnique.mockResolvedValue(null);
  mockPrisma.pointMovement.groupBy.mockResolvedValue([]);
  mockPrisma.pointMovement.findMany.mockResolvedValue([]);
  mockPrisma.pointMovement.count.mockResolvedValue(0);
  mockPrisma.pointMovement.create.mockResolvedValue({ id: "m" });
  mockPrisma.credential.findMany.mockResolvedValue([]);
  mockPrisma.review.count.mockResolvedValue(0);
  mockPrisma.order.findFirst.mockResolvedValue(null);
  mockPrisma.user.findMany.mockResolvedValue([]);
});

describe("ranking de la temporada", () => {
  const rows = [
    { userId: "b", _sum: { puntos: 900 } },
    { userId: "a", _sum: { puntos: 1500 } },
    { userId: "c", _sum: { puntos: 0 } },
    { userId: "d", _sum: { puntos: 900 } },
  ];

  it("ordena por Zcoins de compras, sin los que no suman, y solo enseña nombre e inicial", async () => {
    mockPrisma.pointMovement.groupBy.mockResolvedValue(rows);
    mockPrisma.user.findMany.mockResolvedValue([{ id: "a", nombre: "Carla Vargas Ríos" }, { id: "b", nombre: "jorge" }, { id: "d", nombre: "Dana Paz" }]);
    const r = await community.ranking("d", NOW);
    expect(r.top.map((t) => [t.posicion, t.nombre, t.puntos, t.yo])).toEqual([[1, "Carla V.", 1500, false], [2, "jorge", 900, false], [3, "Dana P.", 900, true]]);
    expect(r.mio).toEqual({ posicion: 3, puntos: 900 });
    expect(r.premios).toEqual([2000, 1000, 500]);
    const where = mockPrisma.pointMovement.groupBy.mock.calls[0][0].where;
    expect(where.tipo).toEqual({ in: ["COMPRA", "REVERSA"] });
    // Febrero en hora de Perú empieza a las 05:00 UTC del día 1
    expect(where.creadoEn.gte).toEqual(new Date("2027-02-01T05:00:00.000Z"));
  });

  it("al cerrar el mes paga a los tres primeros del mes anterior, una sola vez", async () => {
    mockPrisma.pointMovement.groupBy.mockResolvedValue(rows);
    expect(await community.closeRanking(NOW)).toBe(3);
    expect(created()).toEqual([
      expect.objectContaining({ userId: "a", puntos: 2000, clave: "ranking:2027-01:1" }),
      expect.objectContaining({ userId: "b", puntos: 1000, clave: "ranking:2027-01:2" }),
      expect.objectContaining({ userId: "d", puntos: 500, clave: "ranking:2027-01:3" }),
    ]);
    expect(mockPrisma.pointMovement.groupBy.mock.calls[0][0].where.creadoEn).toEqual({ gte: new Date("2027-01-01T05:00:00.000Z"), lte: new Date("2027-02-01T04:59:59.999Z") });
    mockPrisma.pointMovement.create.mockClear();
    expect(await community.closeRanking(NOW)).toBe(0);
    expect(created()).toEqual([]);
  });
});

describe("insignias y antigüedad", () => {
  it("sin compras no hay insignias ni regalos", async () => {
    const p = await community.progress("u1", NOW);
    expect(p).toMatchObject({ insignias: [], meses: 0, ganado: 0 });
    expect(created()).toEqual([]);
  });

  it("paga lo conseguido: primera compra, crítico, fiel y los hitos de 1 a 12 meses", async () => {
    mockPrisma.order.findFirst.mockResolvedValue({ creadoEn: new Date(NOW - 400 * 86_400_000) });
    mockPrisma.review.count.mockResolvedValue(3);
    const p = await community.progress("u1", NOW);
    expect(p.insignias).toEqual(["primera", "critico", "fiel"]);
    expect(p.meses).toBe(13);
    expect(created().map((m) => [m.clave, m.puntos])).toEqual([
      ["insignia:u1:primera", 50],
      ["insignia:u1:critico", 100],
      ["insignia:u1:fiel", 500],
      ["antiguedad:u1:1", 100],
      ["antiguedad:u1:3", 150],
      ["antiguedad:u1:6", 300],
      ["antiguedad:u1:12", 600],
    ]);
    expect(p.ganado).toBe(1800);
  });

  it("lo ya pagado no se vuelve a pagar", async () => {
    mockPrisma.order.findFirst.mockResolvedValue({ creadoEn: new Date(NOW - 40 * 86_400_000) });
    mockPrisma.pointMovement.create.mockRejectedValue(Object.assign(new Error("dup"), { code: "P2002" }));
    const p = await community.progress("u1", NOW);
    expect(p.insignias).toEqual(["primera"]);
    expect(p.ganado).toBe(0);
  });
});

describe("misiones de la semana", () => {
  // Miércoles 10 de febrero de 2027: la semana empezó el lunes 8 a las 00:00 de Perú
  it("la semana va de lunes a domingo en hora de Perú", async () => {
    const { week } = await import("../loyalty.rules.js");
    expect(week(NOW)).toMatchObject({ clave: "2027-02-08", inicio: new Date("2027-02-08T05:00:00.000Z") });
    // Domingo 23:30 de Perú sigue siendo la misma semana; lunes 00:10 ya es la siguiente
    expect(week(new Date("2027-02-15T04:30:00.000Z")).clave).toBe("2027-02-08");
    expect(week(new Date("2027-02-15T05:10:00.000Z")).clave).toBe("2027-02-15");
  });

  it("paga las cumplidas con la clave de la semana y deja el resto con su avance", async () => {
    mockPrisma.pointMovement.count.mockImplementation(async ({ where }: { where: { clave: { startsWith: string } } }) => (where.clave.startsWith.startsWith("checkin:") ? 5 : 0));
    mockPrisma.order.findMany.mockResolvedValue([{ items: [{ plan: { product: { categoryId: "streaming" } } }] }]);
    const r = await community.missions("u1", NOW);
    expect(r.misiones.map((m) => [m.id, m.progreso, m.meta, m.cobrada])).toEqual([["checkin", 5, 5, true], ["compra", 1, 1, true], ["categorias", 1, 2, false], ["resena", 0, 1, false], ["invita", 0, 1, false]]);
    expect(created().map((m) => [m.clave, m.puntos])).toEqual([["mision:u1:2027-02-08:checkin", 40], ["mision:u1:2027-02-08:compra", 100]]);
    expect(r.ganado).toBe(140);
  });
});

