import { createHash } from "crypto";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { unlink, writeFile } from "fs/promises";
import { inspect } from "util";
import { Prisma } from "@prisma/client";
import path from "path";
import request from "supertest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import { decrypt, encrypt } from "../../../utils/crypto.js";
import { PROOFS_DIR } from "../../../config/paths.js";
import app from "../../../app.js";
import botRoutes from "../bot.routes.js";
import { pedidoPagado } from "../bot.service.js";
import * as credentialService from "../../credentials/credential.service.js";

const CLAVE = "clave-inventada-de-zerg-para-pruebas-0001";

const pedir = (ruta: string, clave: string = CLAVE) => request(app).get(ruta).set("x-api-key", clave);

const acceso = (patch: Record<string, unknown> = {}) => ({
  id: "cred-1",
  clave: "principal",
  titulo: null,
  origen: "PANEL",
  datos: encrypt(
    JSON.stringify({
      usuario: "ana@netflix.com",
      contrasena: "Secreta123",
      perfil: "Perfil de Ana",
      pin: "4321",
      enlace: "https://invita.test",
      notas: "no la cambie",
    })
  ),
  venceEn: new Date("2027-01-30T17:00:00.000Z"),
  publicadoEn: new Date("2026-12-30T12:00:00.000Z"),
  enviadoWhatsappEn: null,
  ...patch,
});

const pago = (patch: Record<string, unknown> = {}) => ({
  id: "pay-1",
  metodo: "DIRECTO",
  estado: "PAGADO",
  monto: "25.50",
  referencia: "123456",
  comprobante: "captura.png",
  detalle: { medio: "Yape" },
  actualizado: new Date("2026-12-30T11:00:00.000Z"),
  ...patch,
});

// La fila trae de más el correo del cliente: aunque la base lo devolviera, no debe salir.
const orden = (patch: Record<string, unknown> = {}) => ({
  id: "ord-1",
  numeroOrden: "ORD-1",
  status: "PENDIENTE",
  nombreCliente: "Ana Pérez",
  email: "ana@test.com",
  telefono: "999111222",
  total: "25.50",
  userId: "user-1",
  creadoEn: new Date("2026-12-30T10:00:00.000Z"),
  actualizado: new Date("2026-12-30T10:30:00.000Z"),
  payments: [pago()],
  items: [
    {
      id: "item-1",
      cantidad: 2,
      precioUnitario: "12.75",
      plan: {
        nombre: "1 mes",
        duracion: "30 días",
        perfiles: "1 perfil",
        product: { nombre: "Netflix", slug: "netflix", notaCantidad: "La cantidad es el número de perfiles" },
      },
      credentials: [acceso()],
    },
  ],
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.JWT_SECRET = "test-secret";
  process.env.BOT_API_KEY = CLAVE;
  mockPrisma.order.findMany.mockResolvedValue([orden()]);
  mockPrisma.payment.findUnique.mockResolvedValue(null);
});

afterEach(() => {
  delete process.env.BOT_API_KEY;
  vi.useRealTimers();
});

describe("/api/bot: la clave", () => {
  it("sin BOT_API_KEY la ruta no existe", async () => {
    delete process.env.BOT_API_KEY;
    const res = await pedir("/api/bot/orders");
    const desconocida = await pedir("/api/no-existe/orders");
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toBe(desconocida.headers["content-type"]);
    expect(res.text).toBe(desconocida.text.replace("/api/no-existe/orders", "/api/bot/orders"));
    expect(mockPrisma.order.findMany).not.toHaveBeenCalled();
  });

  it("con una BOT_API_KEY de menos de 32 caracteres tampoco", async () => {
    const corta = "x".repeat(31);
    process.env.BOT_API_KEY = corta;
    expect((await pedir("/api/bot/orders", corta)).status).toBe(404);
    expect((await pedir("/api/bot/payments/pay-1/proof", corta)).status).toBe(404);
    expect(mockPrisma.order.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.payment.findUnique).not.toHaveBeenCalled();
  });

  it("sin clave o con otra responde 401 y no consulta la base", async () => {
    expect((await request(app).get("/api/bot/orders")).status).toBe(401);
    expect((await pedir("/api/bot/orders", CLAVE.replace("0001", "0002"))).status).toBe(401);
    expect((await request(app).get("/api/bot/payments/pay-1/proof")).status).toBe(401);
    expect((await request(app).get("/api/bot/orders")).headers["cache-control"]).toBe("no-store");
    expect(mockPrisma.order.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.payment.findUnique).not.toHaveBeenCalled();
  });

  it("una clave de otro largo no rompe la comparación", async () => {
    expect((await pedir("/api/bot/orders", "corta")).status).toBe(401);
    expect((await pedir("/api/bot/orders", CLAVE + CLAVE)).status).toBe(401);
  });
});

