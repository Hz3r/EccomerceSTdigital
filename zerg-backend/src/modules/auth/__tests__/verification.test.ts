import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import { resetWhatsappSettingsCache } from "../../whatsapp/whatsapp.settings.js";
import * as verification from "../verification.service.js";

const USER = "test-user-id";
const cliente = { userId: USER, email: "ana@gmail.com", rol: "CLIENTE" as const };

// Captura el código que "se envía" leyendo el cuerpo de la petición al proveedor
const sent: { url: string; body: any }[] = [];
const fetchMock = vi.fn(async (url: string, init: { body: string }) => {
  sent.push({ url: String(url), body: JSON.parse(init.body) });
  return new Response(JSON.stringify({ id: "email-1", messages: [{ id: "wamid.1" }] }), { status: 200 });
});

const storedCode = (overrides: Record<string, unknown> = {}) => {
  const upsert = mockPrisma.verificationCode.upsert.mock.calls.at(-1)![0] as { create: Record<string, unknown> };
  return { id: "code-1", ...upsert.create, ...overrides };
};

beforeEach(() => {
  vi.clearAllMocks();
  sent.length = 0;
  process.env.JWT_SECRET = "test-secret";
  process.env.RESEND_API_KEY = "re_test";
  process.env.EMAIL_FROM = "ZERG <no-reply@test.com>";
  Object.assign(process.env, { WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "111111", WHATSAPP_VERIFY_TOKEN: "v", WHATSAPP_APP_SECRET: "s", WHATSAPP_TEMPLATE_OTP: "codigo_verificacion" });
  resetWhatsappSettingsCache();
  vi.stubGlobal("fetch", fetchMock);
  mockPrisma.verificationCode.findUnique.mockResolvedValue(null);
});

