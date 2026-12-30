import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import request from "supertest";
import { Prisma } from "@prisma/client";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import { decrypt, encrypt } from "../../../utils/crypto.js";
import { generateToken } from "../../../utils/token.js";
import app from "../../../app.js";
import * as credentialService from "../credential.service.js";

const acceso = (patch: Record<string, unknown> = {}) => ({
  id: "cred-1",
  clave: "principal",
  titulo: null,
  origen: "PANEL",
  datos: encrypt(JSON.stringify({ usuario: "ana@netflix.com", contrasena: "Secreta123", perfil: "Ana" })),
  venceEn: null,
  publicadoEn: null,
  enviadoCorreoEn: null,
  enviadoWhatsappEn: null,
  vistoEn: null,
  actualizado: new Date(),
  ...patch,
});

const segundoAcceso = () =>
  acceso({ id: "cred-2", clave: "extra-2", titulo: "Prime Video", origen: "ZERG", datos: encrypt(JSON.stringify({ usuario: "ana@prime.com" })) });

const order = (patch: Record<string, unknown> = {}) => ({
  id: "ord-1",
  numeroOrden: "ORD-1",
  nombreCliente: "Ana Pérez",
  email: "ana@test.com",
  telefono: "987654321",
  status: "PENDIENTE",
  userId: "user-1",
  items: [
    {
      id: "item-1",
      cantidad: 1,
      plan: { nombre: "1 mes", duracion: "30 días", product: { nombre: "Netflix", slug: "netflix", imagenUrl: null } },
      credentials: [acceso()],
    },
    { id: "item-2", cantidad: 1, plan: { nombre: "Anual", duracion: "1 año", product: { nombre: "Canva", slug: "canva", imagenUrl: null } }, credentials: [] },
  ],
  ...patch,
});

const conDosAccesos = () => {
  const pedido = order();
  return { ...pedido, items: [{ ...pedido.items[0]!, credentials: [acceso(), segundoAcceso()] }, pedido.items[1]!] };
};

const guardaLoQueRecibe = () => {
  mockPrisma.orderItem.findUnique.mockResolvedValue({ id: "item-1" });
  mockPrisma.credential.upsert.mockImplementation(async ({ create }: { create: Record<string, unknown> }) => ({ id: "cred-1", actualizado: new Date(), ...create }));
};