describe("GET /api/bot/orders", () => {
  it("devuelve cada pedido con sus pagos, productos y accesos, sin caché", async () => {
    const res = await pedir("/api/bot/orders");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).toEqual({
      success: true,
      data: {
        pedidos: [
          {
            id: "ord-1",
            numeroOrden: "ORD-1",
            estado: "PENDIENTE",
            nombre: "Ana Pérez",
            telefono: "999111222",
            total: 25.5,
            compradorId: "user-1",
            creadoEn: "2026-12-30T10:00:00.000Z",
            actualizado: "2026-12-30T10:30:00.000Z",
            pagado: true,
            pagos: [
              {
                id: "pay-1",
                metodo: "DIRECTO",
                estado: "PAGADO",
                monto: 25.5,
                medio: "Yape",
                referencia: "123456",
                tieneComprobante: true,
                // sha256 de "captura.png", nunca el nombre del archivo
                comprobanteId: createHash("sha256").update("captura.png").digest("hex").slice(0, 16),
                dePrueba: false,
                actualizado: "2026-12-30T11:00:00.000Z",
              },
            ],
            productos: [
              {
                id: "item-1",
                slug: "netflix",
                nombre: "Netflix",
                plan: "1 mes",
                duracion: "30 días",
                perfiles: "1 perfil",
                notaCantidad: "La cantidad es el número de perfiles",
                cantidad: 2,
                precio: 12.75,
                accesos: [
                  {
                    id: "cred-1",
                    clave: "principal",
                    titulo: null,
                    origen: "PANEL",
                    usuario: "ana@netflix.com",
                    venceEn: "2027-01-30T17:00:00.000Z",
                    publicado: true,
                    enviadoPorWhatsapp: false,
                  },
                ],
              },
            ],
          },
        ],
      },
    });
  });

  it("el mismo pago con otra captura tiene otro comprobanteId; sin captura, null", async () => {
    const leer = async (comprobante: string | null) => {
      mockPrisma.order.findMany.mockResolvedValue([orden({ payments: [pago({ comprobante })] })]);
      return (await pedir("/api/bot/orders")).body.data.pedidos[0].pagos[0];
    };
    const antes = await leer("primera.png");
    const despues = await leer("segunda.png");
    expect(antes.id).toBe(despues.id);
    expect(antes.comprobanteId).toMatch(/^[0-9a-f]{16}$/);
    expect(despues.comprobanteId).toMatch(/^[0-9a-f]{16}$/);
    expect(despues.comprobanteId).not.toBe(antes.comprobanteId);
    expect(JSON.stringify(antes)).not.toContain("primera");
    expect((await leer(null)).comprobanteId).toBeNull();
  });

  it("los pagos van del más nuevo al más viejo y los accesos del más viejo al más nuevo", async () => {
    await pedir("/api/bot/orders");
    const { select } = mockPrisma.order.findMany.mock.calls[0]![0];
    expect(select.payments.orderBy).toEqual({ creadoEn: "desc" });
    expect(select.items.select.credentials.orderBy).toEqual({ creadoEn: "asc" });
  });

  it("no pide a la base el correo del cliente", async () => {
    await pedir("/api/bot/orders");
    const { select, include } = mockPrisma.order.findMany.mock.calls[0]![0];
    expect(include).toBeUndefined();
    expect(select).not.toHaveProperty("email");
    expect(select).not.toHaveProperty("user");
  });

  it("de una tarjeta dice si es de prueba y no da medio", async () => {
    mockPrisma.order.findMany.mockResolvedValue([
      orden({
        payments: [
          pago({ id: "pay-2", metodo: "IZIPAY", comprobante: null, detalle: { modo: "TEST", medio: "Yape" } }),
          pago({ id: "pay-3", metodo: "IZIPAY", comprobante: null, detalle: null }),
        ],
      }),
    ]);
    const [primero, segundo] = (await pedir("/api/bot/orders")).body.data.pedidos[0].pagos;
    expect(primero).toMatchObject({ dePrueba: true, medio: null, tieneComprobante: false });
    expect(segundo).toMatchObject({ dePrueba: null, medio: null });
  });

  it("trae los de pago en revisión o pagado de 48 horas y los que Zerg pide", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-30T12:00:00.000Z"));
    await pedir("/api/bot/orders?ids=ord-9");
    const { where } = mockPrisma.order.findMany.mock.calls[0]![0];
    const desde = new Date("2026-12-28T12:00:00.000Z");
    expect(where.OR).toHaveLength(2);
    expect(where.OR).toContainEqual({ id: { in: ["ord-9"] } });
    expect(where.OR).toContainEqual({
      payments: { some: { estado: { in: ["EN_REVISION", "PAGADO"] } } },
      OR: [{ actualizado: { gte: desde } }, { payments: { some: { actualizado: { gte: desde } } } }],
    });
  });

  it("sin ids solo pide los recientes", async () => {
    await pedir("/api/bot/orders?ids=");
    const { where } = mockPrisma.order.findMany.mock.calls[0]![0];
    expect(where.OR).toHaveLength(1);
    expect(where.OR[0]).not.toHaveProperty("id");
  });

  it("acepta 100 ids; más de 100 ids es un 400", async () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `ord-${i}`).join(",");
    expect((await pedir(`/api/bot/orders?ids=${ids(100)}`)).status).toBe(200);
    mockPrisma.order.findMany.mockClear();
    expect((await pedir(`/api/bot/orders?ids=${ids(101)}`)).status).toBe(400);
    expect(mockPrisma.order.findMany).not.toHaveBeenCalled();
  });

  it("un pago nuevo sin pagar no tapa al que ya se pagó", async () => {
    mockPrisma.order.findMany.mockResolvedValue([orden({ payments: [pago({ id: "pay-2", estado: "PENDIENTE" }), pago()] })]);
    expect((await pedir("/api/bot/orders")).body.data.pedidos[0].pagado).toBe(true);
  });

  it("cancelado no cuenta como pagado", async () => {
    mockPrisma.order.findMany.mockResolvedValue([orden({ status: "CANCELADO" })]);
    expect((await pedir("/api/bot/orders")).body.data.pedidos[0].pagado).toBe(false);
    expect(pedidoPagado({ status: "CANCELADO", payments: [{ estado: "PAGADO" }] })).toBe(false);
    expect(pedidoPagado({ status: "PENDIENTE", payments: [{ estado: "EN_REVISION" }] })).toBe(false);
    expect(pedidoPagado({ status: "ENVIADO", payments: [{ estado: "PAGADO" }] })).toBe(true);
  });

  it("nunca lleva contraseñas, PIN, enlaces, indicaciones ni el correo del cliente", async () => {
    const texto = JSON.stringify((await pedir("/api/bot/orders")).body);
    for (const secreto of ["Secreta123", "4321", "https://invita.test", "no la cambie", "Perfil de Ana", "ana@test.com"]) {
      expect(texto).not.toContain(secreto);
    }
    expect(texto).toContain("ana@netflix.com");
  });

  it("un acceso que no se puede descifrar sale con usuario null", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fila = orden();
    mockPrisma.order.findMany.mockResolvedValue([{ ...fila, items: [{ ...fila.items[0]!, credentials: [acceso({ datos: "v1:roto" })] }] }]);
    const res = await pedir("/api/bot/orders");
    expect(res.status).toBe(200);
    expect(res.body.data.pedidos[0].productos[0].accesos[0]).toMatchObject({ id: "cred-1", usuario: null });
    expect(JSON.stringify(res.body)).not.toContain("v1:roto");
    log.mockRestore();
  });
});

