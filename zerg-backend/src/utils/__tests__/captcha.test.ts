import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { captchaEnabled, verifyCaptcha } from "../captcha.js";

const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("verifyCaptcha (Turnstile)", () => {
  beforeEach(() => {
    process.env.TURNSTILE_SITE_KEY = "site-key";
    process.env.TURNSTILE_SECRET_KEY = "secret-key";
  });
  afterEach(() => {
    delete process.env.TURNSTILE_SITE_KEY;
    delete process.env.TURNSTILE_SECRET_KEY;
    vi.unstubAllGlobals();
  });

  it("sin claves configuradas no exige captcha ni llama a Cloudflare", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const fetchMock = reply({ success: true });
    vi.stubGlobal("fetch", fetchMock);
    expect(captchaEnabled()).toBe(false);
    await expect(verifyCaptcha(undefined)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rechaza si falta el token", async () => {
    const fetchMock = reply({ success: true });
    vi.stubGlobal("fetch", fetchMock);
    await expect(verifyCaptcha(undefined)).rejects.toMatchObject({ statusCode: 400, data: { code: "CAPTCHA_FAILED" } });
    await expect(verifyCaptcha({ $ne: "" })).rejects.toMatchObject({ statusCode: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("acepta un token válido y envía el secreto y la IP a Cloudflare", async () => {
    const fetchMock = reply({ success: true });
    vi.stubGlobal("fetch", fetchMock);
    await expect(verifyCaptcha("token-ok", "1.2.3.4")).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: URLSearchParams }];
    expect(url).toContain("challenges.cloudflare.com");
    expect(Object.fromEntries(init.body)).toEqual({ secret: "secret-key", response: "token-ok", remoteip: "1.2.3.4" });
  });

  it("rechaza un token inválido o ya usado", async () => {
    vi.stubGlobal("fetch", reply({ success: false, "error-codes": ["timeout-or-duplicate"] }));
    await expect(verifyCaptcha("token-usado")).rejects.toMatchObject({ statusCode: 400, data: { code: "CAPTCHA_FAILED" } });
  });

  it("si Cloudflare no responde no deja pasar", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("network"))));
    await expect(verifyCaptcha("token")).rejects.toMatchObject({ statusCode: 503 });
  });
});
