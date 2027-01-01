import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockPrisma } from "../../../test/mocks/prisma.mock.js";
import * as watch from "../watch.service.js";
import { clearCache, resetState } from "../tmdb.js";
import { resetState as resetTvmaze } from "../tvmaze.js";

const products = [
  { id: "p-netflix", nombre: "Netflix Premium", isActivo: true },
  { id: "p-combo", nombre: "Netflix + Disney", isActivo: true },
  { id: "p-disney", nombre: "Disney+ Premium", isActivo: true },
  { id: "p-max", nombre: "HBO Max", isActivo: true },
  { id: "p-prime", nombre: "Prime Video", isActivo: true },
  { id: "p-claude", nombre: "Claude Max", isActivo: true },
];
const provider = (id: number, nombre: string) => ({ id, nombre, logo: null });

// TMDB simulado: lo que responde cada ruta
const routes: Record<string, unknown> = {
  "/trending/all/week": { results: [
    { id: 1, media_type: "movie", title: "Dune", genre_ids: [878], release_date: "2026-03-01", vote_average: 8.24, poster_path: "/dune.jpg" },
    { id: 2, media_type: "person", name: "Alguien" },
    { id: 3, media_type: "tv", name: "Serie sin plataforma", genre_ids: [18], first_air_date: "2025-01-01" },
    { id: 4, media_type: "tv", name: "Serie de Apple", genre_ids: [18] },
  ] },
  "/genre/movie/list": { genres: [{ id: 878, name: "Ciencia ficción" }] },
  "/genre/tv/list": { genres: [{ id: 18, name: "Drama" }] },
  "/movie/1/watch/providers": { results: { PE: { link: "https://tmdb/dune", flatrate: [{ provider_id: 8, provider_name: "Netflix" }, { provider_id: 1796, provider_name: "Netflix Standard with Ads" }], rent: [{ provider_id: 2, provider_name: "Apple TV" }] }, US: { flatrate: [{ provider_id: 384, provider_name: "HBO Max" }] } } },
  "/tv/3/watch/providers": { results: {} },
  "/tv/4/watch/providers": { results: { PE: { flatrate: [{ provider_id: 350, provider_name: "Apple TV Plus" }] } } },
  "/search/multi": { results: [{ id: 1, media_type: "movie", title: "Dune", release_date: "2026-03-01", overview: "Arena.", poster_path: "/dune.jpg" }, { id: 9, media_type: "person", name: "Dune Actor" }, { id: 4, media_type: "tv", name: "Serie de Apple" }] },
};
// TVmaze simulado: capítulos por día
const show = (id: number, name: string, channel: [number, string] | null, weight: number) => ({ id, name, genres: ["Science-Fiction"], premiered: "2024-05-01", weight, rating: { average: 8.14 }, image: { medium: `https://static.tvmaze.com/${id}.jpg` }, webChannel: channel && { id: channel[0], name: channel[1] } });
let schedule: Record<string, unknown[]> = {};
let calls: string[] = [];
let fail = 0;

beforeEach(() => {
  process.env.TMDB_API_KEY = "clave-de-prueba";
  process.env.TMDB_REGION = "PE";
  calls = [];
  fail = 0;
  clearCache();
  resetState();
  resetTvmaze();
  schedule = {};
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = new URL(url);
    calls.push(u.pathname.replace("/3", "") + (u.searchParams.get("query") ? `?q=${u.searchParams.get("query")}` : ""));
    if (fail) return { ok: false, status: fail, json: async () => ({}) };
    if (u.pathname === "/schedule/web") return { ok: true, status: 200, json: async () => schedule[u.searchParams.get("date") ?? ""] ?? [] };
    return { ok: true, status: 200, json: async () => routes[u.pathname.replace("/3", "")] ?? { results: [] } };
  }));
  const store: Record<string, unknown> = {};
  mockPrisma.siteSetting.findUnique.mockImplementation(async ({ where }: { where: { key: string } }) => (store[where.key] ? { value: store[where.key] } : null));
  mockPrisma.siteSetting.upsert.mockImplementation(async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => (store[where.key] = create.value));
  mockPrisma.product.findMany.mockResolvedValue(products);
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.TMDB_API_KEY;
});