describe("GET /api/bot/payments/:id/proof", () => {
  const archivo = "prueba-bot-captura.png";
  const ruta = path.join(PROOFS_DIR, archivo);

  afterEach(async () => {
    await unlink(ruta).catch(() => {});
  });

  it("la captura se entrega solo con la clave, y 404 si ese pago no tiene", async () => {
    await writeFile(ruta, "imagen-inventada");
    mockPrisma.payment.findUnique.mockResolvedValue({ comprobante: archivo });

    const res = await pedir("/api/bot/payments/pay-1/proof");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.body.toString()).toBe("imagen-inventada");

    expect((await request(app).get("/api/bot/payments/pay-1/proof")).status).toBe(401);

    mockPrisma.payment.findUnique.mockResolvedValue({ comprobante: null });
    expect((await pedir("/api/bot/payments/pay-1/proof")).status).toBe(404);
    mockPrisma.payment.findUnique.mockResolvedValue(null);
    expect((await pedir("/api/bot/payments/otro/proof")).status).toBe(404);
  });

  it("si el archivo ya no está en el disco es un 404", async () => {
    mockPrisma.payment.findUnique.mockResolvedValue({ comprobante: "no-existe.png" });
    const res = await pedir("/api/bot/payments/pay-1/proof");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

const CUERPO = { datos: { usuario: "nueva@prime.com", contrasena: "Secreta123" }, titulo: "Prime Video", venceEn: "2027-01-30", vistos: [] as string[] };

const poner = (cuerpo: object = CUERPO, clave = "zerg-1", item = "item-1") =>
  request(app).put(`/api/bot/items/${item}/accesos/${clave}`).set("x-api-key", CLAVE).send(cuerpo);
const completar = (id = "ord-1") => request(app).post(`/api/bot/orders/${id}/completar`).set("x-api-key", CLAVE);

// El producto tal como lo lee PUT: su pedido (con pagos) y los accesos que ya tiene.
const producto = (credentials: { id: string; clave: string; origen: string }[] = [], pedido: Record<string, unknown> = {}) => ({
  orderId: "ord-1",
  order: { status: "PENDIENTE", payments: [{ estado: "PAGADO" }], ...pedido },
  credentials,
});
const delPanel = { id: "cred-panel", clave: "principal", origen: "PANEL" };

describe("PUT /api/bot/items/:itemId/accesos/:clave", () => {
  beforeEach(() => {
    mockPrisma.orderItem.findUnique.mockResolvedValue(producto());
    mockPrisma.credential.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.credential.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ id: "cred-z", ...data }));
  });

  afterEach(() => {
    mockPrisma.credential.updateMany.mockReset().mockResolvedValue({ count: 1 });
    mockPrisma.credential.create.mockReset();
  });

  const noGuardo = () => {
    expect(mockPrisma.credential.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.credential.create).not.toHaveBeenCalled();
    expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
  };
  const yaEsDeZerg = () => {
    mockPrisma.orderItem.findUnique.mockResolvedValue(producto([{ id: "cred-z", clave: "zerg-1", origen: "ZERG" }]));
    mockPrisma.credential.updateMany.mockResolvedValue({ count: 1 });
  };

  it("guarda cifrado, publica en el acto y dice que lo puso ZERG", async () => {
    const res = await poner();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { id: "cred-z", clave: "zerg-1", publicado: true } });
    const { data } = mockPrisma.credential.create.mock.calls[0]![0];
    expect(data).toMatchObject({ orderItemId: "item-1", clave: "zerg-1", titulo: "Prime Video", origen: "ZERG", publicadoEn: expect.any(Date) });
    expect(data.venceEn.toISOString()).toBe("2027-01-30T17:00:00.000Z");
    expect(data.datos).not.toContain("Secreta123");
    expect(JSON.parse(decrypt(data.datos))).toEqual({ usuario: "nueva@prime.com", contrasena: "Secreta123" });
  });

  it("bloquea el producto y lee y escribe dentro de una transacción", async () => {
    await poner();
    expect(mockPrisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
    const [partes, ...valores] = mockPrisma.$queryRaw.mock.calls[0]!;
    expect((partes as string[]).join("?")).toBe("SELECT id FROM order_items WHERE id = ? FOR UPDATE");
    expect(valores).toEqual(["item-1"]);
    expect(mockPrisma.$queryRaw.mock.invocationCallOrder[0]!).toBeLessThan(mockPrisma.orderItem.findUnique.mock.invocationCallOrder[0]!);
  });

  it("repetir la misma clave actualiza el mismo acceso, solo si sigue siendo de Zerg", async () => {
    yaEsDeZerg();
    const res = await poner();
    expect(res.body.data).toEqual({ id: "cred-z", clave: "zerg-1", publicado: true });
    const llamada = mockPrisma.credential.updateMany.mock.calls[0]![0];
    expect(llamada.where).toEqual({ orderItemId: "item-1", clave: "zerg-1", origen: "ZERG" });
    expect(llamada.data).toMatchObject({ origen: "ZERG", publicadoEn: expect.any(Date) });
    expect(mockPrisma.credential.create).not.toHaveBeenCalled();
  });

  it("un acceso nuevo vuelve a dejar pendiente el aviso del pedido; actualizarlo no", async () => {
    await poner();
    expect(mockPrisma.order.updateMany).toHaveBeenCalledWith({ where: { id: "ord-1" }, data: { accesosAvisadosEn: null } });
    mockPrisma.order.updateMany.mockClear();
    yaEsDeZerg();
    await poner();
    expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
  });

  it("si al escribir la fila ya es del panel: 409 PANEL y no la pisa", async () => {
    // Se leyó como de Zerg, pero Jair la guardó antes de escribir: la condición no acierta y crear choca
    yaEsDeZerg();
    mockPrisma.credential.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.credential.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("duplicado", { code: "P2002", clientVersion: "7" }));
    const res = await poner();
    expect(res.status).toBe(409);
    expect(res.body.data).toEqual({ motivo: "PANEL" });
    expect(res.text).not.toContain("Secreta123");
    expect(mockPrisma.credential.upsert).not.toHaveBeenCalled();
    expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
  });

  it("si la clave choca al crear (P2002): 409 PANEL", async () => {
    mockPrisma.credential.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("duplicado", { code: "P2002", clientVersion: "7" }));
    const res = await poner();
    expect(res.status).toBe(409);
    expect(res.body.data).toEqual({ motivo: "PANEL" });
  });

  it.each([
    ["la clave", CUERPO, "Con%20Espacios"],
    ["sin datos", { ...CUERPO, datos: undefined }, "zerg-1"],
    ["datos vacíos", { ...CUERPO, datos: { contrasena: "  " } }, "zerg-1"],
    ["un dato demasiado largo", { ...CUERPO, datos: { contrasena: "Secreta123".repeat(31) } }, "zerg-1"],
    ["el título", { ...CUERPO, titulo: "a".repeat(81) }, "zerg-1"],
    ["sin usuario", { ...CUERPO, datos: { contrasena: "Secreta123" } }, "zerg-1"],
    ["sin contraseña", { ...CUERPO, datos: { usuario: "Secreta123" } }, "zerg-1"],
    ["usuario en blanco", { ...CUERPO, datos: { usuario: "  ", contrasena: "Secreta123" } }, "zerg-1"],
    ["usuario que no es texto", { ...CUERPO, datos: { usuario: 5, contrasena: "Secreta123" } }, "zerg-1"],
    ["contraseña que no es texto", { ...CUERPO, datos: { usuario: "a@x.com", contrasena: ["Secreta123"] } }, "zerg-1"],
    ["sin fecha", { ...CUERPO, venceEn: undefined }, "zerg-1"],
    ["una fecha rara", { ...CUERPO, venceEn: "mañana" }, "zerg-1"],
    ["sin vistos", { ...CUERPO, vistos: undefined }, "zerg-1"],
    ["vistos que no es lista", { ...CUERPO, vistos: "cred-panel" }, "zerg-1"],
    ["vistos con números", { ...CUERPO, vistos: [1] }, "zerg-1"],
  ])("400 si falla %s, antes de mirar la base y sin repetir la contraseña", async (_caso, cuerpo, clave) => {
    const res = await poner(cuerpo, clave);
    expect(res.status).toBe(400);
    expect(res.text).not.toContain("Secreta123");
    expect(mockPrisma.orderItem.findUnique).not.toHaveBeenCalled();
    noGuardo();
  });

  it("404 si el producto no existe", async () => {
    mockPrisma.orderItem.findUnique.mockResolvedValue(null);
    expect((await poner()).status).toBe(404);
    noGuardo();
  });

  it.each([
    ["sin pagar", { payments: [{ estado: "EN_REVISION" }] }],
    ["cancelado", { status: "CANCELADO" }],
  ])("en un pedido %s: 409 SIN_PAGAR y no guarda", async (_caso, pedido) => {
    // Aunque además haya uno del panel: primero se mira el pago
    mockPrisma.orderItem.findUnique.mockResolvedValue(producto([delPanel], pedido));
    const res = await poner();
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ success: false, message: expect.any(String), data: { motivo: "SIN_PAGAR" } });
    noGuardo();
  });

  it("si el panel puso uno que Zerg no vio, aunque sea borrador: 409 PANEL y no guarda", async () => {
    mockPrisma.orderItem.findUnique.mockResolvedValue(producto([delPanel]));
    const res = await poner();
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ success: false, message: expect.any(String), data: { motivo: "PANEL" } });
    expect(res.text).not.toContain("Secreta123");
    noGuardo();
  });

  it("si ya lo vio (es de la otra mitad del combo), guarda el suyo", async () => {
    mockPrisma.orderItem.findUnique.mockResolvedValue(producto([delPanel]));
    expect((await poner({ ...CUERPO, vistos: ["cred-panel"] })).status).toBe(200);
    expect(mockPrisma.credential.create).toHaveBeenCalledTimes(1);
  });

  it("no puede escribir encima de un acceso del panel aunque lo haya visto", async () => {
    mockPrisma.orderItem.findUnique.mockResolvedValue(producto([delPanel]));
    const res = await poner({ ...CUERPO, vistos: ["cred-panel"] }, "principal");
    expect(res.status).toBe(409);
    expect(res.body.data).toEqual({ motivo: "PANEL" });
    noGuardo();
  });
});

