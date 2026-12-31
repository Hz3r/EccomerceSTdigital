import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import { DEFAULT_RULES, expectedPrize, normalizeRules, resetRulesCache } from "../loyalty.rules.js";
import * as games from "../games.service.js";

const USER = "cliente-1";
const saldo = (puntos: number) => mockPrisma.pointMovement.aggregate.mockResolvedValue({ _sum: { puntos } });
const gasto = (total: number) => mockPrisma.order.aggregate.mockResolvedValue({ _sum: { total } });
const created = () => mockPrisma.pointMovement.create.mock.calls.map((c) => (c[0] as { data: Record<string, unknown> }).data);
const game = (clave: string) => DEFAULT_RULES.juegos.find((g) => g.clave === clave)!;

beforeEach(() => {
  vi.clearAllMocks();
  resetRulesCache(DEFAULT_RULES);
  saldo(5000);
  gasto(100);
  mockPrisma.pointMovement.create.mockResolvedValue({ id: "mov-1" });
  mockPrisma.coupon.create.mockResolvedValue({ codigo: "ZG-TEST" });
  mockPrisma.raffleTicket.count.mockResolvedValue(0);
  mockPrisma.raffleTicket.create.mockResolvedValue({});
  mockPrisma.raffleDraw.findUnique.mockResolvedValue(null);
});

describe("juegos", () => {
  it("ningún juego da de premio, en promedio, más de lo que cuesta", () => {
    for (const g of DEFAULT_RULES.juegos) expect(expectedPrize(DEFAULT_RULES, g), g.clave).toBeLessThan(g.costo * 0.9);
  });

  it("el premio sale según su peso", () => {
    const premios = game("caja-magica").premios;
    expect(games.pickPrize(premios, 0).id).toBe("z100");
    expect(games.pickPrize(premios, 0.359).id).toBe("z100");
    expect(games.pickPrize(premios, 0.361).id).toBe("z250");
    expect(games.pickPrize(premios, 0.999).id).toBe("z1500");
  });

  it("cobra la partida y suma los Zcoins del premio", async () => {
    const result = await games.play(USER, "caja-magica", 0.5);
    expect(created()).toEqual([
      expect.objectContaining({ tipo: "CANJE", puntos: -420, descripcion: "Juego · Caja mágica" }),
      expect.objectContaining({ tipo: "BONO", puntos: 250 }),
    ]);
    expect(result.premio).toMatchObject({ id: "z250", zcoins: 250 });
    expect(mockPrisma.coupon.create).not.toHaveBeenCalled();
  });

  it("un premio de cupón crea un cupón personal de un solo uso", async () => {
    const result = await games.play(USER, "caja-cupones", 0);
    expect(mockPrisma.coupon.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ valor: 2, minimo: 15, maxUsos: 1, userId: USER }) }));
    expect(result).toMatchObject({ codigoCupon: "ZG-TEST", premio: { cupon: 2 } });
    expect(created()).toHaveLength(1);
  });

  it("raspa y gana: sin coincidencia da el consuelo y dos casillas iguales", async () => {
    const lost = await games.play(USER, "raspa", 0, 0.99);
    expect(lost).toMatchObject({ premio: null, consuelo: 150 });
    expect(new Set(lost.casillas).size).toBe(2);
    expect(created()[1]).toMatchObject({ tipo: "BONO", puntos: 150 });

    vi.clearAllMocks();
    mockPrisma.coupon.create.mockResolvedValue({ codigo: "ZG-TEST" });
    const won = await games.play(USER, "raspa", 0, 0.1);
    expect(won).toMatchObject({ premio: { id: "c5" }, casillas: ["c5", "c5", "c5"], consuelo: 0 });
  });

  it("sin saldo, sin rango o con un juego inventado no se juega ni se cobra", async () => {
    saldo(100);
    await expect(games.play(USER, "caja-magica")).rejects.toThrow("Te faltan 320 Zcoins");
    saldo(5000);
    gasto(10);
    await expect(games.play(USER, "ruleta")).rejects.toThrow("desde el rango Plata");
    await expect(games.play(USER, { $ne: "" })).rejects.toThrow("ya no está disponible");
    expect(mockPrisma.pointMovement.create).not.toHaveBeenCalled();
  });

  it("si el premio no se puede entregar, se devuelve lo cobrado", async () => {
    mockPrisma.coupon.create.mockRejectedValue(new Error("db"));
    await expect(games.play(USER, "caja-cupones", 0)).rejects.toThrow("db");
    expect(mockPrisma.pointMovement.delete).toHaveBeenCalledWith({ where: { id: "mov-1" } });
  });

  it("descarta juegos guardados con premios inválidos", () => {
    const rules = normalizeRules({ juegos: [{ clave: "x", tipo: "caja", costo: 10, premios: [{ peso: 1, zcoins: 5 }, { peso: -1, zcoins: 5 }, { peso: 1, zcoins: 5, cupon: 5 }] }] });
    // Queda un solo premio válido: el juego no sirve y se usan los de por defecto
    expect(rules.juegos).toEqual(DEFAULT_RULES.juegos);
  });
});