describe("plataforma → producto", () => {
  it("empareja por nombre, con sus variantes, y prefiere el producto más simple", () => {
    expect(watch.matchProduct(provider(8, "Netflix"), products, {})?.id).toBe("p-netflix");
    expect(watch.matchProduct(provider(337, "Disney Plus"), products, {})?.id).toBe("p-disney");
    expect(watch.matchProduct(provider(119, "Amazon Prime Video"), products, {})?.id).toBe("p-prime");
    expect(watch.matchProduct(provider(1899, "Max"), products, {})?.id).toBe("p-max");
    expect(watch.matchProduct(provider(1796, "Netflix Standard with Ads"), products, {})?.id).toBe("p-netflix");
  });
  it("no confunde una plataforma con un producto que solo contiene su nombre", () => {
    expect(watch.matchProduct(provider(1899, "Max"), [products[5]], {})).toBeNull();
    expect(watch.matchProduct(provider(350, "Apple TV Plus"), products, {})).toBeNull();
  });
  it("lo elegido en el panel manda, incluido 'ninguno'", () => {
    expect(watch.matchProduct(provider(8, "Netflix"), products, { "8": "p-combo" })?.id).toBe("p-combo");
    expect(watch.matchProduct(provider(8, "Netflix"), products, { "8": "none" })).toBeNull();
  });
});

describe("estrenos automáticos", () => {
  it("en modo manual no hay automáticos", async () => {
    expect(await watch.autoReleases()).toBeNull();
  });
  it("guarda la semana y muestra solo lo que se ve con un producto de la tienda", async () => {
    expect(await watch.refreshTrending()).toBe(3);
    await watch.adminUpdate({ modo: "auto" });
    const list = await watch.autoReleases();
    expect(list?.map((r) => [r.id, r.titulo, r.tipo, r.genero, r.dia, r.nota, r.product.id])).toEqual([["movie-1", "Dune", "Película", "Ciencia ficción", "Top 1", "2026 · ★ 8.2", "p-netflix"]]);
    expect(list?.[0].poster).toBe("https://image.tmdb.org/t/p/w342/dune.jpg");
  });
  it("un título oculto desaparece; si no queda ninguno se usan los manuales", async () => {
    await watch.refreshTrending();
    await watch.adminUpdate({ modo: "auto", ocultos: ["movie-1", "cualquier-cosa"] });
    expect((await watch.settings()).ocultos).toEqual(["movie-1"]);
    expect(await watch.autoReleases()).toBeNull();
  });
  it("si TMDB falla se conserva lo último guardado", async () => {
    await watch.refreshTrending();
    await watch.adminUpdate({ modo: "auto" });
    clearCache();
    fail = 500;
    await expect(watch.refreshTrending()).rejects.toThrow(/TMDB respondió 500/);
    expect(watch.status()).toMatchObject({ activo: false, error: "TMDB respondió 500" });
    expect((await watch.autoReleases())?.length).toBe(1);
  });
  it("no vuelve a pedir si lo guardado es de hoy", async () => {
    await watch.refreshTrending();
    const before = calls.length;
    expect(await watch.refreshIfStale()).toBe(0);
    expect(calls.length).toBe(before);
  });
});

describe("buscador", () => {
  it("dice dónde está cada título, lo venda la tienda o no", async () => {
    const r = await watch.search("  DUNE ");
    expect(r.map((t) => t.titulo)).toEqual(["Dune", "Serie de Apple"]);
    expect(r[0]).toMatchObject({ tipo: "Película", anio: "2026", alquiler: ["Apple TV"], enlace: "https://tmdb/dune" });
    // "Netflix" y "Netflix Standard with Ads" son una sola plataforma
    expect(r[0].plataformas.map((p) => [p.nombre, p.producto?.id])).toEqual([["Netflix", "p-netflix"]]);
    expect(r[1].plataformas.map((p) => [p.nombre, p.producto])).toEqual([["Apple TV+", null]]);
  });
  it("la misma búsqueda no vuelve a salir a TMDB", async () => {
    await watch.search("dune");
    const first = calls.length;
    await watch.search("Dune");
    expect(calls.length).toBe(first);
  });
  it("rechaza búsquedas vacías y el uso sin clave", async () => {
    await expect(watch.search("a")).rejects.toThrow(/2 letras/);
    delete process.env.TMDB_API_KEY;
    await expect(watch.search("dune")).rejects.toThrow(/no está disponible/);
    expect(watch.status()).toMatchObject({ configurado: false, activo: false });
  });
  it("la clave corta va como parámetro y nunca sale en el estado", async () => {
    await watch.search("dune");
    const url = String((fetch as unknown as { mock: { calls: string[][] } }).mock.calls[0][0]);
    expect(url).toContain("api_key=clave-de-prueba");
    expect(JSON.stringify(watch.status())).not.toContain("clave-de-prueba");
  });
  it("tras una caída, la tienda reintenta sola pasados 5 minutos", async () => {
    fail = 500;
    await expect(watch.search("dune")).rejects.toThrow();
    const before = calls.length;
    expect(watch.storeStatus().activo).toBe(false);
    expect(calls.length).toBe(before);
    fail = 0;
    watch.storeStatus(Date.now() + 6 * 60_000);
    await vi.waitFor(() => expect(watch.status().activo).toBe(true));
  });
});