describe("POST /api/bot/orders/:id/completar", () => {
  // Un pedido que recuerda lo que se le cambia, como la base: cada updateMany solo acierta si se cumple su condición.
  let fila: { status: string; accesosAvisadosEn: Date | null; userId: string | null; payments: { estado: string }[]; publicados: (Date | null)[] };

  beforeEach(() => {
    fila = { status: "PENDIENTE", accesosAvisadosEn: null, userId: "user-1", payments: [{ estado: "PAGADO" }], publicados: [new Date()] };
    mockPrisma.order.findUnique.mockImplementation(async () => ({
      id: "ord-1",
      numeroOrden: "ORD-1",
      userId: fila.userId,
      status: fila.status,
      payments: fila.payments,
      items: [{ credentials: fila.publicados.map((publicadoEn) => ({ publicadoEn })) }],
    }));
    mockPrisma.order.updateMany.mockImplementation(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const cumple = Object.entries(where).every(([k, v]) => k === "id" || (fila as Record<string, unknown>)[k] === v);
      if (cumple) Object.assign(fila, data);
      return { count: cumple ? 1 : 0 };
    });
    mockPrisma.notification.create.mockResolvedValue({});
  });

  afterEach(() => {
    mockPrisma.order.findUnique.mockReset();
    mockPrisma.order.updateMany.mockReset().mockResolvedValue({ count: 1 });
  });

  it("completar pasa de Pendiente a Enviado y avisa una sola vez", async () => {
    const primera = await completar();
    expect(primera.status).toBe(200);
    expect(primera.body).toEqual({ success: true, data: { avisado: true } });
    expect((await completar()).body.data).toEqual({ avisado: false });
    expect(fila.status).toBe("ENVIADO");
    expect(fila.accesosAvisadosEn).toEqual(expect.any(Date));
    expect(mockPrisma.order.updateMany).toHaveBeenCalledWith({ where: { id: "ord-1", status: "PENDIENTE" }, data: { status: "ENVIADO" } });
    expect(mockPrisma.notification.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.notification.create).toHaveBeenCalledWith({
      data: {
        audiencia: "CLIENTE",
        userId: "user-1",
        tipo: "PEDIDO",
        titulo: "Tus accesos están listos",
        mensaje: 'Ya puedes ver los accesos de tu pedido ORD-1 en "Mis accesos".',
        href: "/account?tab=accesos",
        orderId: "ord-1",
      },
    });
  });

  it("si el panel ya había enviado una parte (Enviado), al completar igual avisa", async () => {
    fila.status = "ENVIADO";
    expect((await completar()).body.data).toEqual({ avisado: true });
    expect(mockPrisma.notification.create).toHaveBeenCalledTimes(1);
  });

  it("no baja a Enviado un pedido que Jair ya marcó Completado", async () => {
    fila.status = "COMPLETADO";
    expect((await completar()).status).toBe(200);
    expect(fila.status).toBe("COMPLETADO");
    expect(mockPrisma.order.update).not.toHaveBeenCalled();
  });

  it("404 si el pedido no existe", async () => {
    mockPrisma.order.findUnique.mockResolvedValue(null);
    expect((await completar()).status).toBe(404);
    expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ["sin pagar", "PENDIENTE", "PENDIENTE"],
    ["cancelado", "CANCELADO", "PAGADO"],
  ])("completar un pedido %s: 409 SIN_PAGAR y no toca nada", async (_caso, status, estado) => {
    fila.status = status;
    fila.payments = [{ estado }];
    const res = await completar();
    expect(res.status).toBe(409);
    expect(res.body.data).toEqual({ motivo: "SIN_PAGAR" });
    expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.notification.create).not.toHaveBeenCalled();
  });

  it("completar sin ningún acceso publicado: 400", async () => {
    fila.publicados = [null];
    expect((await completar()).status).toBe(400);
    expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.notification.create).not.toHaveBeenCalled();
  });

  it("si el aviso falla, suelta el candado y el siguiente intento sí avisa", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.notification.create.mockRejectedValueOnce(new Error("sin base"));
    expect((await completar()).status).toBe(500);
    expect(fila.accesosAvisadosEn).toBeNull();
    expect((await completar()).body.data).toEqual({ avisado: true });
    expect(mockPrisma.notification.create).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });

  it("un pedido sin cuenta en la tienda no recibe aviso y lo dice", async () => {
    fila.userId = null;
    expect((await completar()).body.data).toEqual({ avisado: false });
    expect(fila.accesosAvisadosEn).toEqual(expect.any(Date));
    expect(mockPrisma.notification.create).not.toHaveBeenCalled();
  });

  it("si tampoco se puede soltar el candado, sale el error del aviso y se registra sin datos", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const original = new Error("fallo del aviso");
    mockPrisma.notification.create.mockRejectedValueOnce(original);
    mockPrisma.order.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 })
      .mockRejectedValueOnce(new Error("detalle de la base"));
    expect((await completar()).status).toBe(500);
    expect(log).toHaveBeenCalledWith("Unhandled error:", original);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("No se pudo soltar"));
    expect(inspect(log.mock.calls)).not.toContain("detalle de la base");
    log.mockRestore();
  });

  it("cuando el panel envía todos los productos, completar ya no avisa otra vez", async () => {
    const delPedido = mockPrisma.order.findUnique.getMockImplementation()!;
    const plan = { nombre: "1 mes", duracion: "30 días", product: { nombre: "Netflix" } };
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: "ord-1",
      numeroOrden: "ORD-1",
      nombreCliente: "Ana Pérez",
      status: "PENDIENTE",
      userId: "user-1",
      items: [{ plan, credentials: [acceso()] }],
    });
    mockPrisma.order.findUnique.mockImplementation(delPedido);

    await credentialService.send("ord-1", ["WEB"]);
    expect(fila.accesosAvisadosEn).toEqual(expect.any(Date));
    expect((await completar()).body.data).toEqual({ avisado: false });
    expect(mockPrisma.notification.create).toHaveBeenCalledTimes(1);
  });
});

