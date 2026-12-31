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
  mockPrisma.user.findFirst.mockResolvedValue(null);
  mockPrisma.pendingRegistration.findUnique.mockResolvedValue(null);
  mockPrisma.pendingRegistration.count.mockResolvedValue(0);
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

  it("rechaza un alias del correo de una cuenta que ya existe", async () => {
    mockPrisma.user.findFirst.mockResolvedValue(mockUser);
    const res = await request(app).post("/api/auth/register").set("X-Forwarded-For", nextIp()).send({ nombre: "Ana", email: "a.n.a+2@gmail.com", password: "secreto1" });
    expect(res.status).toBe(409);
    expect(mockPrisma.user.findFirst.mock.calls[0]![0].where.OR).toContainEqual({ emailCanonico: "ana@gmail.com" });
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });
});

describe("registro en dos pasos (con correo configurado)", () => {
  const sent: { to: string[]; subject: string }[] = [];
  const body = { nombre: "Ana Pérez", email: "ana@gmail.com", password: "secreto1" };
  const pendingRow = () => {
    const call = mockPrisma.pendingRegistration.upsert.mock.calls.at(-1)![0] as { create: Record<string, unknown> };
    return { id: "pend-1", ...call.create } as Record<string, any>;
  };
  const lastCode = () => /^(\d{6}) /.exec(sent.at(-1)!.subject)![1]!;

  beforeEach(() => {
    sent.length = 0;
    process.env.RESEND_API_KEY = "re_test";
    process.env.EMAIL_FROM = "ZERG <no-reply@test.com>";
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: "email-1" }));
    }));
  });

  const start = (extra: Record<string, unknown> = {}) =>
    request(app).post("/api/auth/register").set("X-Forwarded-For", nextIp()).send({ ...body, ...extra });
  const verify = (payload: Record<string, unknown>) =>
    request(app).post("/api/auth/verify-signup").set("X-Forwarded-For", nextIp()).send(payload);

  it("registrarse envía el código y NO crea la cuenta ni da sesión", async () => {
    const res = await start();

    expect(res.status).toBe(202);
    expect(res.body.data).toEqual({ pending: true, email: "ana@gmail.com", signupToken: expect.any(String) });
    expect(res.body.data.token).toBeUndefined();
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toEqual(["ana@gmail.com"]);
    // Ni el código ni el token se guardan en claro
    const row = pendingRow();
    expect(row.codeHash).not.toContain(lastCode());
    expect(row.tokenHash).not.toBe(res.body.data.signupToken);
  });

  it("con el código correcto crea la cuenta ya verificada e inicia sesión", async () => {
    const { signupToken } = (await start()).body.data;
    mockPrisma.pendingRegistration.findUnique.mockResolvedValue(pendingRow());

    const res = await verify({ email: "ana@gmail.com", signupToken, code: lastCode() });

    expect(res.status).toBe(201);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({ email: "ana@gmail.com", emailVerificado: true });
    expect(mockPrisma.user.create.mock.calls[0]![0].data).toMatchObject({ email: "ana@gmail.com", emailCanonico: "ana@gmail.com", emailVerificado: true });
    expect(mockPrisma.pendingRegistration.deleteMany).toHaveBeenCalledWith({ where: { id: "pend-1" } });
  });

  it("un código incorrecto no crea la cuenta y cuenta como intento", async () => {
    const { signupToken } = (await start()).body.data;
    mockPrisma.pendingRegistration.findUnique.mockResolvedValue(pendingRow());
    const wrong = lastCode() === "000000" ? "000001" : "000000";

    const res = await verify({ email: "ana@gmail.com", signupToken, code: wrong });

    expect(res.status).toBe(400);
    expect(res.body.data).toEqual({ code: "CODE_INVALID" });
    expect(mockPrisma.pendingRegistration.update).toHaveBeenCalledWith({ where: { id: "pend-1" }, data: { intentos: { increment: 1 } } });
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("tras 5 intentos fallidos ni el código correcto sirve", async () => {
    const { signupToken } = (await start()).body.data;
    mockPrisma.pendingRegistration.findUnique.mockResolvedValue({ ...pendingRow(), intentos: 5 });

    const res = await verify({ email: "ana@gmail.com", signupToken, code: lastCode() });

    expect(res.status).toBe(400);
    expect(res.body.data).toEqual({ code: "CODE_EXPIRED" });
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("el código solo vale en el navegador que empezó el registro", async () => {
    await start();
    mockPrisma.pendingRegistration.findUnique.mockResolvedValue(pendingRow());

    const res = await verify({ email: "ana@gmail.com", signupToken: "token-de-otro-navegador", code: lastCode() });

    expect(res.status).toBe(400);
    expect(res.body.data).toEqual({ code: "SIGNUP_EXPIRED" });
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("un código vencido no crea la cuenta", async () => {
    const { signupToken } = (await start()).body.data;
    mockPrisma.pendingRegistration.findUnique.mockResolvedValue({ ...pendingRow(), expiresAt: new Date(Date.now() - 1000) });

    const res = await verify({ email: "ana@gmail.com", signupToken, code: lastCode() });

    expect(res.status).toBe(400);
    expect(res.body.data).toEqual({ code: "CODE_EXPIRED" });
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("no reenvía otro código al mismo correo antes de un minuto", async () => {
    await start();
    mockPrisma.pendingRegistration.findUnique.mockResolvedValue(pendingRow());

    const res = await start();

    expect(res.status).toBe(429);
    expect(res.body.data).toMatchObject({ code: "CODE_COOLDOWN", retryAfter: expect.any(Number) });
    expect(sent).toHaveLength(1);
  });

  it("pausa el registro si hay demasiados sin confirmar en la última hora", async () => {
    mockPrisma.pendingRegistration.count.mockResolvedValue(60);

    const res = await start();

    expect(res.status).toBe(429);
    expect(res.body.data).toEqual({ code: "SIGNUP_BUSY" });
    expect(sent).toHaveLength(0);
    expect(mockPrisma.pendingRegistration.upsert).not.toHaveBeenCalled();
  });

  it("si el correo no se puede enviar no queda ningún registro a medias", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ message: "invalid" }), { status: 422 })));

    const res = await start();

    expect(res.status).toBe(502);
    expect(mockPrisma.pendingRegistration.deleteMany).toHaveBeenCalled();
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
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
