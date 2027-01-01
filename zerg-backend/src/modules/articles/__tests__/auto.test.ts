import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";

vi.mock("../../watch/watch.service.js", () => ({ weekPicks: vi.fn() }));
vi.mock("../../offers/offer.service.js", () => ({ activeOffers: vi.fn() }));
vi.mock("../../loyalty/community.service.js", () => ({ ranking: vi.fn() }));

import * as auto from "../auto.service.js";
import { weekPicks } from "../../watch/watch.service.js";
import { activeOffers } from "../../offers/offer.service.js";
import { ranking } from "../../loyalty/community.service.js";

const pick = (titulo: string, producto: string, etiqueta = "Nuevos capítulos") => ({ titulo, tipo: "Serie", genero: "Drama", anio: "2025", etiqueta, fuente: "tvmaze", product: { id: `p-${producto}`, nombre: producto } });
// Lunes 4 de enero de 2027, 10:00 en Lima
const NOW = Date.parse("2027-01-04T15:00:00Z");
let store: Record<string, unknown>;
let created: { slug: string; titulo: string; isPublicado: boolean; cuerpo: string; productId: string | null; categoria: string }[];

beforeEach(() => {
  store = {};
  created = [];
  mockPrisma.siteSetting.findUnique.mockImplementation(async ({ where }: { where: { key: string } }) => (store[where.key] ? { value: store[where.key] } : null));
  mockPrisma.siteSetting.upsert.mockImplementation(async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => (store[where.key] = JSON.parse(JSON.stringify(create.value))));
  mockPrisma.article.findUnique.mockImplementation(async ({ where }: { where: { slug: string } }) => (created.some((a) => a.slug === where.slug) ? { id: "x" } : null));
  mockPrisma.article.create.mockImplementation(async ({ data }: { data: (typeof created)[number] }) => (created.push(data), { id: `a-${created.length}`, ...data }));
  mockPrisma.product.findMany.mockResolvedValue([]);
  vi.mocked(weekPicks).mockResolvedValue([pick("The Twin", "Netflix Premium", "Estreno"), pick("Animal", "Netflix Premium", "Temporada 2"), pick("Dexter", "Paramount+")]);
  vi.mocked(activeOffers).mockResolvedValue([]);
  vi.mocked(ranking).mockResolvedValue({ cierre: new Date(), premios: [2000, 1000, 500], top: [], mio: null });
});

describe("redacción", () => {
  it("la semana agrupa por producto, enlaza el que más títulos tiene y acredita la fuente", () => {
    const d = auto.weekDraft([pick("The Twin", "Netflix Premium", "Estreno"), pick("Animal", "Netflix Premium", "Temporada 2"), pick("Dexter", "Paramount+")], "2027-01-04")!;
    expect(d).toMatchObject({ clave: "semana:2027-01-04", categoria: "Estrenos", productId: "p-Netflix Premium", titulo: "Qué ver esta semana: The Twin, Animal y más" });
    expect(d.cuerpo).toContain("del 4 de enero al 10 de enero");
    expect(d.cuerpo).toContain("## En Netflix Premium\nThe Twin (Serie, Drama, 2025) se estrena esta semana.\nAnimal (Serie, Drama, 2025) vuelve con su temporada 2.");
    expect(d.cuerpo).toContain("## En Paramount+\nDexter (Serie, Drama, 2025) tiene capítulos nuevos.");
    expect(d.cuerpo).toContain("TVmaze");
    expect(auto.weekDraft([pick("Sola", "Max")], "2027-01-04")).toBeNull();
  });
  it("un producto nuevo lista sus planes del más barato al más caro", () => {
    const d = auto.productDraft({ id: "p1", nombre: "Crunchyroll", descripcion: "Anime sin anuncios.", category: { nombre: "Streaming" }, plans: [{ duracion: "3 meses", precio: "35.90" }, { duracion: "1 mes", perfiles: "1 perfil", precio: "12.90" }] })!;
    expect(d).toMatchObject({ clave: "producto:p1", categoria: "Tienda", productId: "p1", resumen: "Nuevo en Streaming: Crunchyroll, desde S/ 12.90." });
    expect(d.cuerpo).toContain("Anime sin anuncios.\n## Planes y precios\n1 mes · 1 perfil: S/ 12.90.\n3 meses: S/ 35.90.");
    expect(auto.productDraft({ id: "p2", nombre: "Sin planes", descripcion: null, plans: [] })).toBeNull();
  });
  it("las ofertas dicen el precio, el normal, el descuento y cuándo terminan", () => {
    const offer = (nombre: string, precio: number, normal: number) => ({ precio, terminaEn: new Date("2027-01-08T20:00:00Z"), plan: { duracion: "1 mes", precio: normal, product: { id: `p-${nombre}`, nombre } } });
    const d = auto.offersDraft([offer("Spotify", 9.9, 12.9), offer("Netflix", 18, 24)], "2027-01-04")!;
    expect(d).toMatchObject({ clave: "ofertas:2027-01-04", categoria: "Ahorro", titulo: "Ofertas de la semana: hasta −25% en 2 planes", productId: "p-Netflix" });
    expect(d.cuerpo).toContain("Netflix, plan de 1 mes: S/ 18.00 en lugar de S/ 24.00 (−25%). Termina el 8 de enero.");
    expect(auto.offersDraft([], "2027-01-04")).toBeNull();
  });
  it("el ranking nombra el mes cerrado y los premios", () => {
    const d = auto.rankingDraft([{ posicion: 1, nombre: "Valeria T.", puntos: 1520 }, { posicion: 2, nombre: "Diego Q.", puntos: 900 }], [2000, 1000, 500], "Zcoins", "2026-12")!;
    expect(d).toMatchObject({ clave: "ranking:2026-12", titulo: "Ranking de diciembre de 2026: estos fueron los primeros puestos", productId: null });
    expect(d.cuerpo).toContain("1.º Valeria T., con 1,520 Zcoins. Premio: +2,000 Zcoins.");
    expect(auto.rankingDraft([], [2000], "Zcoins", "2026-12")).toBeNull();
  });
});

