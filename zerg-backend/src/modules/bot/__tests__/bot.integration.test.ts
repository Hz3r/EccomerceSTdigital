import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { unlink, writeFile } from "fs/promises";
import path from "path";
import request from "supertest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import { encrypt } from "../../../utils/crypto.js";
import { PROOFS_DIR } from "../../../config/paths.js";
import app from "../../../app.js";
import { pedidoPagado } from "../bot.service.js";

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

describe("/api/bot no toca pagos", () => {
  it("ninguna ruta de /api/bot cambia un pago", async () => {
    for (const [metodo, ruta] of [
      ["post", "/payments/pay-1/review"],
      ["post", "/payments/pay-1/confirm"],
      ["patch", "/payments/pay-1"],
    ] as const) {
      expect((await request(app)[metodo](`/api/bot${ruta}`).set("x-api-key", CLAVE)).status).toBe(404);
    }
    expect(mockPrisma.payment.update).not.toHaveBeenCalled();
  });
});
