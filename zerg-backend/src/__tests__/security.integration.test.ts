import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import { mockPrisma } from "../test/mocks/prisma.mock.js";
import { mockUser } from "../test/fixtures/index.js";
import { generateToken } from "../utils/token.js";

process.env.JWT_SECRET = "test-secret";
process.env.TRUST_PROXY = "1";
const { default: app } = await import("../app.js");

// Cada prueba usa una IP distinta (X-Forwarded-For, con trust proxy) para no compartir límites
let ipCounter = 0;
const nextIp = () => `10.0.${Math.floor(++ipCounter / 250)}.${(ipCounter % 250) + 1}`;
const clienteToken = () => generateToken({ userId: "test-user-id", email: "ana@gmail.com", rol: "CLIENTE" });

const ENV = ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "RESEND_API_KEY", "EMAIL_FROM"];

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.user.findUnique.mockResolvedValue(null);
  mockPrisma.user.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ ...mockUser, ...data }));
});

afterEach(() => {
  for (const key of ENV) delete process.env[key];
  vi.unstubAllGlobals();
});

describe("registro", () => {
  it("rechaza correos temporales sin crear la cuenta", async () => {
    const res = await request(app).post("/api/auth/register").set("X-Forwarded-For", nextIp()).send({ nombre: "Bot", email: "bot@yopmail.com", password: "secreto1" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/correos temporales/);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("con captcha activo exige un token válido", async () => {
    process.env.TURNSTILE_SITE_KEY = "site";
    process.env.TURNSTILE_SECRET_KEY = "secret";
    const ok = vi.fn(async (_url: string, init: { body: URLSearchParams }) =>
      new Response(JSON.stringify({ success: init.body.get("response") === "token-bueno" }))
    );
    vi.stubGlobal("fetch", ok);
    const body = { nombre: "Ana", email: "ana@gmail.com", password: "secreto1" };

    const sinToken = await request(app).post("/api/auth/register").set("X-Forwarded-For", nextIp()).send(body);
    expect(sinToken.status).toBe(400);
    expect(sinToken.body.data).toEqual({ code: "CAPTCHA_FAILED" });

    const malo = await request(app).post("/api/auth/register").set("X-Forwarded-For", nextIp()).send({ ...body, captchaToken: "falso" });
    expect(malo.status).toBe(400);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();

    const bueno = await request(app).post("/api/auth/register").set("X-Forwarded-For", nextIp()).send({ ...body, captchaToken: "token-bueno" });
    expect(bueno.status).toBe(201);
    expect(bueno.body.data.user).toMatchObject({ email: "ana@gmail.com", emailVerificado: false });
  });

  it("limita las cuentas nuevas por IP (3 por hora) sin afectar a otras IP", async () => {
    const ip = nextIp();
    const send = (from: string, n: number) =>
      request(app).post("/api/auth/register").set("X-Forwarded-For", from).send({ nombre: "Ana", email: `ana${n}@gmail.com`, password: "secreto1" });

    for (let i = 0; i < 3; i++) expect((await send(ip, i)).status).toBe(201);
    const blocked = await send(ip, 4);
    expect(blocked.status).toBe(429);
    expect((await send(nextIp(), 5)).status).toBe(201);
  });

  it("envía el código de verificación al registrarse cuando hay correo configurado", async () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.EMAIL_FROM = "ZERG <no-reply@test.com>";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: "email-1" })));
    vi.stubGlobal("fetch", fetchMock);
    mockPrisma.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ nombre: "Ana", email: "ana@gmail.com", emailVerificado: false });
    mockPrisma.verificationCode.findUnique.mockResolvedValue(null);

    const res = await request(app).post("/api/auth/register").set("X-Forwarded-For", nextIp()).send({ nombre: "Ana", email: "ana@gmail.com", password: "secreto1" });

    expect(res.status).toBe(201);
    expect(mockPrisma.verificationCode.upsert).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("login", () => {
  it("bloquea la fuerza bruta contra un correo aunque cambie de IP", async () => {
    const attempt = () => request(app).post("/api/auth/login").set("X-Forwarded-For", nextIp()).send({ email: "victima@gmail.com", password: "incorrecta" });
    for (let i = 0; i < 10; i++) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
  });
});

describe("pedidos y reseñas", () => {
  const order = { nombreCliente: "Ana Pérez", telefono: "987654321", items: [{ planId: "test-plan-id", cantidad: 1 }] };

  it("una cuenta sin correo confirmado no puede comprar ni reseñar", async () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.EMAIL_FROM = "ZERG <no-reply@test.com>";
    mockPrisma.user.findUnique.mockResolvedValue({ emailVerificado: false, telefonoVerificado: null });
    const auth = { Authorization: `Bearer ${clienteToken()}` };

    const compra = await request(app).post("/api/orders").set(auth).send(order);
    expect(compra.status).toBe(403);
    expect(compra.body.data).toEqual({ code: "EMAIL_NOT_VERIFIED" });

    const resena = await request(app).post("/api/reviews").set(auth).send({ productId: "test-product-id", puntuacion: 5 });
    expect(resena.status).toBe(403);
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
    expect(mockPrisma.review.create).not.toHaveBeenCalled();
  });

  it("una cuenta con correo temporal no puede comprar", async () => {
    const token = generateToken({ userId: "bot", email: "bot@mailinator.com", rol: "CLIENTE" });
    const res = await request(app).post("/api/orders").set("Authorization", `Bearer ${token}`).send(order);
    expect(res.status).toBe(403);
    expect(res.body.data).toEqual({ code: "DISPOSABLE_EMAIL" });
  });

  it("la tienda puede consultar qué protecciones están activas", async () => {
    const res = await request(app).get("/api/auth/security-config");
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ captchaSiteKey: "", emailVerification: false, phoneVerification: false });
  });
});