describe("sorteos", () => {
  const diario = DEFAULT_RULES.sorteos[0]!;
  const semanal = DEFAULT_RULES.sorteos[1]!;
  // Viernes 15 de enero de 2027, mediodía en Perú
  const NOW = Date.UTC(2027, 0, 15, 17);

  it("el diario cierra a las 9 p. m. de Perú y el semanal el domingo a las 8 p. m.", () => {
    expect(games.rafflePeriod(diario, NOW)).toEqual({ periodo: "2027-01-15", cierra: new Date("2027-01-16T02:00:00.000Z") });
    // A las 9:30 p. m. ya corre el del día siguiente
    expect(games.rafflePeriod(diario, Date.UTC(2027, 0, 16, 2, 30)).periodo).toBe("2027-01-16");
    expect(games.rafflePeriod(semanal, NOW)).toEqual({ periodo: "2027-01-17", cierra: new Date("2027-01-18T01:00:00.000Z") });
    expect(games.rafflePeriod(semanal, Date.UTC(2027, 0, 18, 1, 30)).periodo).toBe("2027-01-24");
  });

  it("comprar tickets cobra y devuelve los números", async () => {
    const result = await games.buyTickets(USER, "sorteo-diario", 3, NOW);
    expect(created()[0]).toMatchObject({ tipo: "CANJE", puntos: -180 });
    expect(result.numeros).toHaveLength(3);
    expect(mockPrisma.raffleTicket.create).toHaveBeenCalledWith({ data: expect.objectContaining({ sorteo: "sorteo-diario", periodo: "2027-01-15", costo: 60 }) });
  });

  it("rechaza cantidades raras y pasar de 100 tickets", async () => {
    for (const bad of [0, 11, 1.5, "3", null]) await expect(games.buyTickets(USER, "sorteo-diario", bad, NOW)).rejects.toThrow("de 1 a 10");
    mockPrisma.raffleTicket.count.mockResolvedValue(95);
    await expect(games.buyTickets(USER, "sorteo-diario", 10, NOW)).rejects.toThrow("100 tickets");
    expect(mockPrisma.pointMovement.create).not.toHaveBeenCalled();
  });

  it("sortea un periodo cerrado: guarda el resultado y paga el pozo una sola vez", async () => {
    mockPrisma.raffleTicket.groupBy.mockImplementation(async ({ where }: { where: { sorteo: string } }) =>
      where.sorteo === "sorteo-diario" ? [{ periodo: "2027-01-14", _sum: { costo: 600 }, _count: 10 }] : []
    );
    mockPrisma.raffleTicket.findMany.mockResolvedValue([{ numero: 12345, userId: USER, user: { nombre: "lucía mendoza" } }]);
    await expect(games.drawRaffles(NOW)).resolves.toBe(1);
    // Pozo: 300 de base + 80 % de 600
    expect(mockPrisma.raffleDraw.create).toHaveBeenCalledWith({ data: expect.objectContaining({ periodo: "2027-01-14", ganadorId: USER, ganadorNombre: "lucía M.", numero: 12345, pozo: 780 }) });
    expect(created()[0]).toMatchObject({ tipo: "BONO", puntos: 780, clave: "sorteo:sorteo-diario:2027-01-14" });

    vi.clearAllMocks();
    mockPrisma.raffleDraw.findUnique.mockResolvedValue({ id: "ya" });
    await expect(games.drawRaffles(NOW)).resolves.toBe(0);
    expect(mockPrisma.pointMovement.create).not.toHaveBeenCalled();
  });
});

describe("reglas de juegos", () => {
  it("no deja guardar un juego que devuelve más de lo que cuesta", async () => {
    const { updateRules } = await import("../loyalty.rules.js");
    mockPrisma.siteSetting.upsert.mockResolvedValue({});
    const barato = DEFAULT_RULES.juegos.map((g) => (g.clave === "caja-magica" ? { ...g, costo: 200 } : g));
    await expect(updateRules({ juegos: barato })).rejects.toThrow("Caja mágica devolvería en promedio");
    expect(mockPrisma.siteSetting.upsert).not.toHaveBeenCalled();
    await expect(updateRules({ juegos: DEFAULT_RULES.juegos })).resolves.toMatchObject({ rankingPremios: [2000, 1000, 500] });
  });
});