describe("un combo mitad del panel y mitad de Zerg", () => {
  type Acceso = Record<string, unknown> & { id: string; clave: string; origen: string; publicadoEn: Date | null };
  let pedido: { status: string; accesosAvisadosEn: Date | null };
  let accesos: Acceso[];

  beforeEach(() => {
    pedido = { status: "PENDIENTE", accesosAvisadosEn: null };
    accesos = [acceso({ publicadoEn: null }) as unknown as Acceso];
    const base = () => ({ id: "ord-1", numeroOrden: "ORD-1", nombreCliente: "Ana Pérez", userId: "user-1", status: pedido.status, payments: [{ estado: "PAGADO" }] });
    mockPrisma.order.findUnique.mockImplementation(async () => ({
      ...base(),
      items: [{ plan: { nombre: "1 mes", product: { nombre: "Combo" } }, credentials: accesos }],
    }));
    mockPrisma.orderItem.findUnique.mockImplementation(async () => ({ orderId: "ord-1", order: base(), credentials: accesos }));
    mockPrisma.order.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => Object.assign(pedido, data));
    mockPrisma.order.updateMany.mockImplementation(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      const cumple = Object.entries(where).every(([k, v]) => k === "id" || (pedido as Record<string, unknown>)[k] === v);
      if (cumple) Object.assign(pedido, data);
      return { count: cumple ? 1 : 0 };
    });
    mockPrisma.credential.updateMany.mockImplementation(async ({ where, data }: { where: { id?: { in: string[] }; clave?: string; origen?: string }; data: object }) => {
      const filas = accesos.filter((a) => (where.id ? where.id.in.includes(a.id) : a.clave === where.clave && a.origen === where.origen));
      filas.forEach((a) => Object.assign(a, data));
      return { count: filas.length };
    });
    mockPrisma.credential.create.mockImplementation(async ({ data }: { data: Acceso }) => {
      const fila = { ...data, id: "cred-z" };
      accesos.push(fila);
      return fila;
    });
    mockPrisma.notification.create.mockResolvedValue({});
  });

  afterEach(() => {
    mockPrisma.order.findUnique.mockReset();
    mockPrisma.order.update.mockReset();
    mockPrisma.order.updateMany.mockReset().mockResolvedValue({ count: 1 });
    mockPrisma.orderItem.findUnique.mockReset();
    mockPrisma.credential.updateMany.mockReset().mockResolvedValue({ count: 1 });
    mockPrisma.credential.create.mockReset();
  });

  it("el panel envía una mitad, Zerg pone la otra y completar avisa una sola vez", async () => {
    await credentialService.send("ord-1", ["WEB"]);
    expect(pedido.accesosAvisadosEn).toEqual(expect.any(Date));
    mockPrisma.notification.create.mockClear();

    expect((await poner({ ...CUERPO, vistos: ["cred-1"] })).status).toBe(200);
    expect(pedido.accesosAvisadosEn).toBeNull();
    expect((await completar()).body.data).toEqual({ avisado: true });
    // Zerg repite todo (reintento): el mismo acceso, sin segundo aviso
    expect((await poner({ ...CUERPO, vistos: ["cred-1"] })).status).toBe(200);
    expect((await completar()).body.data).toEqual({ avisado: false });
    expect(accesos).toHaveLength(2);
    expect(mockPrisma.notification.create).toHaveBeenCalledTimes(1);
  });
});