describe("sin clave de TMDB: series de la semana con TVmaze", () => {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 24 * 3_600_000).toISOString().slice(0, 10);
  beforeEach(() => {
    delete process.env.TMDB_API_KEY;
    schedule = {
      [today]: [
        { season: 2, number: 4, _embedded: { show: show(1, "Serie de Netflix", [1, "Netflix"], 99) } },
        { season: 1, number: 1, _embedded: { show: show(2, "Estreno de Disney", [287, "Disney+"], 80) } },
        { season: 5, number: 2, _embedded: { show: show(3, "Serie china", [67, "Tencent QQ"], 100) } },
        { season: 1, number: 3, _embedded: { show: show(4, "Sin plataforma", null, 100) } },
      ],
      [yesterday]: [
        { season: 2, number: 3, _embedded: { show: show(1, "Serie de Netflix", [1, "Netflix"], 99) } },
        { season: 3, number: 1, _embedded: { show: show(5, "Vuelve en Max", [329, "HBO Max"], 70) } },
      ],
    };
  });

  it("el modo automático funciona sin clave y trae la semana al activarlo", async () => {
    expect(watch.source()).toBe("tvmaze");
    const state = await watch.adminUpdate({ modo: "auto" });
    expect(calls.filter((c) => c === "/schedule/web").length).toBe(7);
    expect(state).toMatchObject({ fuente: "tvmaze", modo: "auto", configurado: false, series: { activo: true } });
    const list = (await watch.autoReleases())!;
    // Solo lo que se vende, lo más visto primero; el estreno lleva un empujón pequeño
    expect(list.map((r) => [r.titulo, r.dia, r.product.id])).toEqual([
      ["Serie de Netflix", "Nuevos capítulos", "p-netflix"],
      ["Estreno de Disney", "Estreno", "p-disney"],
      ["Vuelve en Max", "Temporada 3", "p-max"],
    ]);
    expect(list[1]).toMatchObject({ tipo: "Serie", genero: "Ciencia ficción", nota: "2024 · ★ 8.1", fuente: "tvmaze", poster: "https://static.tvmaze.com/2.jpg" });
  });

  it("el panel puede ocultar una serie y enlazar una plataforma que no se empareja sola", async () => {
    const state = await watch.adminUpdate({ modo: "auto" });
    const tencent = state.proveedores.find((p) => p.nombre === "Tencent QQ")!;
    expect(tencent.automatico).toBeNull();
    await watch.adminUpdate({ ocultos: ["tvm-1"], mapa: { [String(tencent.id)]: "p-prime" } });
    expect((await watch.autoReleases())!.map((r) => r.titulo)).toEqual(["Serie china", "Estreno de Disney", "Vuelve en Max"]);
  });

  it("en manual no consulta a TVmaze, y si TVmaze cae queda lo último guardado", async () => {
    expect(await watch.refreshIfStale()).toBe(0);
    expect(calls).toEqual([]);
    await watch.adminUpdate({ modo: "auto" });
    fail = 500;
    await expect(watch.refreshTrending()).rejects.toThrow(/TVmaze respondió 500/);
    expect((await watch.autoReleases())!.length).toBe(3);
    expect((await watch.adminState()).series).toMatchObject({ activo: false, error: "TVmaze respondió 500" });
  });
});