afterEach(() => {
  for (const key of ["RESEND_API_KEY", "EMAIL_FROM", "EMAIL_VERIFICATION", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_TEMPLATE_OTP"]) {
    delete process.env[key];
  }
  vi.unstubAllGlobals();
});

describe("verificación de correo", () => {
  it("envía un código de 6 dígitos, guarda solo su hash y lo acepta una vez", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ nombre: "Ana Pérez", email: "ana@gmail.com", emailVerificado: false });

    await verification.sendEmailCode(USER);

    const code = /^(\d{6}) /.exec(sent[0]!.body.subject)![1]!;
    const row = storedCode();
    expect(sent[0]!.body.to).toEqual(["ana@gmail.com"]);
    expect(row.codeHash).not.toContain(code);
    expect(row.codeHash).toBe(verification.hashCode(USER, "EMAIL", "ana@gmail.com", code));

    mockPrisma.verificationCode.findUnique.mockResolvedValue(row);
    await expect(verification.verifyEmailCode(USER, code)).resolves.toEqual({ emailVerificado: true });
    expect(mockPrisma.user.update).toHaveBeenCalledWith({ where: { id: USER }, data: { emailVerificado: true } });
    expect(mockPrisma.verificationCode.delete).toHaveBeenCalled();
  });

  it("un código incorrecto suma un intento y no verifica", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ nombre: "Ana", email: "ana@gmail.com", emailVerificado: false });
    await verification.sendEmailCode(USER);
    const code = /^(\d{6}) /.exec(sent[0]!.body.subject)![1]!;
    const wrong = code === "000000" ? "000001" : "000000";
    mockPrisma.verificationCode.findUnique.mockResolvedValue(storedCode());

    await expect(verification.verifyEmailCode(USER, wrong)).rejects.toMatchObject({ statusCode: 400, data: { code: "CODE_INVALID" } });
    expect(mockPrisma.verificationCode.update).toHaveBeenCalledWith(expect.objectContaining({ data: { intentos: { increment: 1 } } }));
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("rechaza códigos vencidos o con demasiados intentos, aunque el código sea el correcto", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ nombre: "Ana", email: "ana@gmail.com", emailVerificado: false });
    await verification.sendEmailCode(USER);
    const code = /^(\d{6}) /.exec(sent[0]!.body.subject)![1]!;

    mockPrisma.verificationCode.findUnique.mockResolvedValue(storedCode({ expiresAt: new Date(Date.now() - 1000) }));
    await expect(verification.verifyEmailCode(USER, code)).rejects.toMatchObject({ data: { code: "CODE_EXPIRED" } });

    mockPrisma.verificationCode.findUnique.mockResolvedValue(storedCode({ intentos: verification.MAX_ATTEMPTS }));
    await expect(verification.verifyEmailCode(USER, code)).rejects.toMatchObject({ data: { code: "CODE_EXPIRED" } });
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("no reenvía antes de un minuto", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ nombre: "Ana", email: "ana@gmail.com", emailVerificado: false });
    mockPrisma.verificationCode.findUnique.mockResolvedValue({ creadoEn: new Date() });
    await expect(verification.sendEmailCode(USER)).rejects.toMatchObject({ statusCode: 429, data: { code: "CODE_COOLDOWN" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("verificación de WhatsApp", () => {
  it("envía la plantilla de autenticación y guarda el número al confirmar", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(verification.sendPhoneCode(USER, "987 654 321")).resolves.toEqual({ alreadyVerified: false, telefono: "51987654321" });

    const { body } = sent[0]!;
    const code = body.template.components[0].parameters[0].text as string;
    expect(body).toMatchObject({ to: "51987654321", type: "template", template: { name: "codigo_verificacion" } });
    expect(code).toMatch(/^\d{6}$/);
    expect(body.template.components[1]).toMatchObject({ type: "button", sub_type: "url", parameters: [{ text: code }] });

    mockPrisma.verificationCode.findUnique.mockResolvedValue(storedCode());
    await expect(verification.verifyPhoneCode(USER, code)).resolves.toEqual({ telefonoVerificado: "51987654321" });
    expect(mockPrisma.user.update).toHaveBeenCalledWith({ where: { id: USER }, data: { telefonoVerificado: "51987654321" } });
  });

  it("un número ya verificado en otra cuenta no se puede reutilizar", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: "otra-cuenta" });
    await expect(verification.sendPhoneCode(USER, "987654321")).rejects.toMatchObject({ statusCode: 409 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("assertTrustedAccount", () => {
  it("bloquea cuentas con correo temporal aunque no haya verificación activa", async () => {
    delete process.env.RESEND_API_KEY;
    await expect(verification.assertTrustedAccount({ ...cliente, email: "bot@mailinator.com" })).rejects.toMatchObject({
      statusCode: 403,
      data: { code: "DISPOSABLE_EMAIL" },
    });
  });

  it("exige el correo confirmado cuando el correo está configurado", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ emailVerificado: false, telefonoVerificado: null });
    await expect(verification.assertTrustedAccount(cliente)).rejects.toMatchObject({ statusCode: 403, data: { code: "EMAIL_NOT_VERIFIED" } });

    process.env.EMAIL_VERIFICATION = "off";
    delete process.env.WHATSAPP_TEMPLATE_OTP;
    await expect(verification.assertTrustedAccount(cliente, { telefono: "987654321" })).resolves.toBeUndefined();
  });

  it("al comprar exige que el WhatsApp del pedido sea el verificado", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ emailVerificado: true, telefonoVerificado: "51987654321" });
    await expect(verification.assertTrustedAccount(cliente, { telefono: "+51 987 654 321" })).resolves.toBeUndefined();
    await expect(verification.assertTrustedAccount(cliente, { telefono: "999 888 777" })).rejects.toMatchObject({
      statusCode: 403,
      data: { code: "PHONE_NOT_VERIFIED" },
    });
    // Reseñar no pide teléfono
    await expect(verification.assertTrustedAccount(cliente)).resolves.toBeUndefined();
  });

  it("los administradores pasan siempre", async () => {
    await expect(verification.assertTrustedAccount({ ...cliente, rol: "ADMIN" }, { telefono: "" })).resolves.toBeUndefined();
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });
});
