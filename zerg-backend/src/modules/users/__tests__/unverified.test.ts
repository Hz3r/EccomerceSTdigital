import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import { generateToken } from "../../../utils/token.js";

process.env.JWT_SECRET = "test-secret";
const { default: app } = await import("../../../app.js");

const admin = () => generateToken({ userId: "admin-id", email: "admin@zerg.pe", rol: "ADMIN" });
const cliente = () => generateToken({ userId: "c-1", email: "ana@gmail.com", rol: "CLIENTE" });
const at = (minute: number) => new Date(Date.UTC(2026, 11, 26, 13, minute));
const row = (id: string, email: string, creadoEn: Date, orders = 0) => ({
  id, nombre: id, email, isActive: true, lastLoginAt: null, creadoEn, _count: { orders, reviews: 0 },
});

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.user.findUnique.mockResolvedValue({ id: "admin-id", rol: "ADMIN", isActive: true });
});

describe("cuentas sin confirmar", () => {
  it("solo el administrador puede verlas y borrarlas", async () => {
    expect((await request(app).get("/api/users/unverified")).status).toBe(401);
    expect((await request(app).get("/api/users/unverified").set("Authorization", `Bearer ${cliente()}`)).status).toBe(403);
    expect((await request(app).post("/api/users/unverified/delete").set("Authorization", `Bearer ${cliente()}`).send({ ids: ["a"] })).status).toBe(403);
    expect(mockPrisma.user.deleteMany).not.toHaveBeenCalled();
  });

  it("lista solo clientes sin confirmar ni compras y marca ráfagas y correos temporales", async () => {
    mockPrisma.user.findMany.mockResolvedValue([
      ...[0, 1, 2, 3, 4].map((i) => row(`bot${i}`, `bot${i}@gmail.com`, at(i), i === 0 ? 2 : 0)),
      row("temp", "x@yopmail.com", at(300)),
      row("real", "luis@gmail.com", new Date(Date.UTC(2026, 5, 1))),
    ]);

    const res = await request(app).get("/api/users/unverified").set("Authorization", `Bearer ${admin()}`);

    expect(res.status).toBe(200);
    expect(mockPrisma.user.findMany.mock.calls[0]![0].where).toMatchObject({
      rol: "CLIENTE", googleId: null, emailVerificado: false, telefonoVerificado: null,
      orders: { none: { status: { in: ["ENVIADO", "COMPLETADO"] } } },
    });
    const byId = Object.fromEntries(res.body.data.map((u: { id: string }) => [u.id, u]));
    expect(byId.bot0).toMatchObject({ rafaga: true, correoTemporal: false, pedidos: 2 });
    expect(byId.bot4.rafaga).toBe(true);
    expect(byId.temp).toMatchObject({ rafaga: false, correoTemporal: true });
    expect(byId.real).toMatchObject({ rafaga: false, correoTemporal: false });
  });

  it("al borrar vuelve a filtrar en el servidor: una cuenta verificada o con compras no se toca", async () => {
    // De las tres pedidas, solo dos siguen cumpliendo el filtro
    mockPrisma.user.findMany.mockResolvedValue([{ id: "bot0" }, { id: "bot1" }]);

    const res = await request(app).post("/api/users/unverified/delete").set("Authorization", `Bearer ${admin()}`).send({ ids: ["bot0", "bot1", "cliente-real"] });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ deleted: 2, skipped: 1 });
    expect(mockPrisma.user.findMany.mock.calls[0]![0].where).toMatchObject({ emailVerificado: false, rol: "CLIENTE", id: { in: ["bot0", "bot1", "cliente-real"] } });
    expect(mockPrisma.review.deleteMany).toHaveBeenCalledWith({ where: { userId: { in: ["bot0", "bot1"] } } });
    expect(mockPrisma.user.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["bot0", "bot1"] } } });
  });

  it("rechaza peticiones sin lista o con demasiadas cuentas", async () => {
    const send = (body: unknown) => request(app).post("/api/users/unverified/delete").set("Authorization", `Bearer ${admin()}`).send(body as object);
    expect((await send({})).status).toBe(400);
    expect((await send({ ids: [] })).status).toBe(400);
    expect((await send({ ids: [1, 2] })).status).toBe(400);
    expect((await send({ ids: Array.from({ length: 501 }, (_, i) => `u${i}`) })).status).toBe(400);
    expect(mockPrisma.user.deleteMany).not.toHaveBeenCalled();
  });
});