describe("Credenciales", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = "test-secret";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
  });

  it("se guardan cifradas (nunca en texto plano)", async () => {
    mockPrisma.orderItem.findUnique.mockResolvedValue({ id: "item-1" });
    mockPrisma.credential.upsert.mockImplementation(async ({ create }: { create: Record<string, unknown> }) => ({ id: "cred-1", actualizado: new Date(), ...create }));

    const result = await credentialService.save("item-1", { datos: { usuario: " ana@netflix.com ", contrasena: "Secreta123", pin: "" }, venceEn: "2026-12-01" });

    const stored = mockPrisma.credential.upsert.mock.calls[0]![0].create.datos as string;
    expect(stored).not.toContain("Secreta123");
    expect(JSON.parse(decrypt(stored))).toEqual({ usuario: "ana@netflix.com", contrasena: "Secreta123" });
    expect(result.datos).toEqual({ usuario: "ana@netflix.com", contrasena: "Secreta123" });
  });

  it("rechaza credenciales vacías", async () => {
    mockPrisma.orderItem.findUnique.mockResolvedValue({ id: "item-1" });
    await expect(credentialService.save("item-1", { datos: { usuario: "  " } })).rejects.toThrow("al menos un dato");
  });

  it("enviar por la web las publica, avisa al cliente y marca el pedido como enviado", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(order());

    const { results, pendientes } = await credentialService.send("ord-1", ["WEB"]);

    expect(results).toEqual([{ canal: "WEB", ok: true, mensaje: "Publicado en Mis accesos" }]);
    expect(pendientes).toBe(1);
    expect(mockPrisma.credential.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["cred-1"] } }, data: { publicadoEn: expect.any(Date) } });
    expect(mockPrisma.notification.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: "user-1", href: "/account?tab=accesos" }) });
    expect(mockPrisma.order.update).toHaveBeenCalledWith({ where: { id: "ord-1" }, data: { status: "ENVIADO" } });
    // Queda un producto sin acceso: avisa como siempre, pero no da el aviso final por hecho
    expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
  });

  const completo = () => order({ items: [order().items[0]] });

  it("si el envío por la web cubre todos los productos, anota que ya se avisó", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(completo());
    await credentialService.send("ord-1", ["WEB"]);
    expect(mockPrisma.order.updateMany).toHaveBeenCalledWith({ where: { id: "ord-1", accesosAvisadosEn: null }, data: { accesosAvisadosEn: expect.any(Date) } });
  });

  it("si no se puede anotar el aviso, el envío por la web no sale como fallido", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.order.findUnique.mockResolvedValue(completo());
    mockPrisma.order.updateMany.mockRejectedValueOnce(new Error("sin base"));
    const { results } = await credentialService.send("ord-1", ["WEB"]);
    expect(results).toEqual([{ canal: "WEB", ok: true, mensaje: "Publicado en Mis accesos" }]);
    expect(mockPrisma.order.update).toHaveBeenCalledWith({ where: { id: "ord-1" }, data: { status: "ENVIADO" } });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("sin envío por la web no lo anota", async () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.EMAIL_FROM = "ZERG <accesos@zerg.pe>";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "email-1" }) }));
    mockPrisma.order.findUnique.mockResolvedValue(completo());
    await credentialService.send("ord-1", ["EMAIL"]);
    expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
  });

  it("si el aviso falla, la publicación vale igual y no se anota como avisado", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.order.findUnique.mockResolvedValue(completo());
    mockPrisma.notification.create.mockRejectedValueOnce(new Error("sin base"));
    const { results } = await credentialService.send("ord-1", ["WEB"]);
    expect(results).toEqual([{ canal: "WEB", ok: true, mensaje: "Publicado en Mis accesos" }]);
    expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("cada canal es independiente: si el correo no está configurado la web igual se envía", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(order());
    const { results } = await credentialService.send("ord-1", ["EMAIL", "WEB"]);
    expect(results.map((r) => [r.canal, r.ok])).toEqual([
      ["EMAIL", false],
      ["WEB", true],
    ]);
  });

  it("envía el correo por Resend con los datos del acceso", async () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.EMAIL_FROM = "ZERG <accesos@zerg.pe>";
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "email-1" }) });
    vi.stubGlobal("fetch", fetchMock);
    mockPrisma.order.findUnique.mockResolvedValue(order({ status: "ENVIADO" }));

    const { results } = await credentialService.send("ord-1", ["EMAIL"]);

    expect(results[0]).toMatchObject({ canal: "EMAIL", ok: true });
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(body).toMatchObject({ to: ["ana@test.com"], subject: "Tus accesos del pedido ORD-1" });
    expect(body.html).toContain("Secreta123");
    expect(mockPrisma.order.update).not.toHaveBeenCalled();
  });

  it("sin credenciales guardadas no envía nada", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(order({ items: [] }));
    await expect(credentialService.send("ord-1", ["WEB"])).rejects.toThrow("Primero guarda");
  });

  it("el texto para WhatsApp incluye cada acceso", () => {
    const text = credentialService.buildText("Ana", "ORD-1", [{ titulo: "Netflix · 1 mes", datos: { usuario: "u", contrasena: "p" }, venceEn: null }]);
    expect(text).toContain("*Netflix · 1 mes*\nUsuario / correo: u\nContraseña: p");
  });

  it("el cliente solo consulta accesos publicados de sus pedidos", async () => {
    mockPrisma.credential.findMany.mockResolvedValue([]);
    await credentialService.mine("user-1");
    expect(mockPrisma.credential.findMany.mock.calls[0]![0].where).toEqual({ publicadoEn: { not: null }, orderItem: { order: { userId: "user-1" } } });
  });

  it("guarda otro acceso del mismo producto sin tocar el primero", async () => {
    guardaLoQueRecibe();
    await credentialService.save("item-1", { datos: { usuario: "b@x.com" }, titulo: " Prime Video " }, "extra-2");
    const llamada = mockPrisma.credential.upsert.mock.calls[0]![0];
    expect(llamada.where).toEqual({ orderItemId_clave: { orderItemId: "item-1", clave: "extra-2" } });
    expect(llamada.create).toMatchObject({ orderItemId: "item-1", clave: "extra-2", titulo: "Prime Video", origen: "PANEL" });
  });

  it("sin clave guarda el principal; el panel anterior no manda título y no lo borra", async () => {
    guardaLoQueRecibe();
    await credentialService.save("item-1", { datos: { usuario: "b@x.com" } });
    const llamada = mockPrisma.credential.upsert.mock.calls[0]![0];
    expect(llamada.where).toEqual({ orderItemId_clave: { orderItemId: "item-1", clave: "principal" } });
    expect(llamada.update.titulo).toBeUndefined();
    expect(llamada.update.origen).toBe("PANEL");
  });

  describe("con `nuevo` (el panel no vio ningún acceso con esa clave)", () => {
    const nuevo = { datos: { usuario: "b@x.com" }, nuevo: true };

    it("si no hay nada, lo crea sin usar upsert", async () => {
      guardaLoQueRecibe();
      mockPrisma.credential.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ id: "cred-9", actualizado: new Date(), ...data }));
      const result = await credentialService.save("item-1", nuevo, "extra-2");
      expect(mockPrisma.credential.create.mock.calls[0]![0].data).toMatchObject({ orderItemId: "item-1", clave: "extra-2", origen: "PANEL" });
      expect(mockPrisma.credential.upsert).not.toHaveBeenCalled();
      expect(result.clave).toBe("extra-2");
    });

    it("si ya hay uno, 409 y no escribe nada (también en la ruta sin clave)", async () => {
      guardaLoQueRecibe();
      mockPrisma.credential.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("duplicado", { code: "P2002", clientVersion: "7" }));
      const token = generateToken({ userId: "admin-1", email: "admin@test.com", rol: "ADMIN" });
      for (const ruta of ["/api/credentials/admin/items/item-1/principal", "/api/credentials/admin/items/item-1"]) {
        const res = await request(app).put(ruta).set("Authorization", `Bearer ${token}`).send(nuevo);
        expect(res.status).toBe(409);
        expect(res.body.message).toBe("Zerg acaba de poner un acceso aquí. Actualizamos la lista: revisa y vuelve a guardar");
      }
      expect(mockPrisma.credential.upsert).not.toHaveBeenCalled();
      expect(mockPrisma.credential.update).not.toHaveBeenCalled();
      expect(mockPrisma.credential.updateMany).not.toHaveBeenCalled();
    });

    it("sin la marca se guarda como siempre, haya o no uno", async () => {
      guardaLoQueRecibe();
      await credentialService.save("item-1", { datos: { usuario: "b@x.com" }, nuevo: false });
      await credentialService.save("item-1", { datos: { usuario: "b@x.com" } });
      expect(mockPrisma.credential.upsert).toHaveBeenCalledTimes(2);
      expect(mockPrisma.credential.create).not.toHaveBeenCalled();
    });
  });

  it.each(["", "Con Espacios", "../x", "a".repeat(41)])("rechaza la clave %j", async (clave) => {
    guardaLoQueRecibe();
    await expect(credentialService.save("item-1", { datos: { usuario: "b@x.com" } }, clave)).rejects.toThrow("Clave");
    await expect(credentialService.remove("item-1", clave)).rejects.toThrow("Clave");
    expect(mockPrisma.credential.upsert).not.toHaveBeenCalled();
    expect(mockPrisma.credential.deleteMany).not.toHaveBeenCalled();
  });

  it.each([123, "a".repeat(81)])("rechaza el título %j", async (titulo) => {
    guardaLoQueRecibe();
    await expect(credentialService.save("item-1", { datos: { usuario: "b@x.com" }, titulo })).rejects.toThrow("Título");
    expect(mockPrisma.credential.upsert).not.toHaveBeenCalled();
  });

  it("una fecha sin hora vence a mediodía de Lima: se ve el mismo día en Perú", async () => {
    guardaLoQueRecibe();
    await credentialService.save("item-1", { datos: { usuario: "b@x.com" }, venceEn: "2027-01-30" });
    expect(mockPrisma.credential.upsert.mock.calls[0]![0].create.venceEn.toISOString()).toBe("2027-01-30T17:00:00.000Z");
  });

  it("enviar publica todos los accesos del producto, cada uno con su título", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(conDosAccesos());
    const { pendientes } = await credentialService.send("ord-1", ["WEB"]);
    expect(mockPrisma.credential.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["cred-1", "cred-2"] } }, data: { publicadoEn: expect.any(Date) } });
    expect(pendientes).toBe(1);
  });

  it("en el correo, el segundo acceso lleva su título", async () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.EMAIL_FROM = "ZERG <accesos@zerg.pe>";
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "email-1" }) });
    vi.stubGlobal("fetch", fetchMock);
    mockPrisma.order.findUnique.mockResolvedValue(conDosAccesos());

    await credentialService.send("ord-1", ["EMAIL"]);

    const body = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(body.html).toContain("Netflix · 1 mes");
    expect(body.html).toContain("Netflix · Prime Video");
    expect(body.html).toContain("ana@netflix.com");
    expect(body.html).toContain("ana@prime.com");
  });

  it("getForOrder devuelve `credentials` y conserva `credential` para el panel anterior", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(conDosAccesos());
    const { items } = await credentialService.getForOrder("ord-1");
    expect(items[0]!.credentials.map((c) => [c.clave, c.titulo, c.origen])).toEqual([
      ["principal", null, "PANEL"],
      ["extra-2", "Prime Video", "ZERG"],
    ]);
    expect(items[0]!.credential).toMatchObject({ id: "cred-1", clave: "principal" });
    expect(items[1]).toMatchObject({ credential: null, credentials: [] });
    expect(mockPrisma.order.findUnique.mock.calls[0]![0].include.items.include.credentials).toEqual({ orderBy: { creadoEn: "asc" } });
  });

  it("getForOrder: sin acceso principal, `credential` es null", async () => {
    const pedido = order();
    mockPrisma.order.findUnique.mockResolvedValue({ ...pedido, items: [{ ...pedido.items[0]!, credentials: [segundoAcceso()] }] });
    const { items } = await credentialService.getForOrder("ord-1");
    expect(items[0]!.credential).toBeNull();
    expect(items[0]!.credentials).toHaveLength(1);
  });

  it("mine devuelve el título de cada acceso", async () => {
    const orderItem = { plan: { nombre: "1 mes", duracion: "30 días", perfiles: null, product: { nombre: "Netflix" } }, order: { numeroOrden: "ORD-1", creadoEn: new Date() } };
    mockPrisma.credential.findMany.mockResolvedValue([{ ...acceso(), orderItem }, { ...segundoAcceso(), orderItem }]);
    const accesos = await credentialService.mine("user-1");
    expect(accesos.map((a) => a.titulo)).toEqual([null, "Prime Video"]);
  });

  it("remove borra solo esa clave", async () => {
    await credentialService.remove("item-1", "extra-2");
    expect(mockPrisma.credential.deleteMany).toHaveBeenCalledWith({ where: { orderItemId: "item-1", clave: "extra-2" } });
  });

  it("remove sin clave borra el principal", async () => {
    await credentialService.remove("item-1");
    expect(mockPrisma.credential.deleteMany).toHaveBeenCalledWith({ where: { orderItemId: "item-1", clave: "principal" } });
  });

  it("el panel guarda y borra un acceso por su clave", async () => {
    guardaLoQueRecibe();
    const admin = `Bearer ${generateToken({ userId: "admin-1", email: "admin@test.com", rol: "ADMIN" })}`;

    const guardado = await request(app).put("/api/credentials/admin/items/item-1/extra-2").set("Authorization", admin).send({ datos: { usuario: "b@x.com" } });
    const borrado = await request(app).delete("/api/credentials/admin/items/item-1/extra-2").set("Authorization", admin);

    expect([guardado.status, borrado.status]).toEqual([200, 200]);
    expect(guardado.body.data.clave).toBe("extra-2");
    expect(mockPrisma.credential.deleteMany).toHaveBeenCalledWith({ where: { orderItemId: "item-1", clave: "extra-2" } });
  });
});