describe("un JSON mal escrito", () => {
  it("es un 400 y ni la respuesta ni el registro llevan el cuerpo", async () => {
    const logs = (["log", "warn", "error"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const res = await request(app)
      .put("/api/bot/items/item-1/accesos/zerg-1")
      .set("x-api-key", CLAVE)
      .set("Content-Type", "application/json")
      .send('{"datos":{"contrasena":"Secreta123"');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: expect.any(String) });
    expect(res.text).not.toContain("Secreta123");
    expect(inspect(logs.map((l) => l.mock.calls), { depth: 8 })).not.toContain("Secreta123");
    logs.forEach((l) => l.mockRestore());
  });
});

describe("/api/bot no toca pagos", () => {
  const archivo = "prueba-bot-rutas.png";

  afterEach(async () => {
    await unlink(path.join(PROOFS_DIR, archivo)).catch(() => {});
  });

  it("ninguna ruta de /api/bot cambia un pago", async () => {
    const rutas = botRoutes.stack.flatMap((capa) => (capa.route ? [{ ruta: capa.route.path, metodos: Object.keys((capa.route as unknown as { methods: object }).methods) }] : []));
    // Lo único que no es una ruta es la comprobación de la clave: no hay routers colgados por debajo
    expect(botRoutes.stack.length - rutas.length).toBe(1);
    const firmas = rutas.flatMap(({ ruta, metodos }) => metodos.map((m) => `${m} ${ruta}`));
    expect(firmas.filter((f) => f.includes("/payments"))).toEqual(["get /payments/:id/proof"]);

    // Datos con los que cada ruta llega hasta el final
    await writeFile(path.join(PROOFS_DIR, archivo), "imagen-inventada");
    mockPrisma.payment.findUnique.mockResolvedValue({ comprobante: archivo });
    mockPrisma.orderItem.findUnique.mockResolvedValueOnce(producto());
    mockPrisma.credential.create.mockResolvedValueOnce({ id: "cred-z" });
    mockPrisma.order.findUnique.mockResolvedValueOnce({ ...orden(), items: [{ credentials: [acceso()] }] });
    mockPrisma.credential.updateMany.mockResolvedValueOnce({ count: 0 });
    for (const { ruta, metodos } of rutas) {
      for (const metodo of metodos) {
        const url = `/api/bot${String(ruta).replace(/:\w+/g, "x-1")}`;
        const res = await request(app)[metodo as "get" | "put" | "post"](url).set("x-api-key", CLAVE).send(CUERPO);
        expect(res.status, `${metodo} ${String(ruta)}`).toBe(200);
      }
    }
    expect(mockPrisma.payment.create).not.toHaveBeenCalled();
    expect(mockPrisma.payment.update).not.toHaveBeenCalled();
    expect(mockPrisma.payment.updateMany).not.toHaveBeenCalled();
  });
});
