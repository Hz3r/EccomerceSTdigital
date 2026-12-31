import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import * as articles from "../article.service.js";

const body = { titulo: "Qué ver esta semana", resumen: "Seis estrenos para el fin de semana.", categoria: "Estrenos", cuerpo: "Primer párrafo.\n\n## Para maratonear\nSegundo párrafo." };

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.article.findUnique.mockResolvedValue(null);
  mockPrisma.article.create.mockImplementation(async ({ data }: { data: unknown }) => data);
  mockPrisma.article.update.mockImplementation(async ({ data }: { data: unknown }) => data);
});

describe("novedades", () => {
  it("la dirección sale del título, sin tildes ni signos", async () => {
    expect(articles.slugify("¿Qué ver? Guía rápida: 5 títulos")).toBe("que-ver-guia-rapida-5-titulos");
    const created = await articles.adminCreate(body);
    expect(created).toMatchObject({ slug: "que-ver-esta-semana", categoria: "Estrenos", isPublicado: true, productId: null });
  });

  it("no acepta dos artículos con la misma dirección ni temas inventados", async () => {
    mockPrisma.article.findUnique.mockResolvedValue({ id: "otro" });
    await expect(articles.adminCreate(body)).rejects.toThrow("Ya hay un artículo con esa dirección");
    await expect(articles.adminCreate({ ...body, categoria: "Política" })).rejects.toThrow("Elige un tema");
    await expect(articles.adminCreate({ ...body, cuerpo: "  \n " })).rejects.toThrow("Escribe el texto");
  });

  it("editar el título no cambia la dirección ya compartida", async () => {
    mockPrisma.article.findUnique.mockResolvedValue({ slug: "que-ver-esta-semana" });
    const saved = await articles.adminUpdate("a1", { ...body, titulo: "Otro título distinto" });
    expect(saved).toMatchObject({ slug: "que-ver-esta-semana", titulo: "Otro título distinto" });
  });

  it("la tienda recibe párrafos, minutos de lectura y no enlaza servicios apagados", async () => {
    mockPrisma.article.findMany.mockResolvedValue([
      { id: "a1", slug: "uno", ...body, productId: "p1", isPublicado: true, publicadoEn: new Date("2027-01-10T00:00:00Z"), product: { id: "p1", isActivo: false } },
    ]);
    const [article] = await articles.published(new Date("2027-01-15T00:00:00Z"));
    expect(article.cuerpo).toEqual(["Primer párrafo.", "## Para maratonear", "Segundo párrafo."]);
    expect(article.minutos).toBe(1);
    expect(article.producto).toBeNull();
    expect(mockPrisma.article.findMany.mock.calls[0][0].where).toEqual({ isPublicado: true, publicadoEn: { lte: new Date("2027-01-15T00:00:00Z") } });
  });
});

describe("estrenos de la semana", () => {
  const item = { titulo: "Reino de Ceniza", tipo: "Serie", genero: "Fantasía", dia: "Domingo", nota: "Nuevo episodio", productId: "p1" };

  it("valida cada estreno y que el producto exista", async () => {
    await expect(articles.adminSetReleases([{ ...item, tipo: "Podcast" }])).rejects.toThrow("Estreno 1: elige el tipo");
    await expect(articles.adminSetReleases([{ ...item, productId: "" }])).rejects.toThrow("elige dónde se ve");
    mockPrisma.product.count.mockResolvedValue(0);
    await expect(articles.adminSetReleases([item])).rejects.toThrow("ya no existe");
    mockPrisma.product.count.mockResolvedValue(1);
    const saved = await articles.adminSetReleases([item]);
    expect(saved[0]).toMatchObject(item);
    expect(mockPrisma.siteSetting.upsert).toHaveBeenCalledTimes(1);
  });

  it("la portada solo muestra los de productos a la venta", async () => {
    mockPrisma.siteSetting.findUnique.mockResolvedValue({ value: { items: [{ id: "r1", ...item }, { id: "r2", ...item, productId: "apagado" }] } });
    mockPrisma.product.findMany.mockResolvedValue([{ id: "p1", nombre: "Max" }]);
    const list = await articles.releases();
    expect(list.map((r) => r.id)).toEqual(["r1"]);
  });
});
