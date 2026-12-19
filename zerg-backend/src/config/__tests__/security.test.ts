import { describe, it, expect, afterEach } from "vitest";
import { trustProxySetting, unpaidOrderHours } from "../security.js";

const KEYS = ["TRUST_PROXY", "RAILWAY_ENVIRONMENT_NAME", "RAILWAY_ENVIRONMENT", "RENDER", "ORDER_UNPAID_HOURS"];

describe("config de seguridad", () => {
  afterEach(() => {
    for (const key of KEYS) delete process.env[key];
  });

  it("trust proxy: apagado por defecto, 1 en Railway y lo que diga TRUST_PROXY", () => {
    for (const key of KEYS) delete process.env[key];
    expect(trustProxySetting()).toBe(false);
    process.env.RAILWAY_ENVIRONMENT_NAME = "production";
    expect(trustProxySetting()).toBe(1);
    process.env.TRUST_PROXY = "false";
    expect(trustProxySetting()).toBe(false);
    process.env.TRUST_PROXY = "2";
    expect(trustProxySetting()).toBe(2);
    process.env.TRUST_PROXY = "true";
    expect(trustProxySetting()).toBe(1);
  });

  it("caducidad de pedidos: 24 h por defecto, 0 la apaga", () => {
    expect(unpaidOrderHours()).toBe(24);
    process.env.ORDER_UNPAID_HOURS = "0";
    expect(unpaidOrderHours()).toBe(0);
    process.env.ORDER_UNPAID_HOURS = "6";
    expect(unpaidOrderHours()).toBe(6);
    process.env.ORDER_UNPAID_HOURS = "abc";
    expect(unpaidOrderHours()).toBe(24);
  });
});