describe("generación", () => {
  it("apagado no crea nada", async () => {
    expect(await auto.generate(NOW)).toBe(0);
    expect(weekPicks).not.toHaveBeenCalled();
  });
  it("crea el borrador oculto una sola vez por semana, y no vuelve si se borra", async () => {
    await auto.adminUpdate({ semana: true }, NOW);
    expect(await auto.generate(NOW)).toBe(1);
    expect(created[0]).toMatchObject({ isPublicado: false, categoria: "Estrenos", slug: "que-ver-esta-semana-the-twin-animal-y-mas" });
    expect((await auto.adminState()).creados).toEqual(["a-1"]);
    created = [];
    expect(await auto.generate(NOW + 3 * 86_400_000)).toBe(0);
    // La semana siguiente, con los mismos títulos, la dirección no se repite
    created = [{ slug: "que-ver-esta-semana-the-twin-animal-y-mas", titulo: "", isPublicado: false, cuerpo: "", productId: null, categoria: "" }];
    expect(await auto.generate(NOW + 7 * 86_400_000)).toBe(1);
    expect(created[1]!.slug).toBe("que-ver-esta-semana-the-twin-animal-y-mas-2027-01-11");
  });
  it("solo redacta productos agregados después de encender la opción", async () => {
    await auto.adminUpdate({ producto: true }, NOW);
    expect((await auto.adminState()).productoDesde).toBe(new Date(NOW).toISOString());
    mockPrisma.product.findMany.mockResolvedValue([{ id: "p9", nombre: "Tidal", descripcion: null, category: { nombre: "Música" }, plans: [{ duracion: "1 mes", precio: "10.90" }] }]);
    expect(await auto.generate(NOW + 1000)).toBe(1);
    expect(mockPrisma.product.findMany.mock.calls.at(-1)![0].where.creadoEn.gte).toEqual(new Date(NOW));
    expect(created[0]).toMatchObject({ titulo: "Ya está disponible Tidal en la tienda", productId: "p9", isPublicado: false });
    expect(await auto.generate(NOW + 2000)).toBe(0);
  });
  it("sin datos suficientes no crea nada y lo reintenta después", async () => {
    await auto.adminUpdate({ semana: true, ofertas: true, ranking: true }, NOW);
    vi.mocked(weekPicks).mockResolvedValue([]);
    expect(await auto.generate(NOW)).toBe(0);
    vi.mocked(ranking).mockResolvedValue({ cierre: new Date(), premios: [2000], top: [{ posicion: 1, nombre: "Ana P.", puntos: 300, yo: false }], mio: null });
    expect(await auto.generate(NOW + 1000)).toBe(1);
    expect(created[0]!.titulo).toBe("Ranking de diciembre de 2026: estos fueron los primeros puestos");
  });
  it("rechaza valores que no son sí o no", async () => {
    await expect(auto.adminUpdate({ semana: "si" })).rejects.toThrow(/inválido/);
  });
});
