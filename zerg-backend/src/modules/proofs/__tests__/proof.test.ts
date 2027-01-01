import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import * as proofs from "../proof.service.js";
import { deleteFile } from "../../upload/upload.service.js";

vi.mock("../../upload/upload.service.js", () => ({ deleteFile: vi.fn().mockResolvedValue({}) }));

let store: Record<string, unknown>;
const img = (n: number) => `/api/uploads/general/pago-${n}.webp`;
const ok = (n: number, extra: object = {}) => ({ imagen: img(n), productId: "p1", fecha: "2026-12-30", ...extra });

beforeEach(() => {
  store = {};
  mockPrisma.siteSetting.findUnique.mockImplementation(async ({ where }: { where: { key: string } }) => (store[where.key] ? { value: store[where.key] } : null));
  mockPrisma.siteSetting.upsert.mockImplementation(async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => (store[where.key] = create.value));
  mockPrisma.product.count.mockResolvedValue(1);
  mockPrisma.product.findMany.mockResolvedValue([{ id: "p1", nombre: "Netflix Premium", slug: "netflix-premium", isActivo: true }]);
});

describe("pagos de clientes", () => {
  it("guarda en orden y la tienda recibe el nombre del producto", async () => {
    await proofs.adminSet([ok(1), { imagen: img(2), etiqueta: "  Pack <b>familiar</b> ", fecha: "2026-12-29" }]);
    expect(await proofs.published()).toEqual([
      { id: expect.any(String), imagen: img(1), titulo: "Netflix Premium", slug: "netflix-premium", fecha: "2026-12-30" },
      { id: expect.any(String), imagen: img(2), titulo: "Pack bfamiliar/b", slug: null, fecha: "2026-12-29" },
    ]);
  });
  it("un producto apagado conserva el nombre pero no enlaza", async () => {
    await proofs.adminSet([ok(1)]);
    mockPrisma.product.findMany.mockResolvedValue([{ id: "p1", nombre: "Netflix Premium", slug: "netflix-premium", isActivo: false }]);
    expect((await proofs.published())[0]).toMatchObject({ titulo: "Netflix Premium", slug: null });
  });
  it("solo acepta imágenes subidas por el panel", async () => {
    for (const imagen of ["https://otro.sitio/x.png", "/api/uploads/general/../../etc/passwd", "/api/uploads/avatars/a.png", "/api/uploads/general/x.svg", "javascript:alert(1)"]) {
      await expect(proofs.adminSet([ok(1, { imagen })])).rejects.toThrow(/sube la imagen desde el panel/);
    }
  });
  it("rechaza fechas inválidas o futuras, duplicados, enlaces y listas demasiado largas", async () => {
    await expect(proofs.adminSet([ok(1, { fecha: "ayer" })])).rejects.toThrow(/fecha del pago/);
    await expect(proofs.adminSet([ok(1, { fecha: "2999-01-01" })])).rejects.toThrow(/futura/);
    await expect(proofs.adminSet([ok(1), ok(1)])).rejects.toThrow(/ya está en la lista/);
    await expect(proofs.adminSet([{ imagen: img(1), fecha: "2026-12-30" }])).rejects.toThrow(/elige el producto/);
    await expect(proofs.adminSet([{ imagen: img(1), fecha: "2026-12-30", etiqueta: "mira www.otro.com" }])).rejects.toThrow(/enlaces/);
    await expect(proofs.adminSet(Array.from({ length: 41 }, (_, i) => ok(i)))).rejects.toThrow(/Como máximo 40/);
    await expect(proofs.adminSet("x")).rejects.toThrow(/lista/);
    mockPrisma.product.count.mockResolvedValue(0);
    await expect(proofs.adminSet([ok(1)])).rejects.toThrow(/ya no existe/);
  });
  it("al retirar un comprobante se borra su archivo, y solo el suyo", async () => {
    await proofs.adminSet([ok(1), ok(2)]);
    vi.mocked(deleteFile).mockClear();
    await proofs.adminSet([ok(2)]);
    expect(vi.mocked(deleteFile).mock.calls).toEqual([["general", "pago-1.webp"]]);
  });
  it("sin comprobantes la tienda recibe una lista vacía", async () => {
    expect(await proofs.published()).toEqual([]);
  });
});
