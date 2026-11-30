import { describe, it, expect, afterEach } from "vitest";
import { isDisposableEmail } from "../disposableEmail.js";
import { validateRegister } from "../../validations/auth.schema.js";

describe("isDisposableEmail", () => {
  afterEach(() => {
    delete process.env.EXTRA_BLOCKED_EMAIL_DOMAINS;
  });

  it("detecta servicios de correo temporal, también en subdominios y con mayúsculas", () => {
    expect(isDisposableEmail("alguien@mailinator.com")).toBe(true);
    expect(isDisposableEmail("alguien@YOPMAIL.com")).toBe(true);
    expect(isDisposableEmail("alguien@guerrillamail.com")).toBe(true);
    expect(isDisposableEmail("alguien@sub.mailinator.com")).toBe(true);
  });

  it("deja pasar proveedores normales", () => {
    for (const domain of ["gmail.com", "outlook.com", "hotmail.com", "yahoo.com", "icloud.com", "empresa.com.pe"]) {
      expect(isDisposableEmail(`cliente@${domain}`)).toBe(false);
    }
  });

  it("acepta dominios extra por variable de entorno", () => {
    expect(isDisposableEmail("x@spam-nuevo.xyz")).toBe(false);
    process.env.EXTRA_BLOCKED_EMAIL_DOMAINS = "otro.com, @spam-nuevo.xyz";
    expect(isDisposableEmail("x@spam-nuevo.xyz")).toBe(true);
    expect(isDisposableEmail("x@mail.spam-nuevo.xyz")).toBe(true);
  });

  it("el registro rechaza correos temporales y contraseñas enormes", () => {
    expect(() => validateRegister({ nombre: "Ana", email: "ana@mailinator.com", password: "secreto1" })).toThrow(/correos temporales/);
    expect(() => validateRegister({ nombre: "Ana", email: "ana@gmail.com", password: "x".repeat(73) })).toThrow(/6 a 72/);
    expect(validateRegister({ nombre: " Ana ", email: "Ana@Gmail.com", password: "secreto1" })).toEqual({ nombre: "Ana", email: "ana@gmail.com", password: "secreto1" });
  });
});
