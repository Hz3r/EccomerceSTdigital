import { describe, it, expect, afterEach, vi } from "vitest";
import { assertDeliverableEmail, canonicalEmail, setMxResolver } from "../emailDomain.js";

const dnsError = (code: string) => Object.assign(new Error(code), { code });

afterEach(() => {
  setMxResolver(null);
  delete process.env.EMAIL_DOMAIN_POLICY;
  delete process.env.EMAIL_ALLOWED_DOMAINS;
  delete process.env.EMAIL_MX_CHECK;
});

describe("canonicalEmail", () => {
  it("trata los alias de Gmail como el mismo buzón", () => {
    expect(canonicalEmail("Ana.Perez+promo@Gmail.com")).toBe("anaperez@gmail.com");
    expect(canonicalEmail("a.n.a.perez@googlemail.com")).toBe("anaperez@gmail.com");
  });

  it("fuera de Gmail quita la etiqueta pero respeta los puntos", () => {
    expect(canonicalEmail("ana.perez+1@outlook.com")).toBe("ana.perez@outlook.com");
  });
});

describe("assertDeliverableEmail", () => {
  it("acepta proveedores conocidos sin consultar el DNS", async () => {
    const resolver = vi.fn();
    setMxResolver(resolver);
    await expect(assertDeliverableEmail("ana@gmail.com")).resolves.toBeUndefined();
    await expect(assertDeliverableEmail("ana@hotmail.com")).resolves.toBeUndefined();
    expect(resolver).not.toHaveBeenCalled();
  });

  it("rechaza correos temporales de la lista", async () => {
    await expect(assertDeliverableEmail("bot@yopmail.com")).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/temporales/) });
  });

  it("rechaza dominios que no existen o no reciben correo", async () => {
    setMxResolver(async () => { throw dnsError("ENOTFOUND"); });
    await expect(assertDeliverableEmail("ana@dominio-inventado-zz.com")).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/no existe/) });

    setMxResolver(async () => []);
    await expect(assertDeliverableEmail("ana@sin-correo.com")).rejects.toMatchObject({ statusCode: 400 });

    setMxResolver(async () => [{ exchange: ".", priority: 0 }]);
    await expect(assertDeliverableEmail("ana@null-mx.com")).rejects.toMatchObject({ statusCode: 400 });
  });

  it("rechaza dominios nuevos cuyo servidor de correo es el de un servicio temporal", async () => {
    setMxResolver(async () => [{ exchange: "mx.yopmail.com.", priority: 10 }]);
    await expect(assertDeliverableEmail("bot@dominio-recien-creado.xyz")).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/temporales/) });
  });

  it("acepta un dominio propio con correo y no bloquea por un fallo pasajero del DNS", async () => {
    setMxResolver(async () => [{ exchange: "aspmx.l.google.com", priority: 1 }]);
    await expect(assertDeliverableEmail("ana@miempresa.pe")).resolves.toBeUndefined();

    setMxResolver(async () => { throw dnsError("ESERVFAIL"); });
    await expect(assertDeliverableEmail("ana@otraempresa.pe")).resolves.toBeUndefined();
  });

  it("guarda el resultado para no consultar el DNS en cada intento", async () => {
    const resolver = vi.fn(async () => [{ exchange: "mx.miempresa.pe", priority: 1 }]);
    setMxResolver(resolver);
    await assertDeliverableEmail("ana@miempresa.pe");
    await assertDeliverableEmail("luis@miempresa.pe");
    expect(resolver).toHaveBeenCalledTimes(1);
  });

  it("con EMAIL_DOMAIN_POLICY=known solo entran proveedores conocidos y los permitidos a mano", async () => {
    process.env.EMAIL_DOMAIN_POLICY = "known";
    setMxResolver(async () => [{ exchange: "mx.miempresa.pe", priority: 1 }]);
    await expect(assertDeliverableEmail("ana@miempresa.pe")).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/Gmail/) });
    await expect(assertDeliverableEmail("ana@outlook.com")).resolves.toBeUndefined();

    process.env.EMAIL_ALLOWED_DOMAINS = "miempresa.pe";
    await expect(assertDeliverableEmail("ana@miempresa.pe")).resolves.toBeUndefined();
  });
});
