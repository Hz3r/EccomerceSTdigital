"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Field, Section } from "@/components/cms/form";
import { cn } from "@/lib/utils";

// Premios del programa que no son niveles ni bonos: check-in, canjes, referidos, ranking,
// insignias, antigüedad, juegos y sorteos. Se editan los valores; las listas mantienen su tamaño.

export interface GamePrize {
  id: string;
  etiqueta: string;
  nombre: string;
  zcoins: number;
  cupon: number;
  peso: number;
}
export interface Game {
  clave: string;
  nombre: string;
  tipo: "ruleta" | "caja" | "raspa";
  detalle: string;
  costo: number;
  premios: GamePrize[];
  probabilidad?: number;
  consuelo?: number;
}
export interface ExtraRules {
  nombreMoneda: string;
  puntosPorSolDescuento: number;
  checkin?: number[];
  rachaMetas?: { dias: number; premio: number }[];
  canjesCupon?: { clave: string; nombre: string; costo: number; valor: number; minimo: number; dias: number }[];
  referidosMetas?: { amigos: number; premio: number }[];
  misiones?: Record<string, { meta: number; premio: number }>;
  rankingPremios?: number[];
  insignias?: Record<string, number>;
  antiguedad?: { meses: number; premio: number }[];
  juegos?: Game[];
  sorteos?: { clave: string; nombre: string; frecuencia: "diario" | "semanal"; costo: number; pozoBase: number; pozoPorcentaje: number }[];
}

const BADGES: [string, string][] = [
  ["primera", "Primera compra"],
  ["cinefilo", "Cinéfilo (3 de streaming)"],
  ["racha7", "Semana perfecta"],
  ["critico", "Crítico (3 reseñas)"],
  ["embajador", "Embajador (5 amigos)"],
  ["fiel", "Fiel 1 año"],
  ["coleccionista", "Coleccionista (5 premios)"],
  ["cima", "Cima de la temporada"],
];
const MISSIONS: [string, string, string][] = [
  ["checkin", "Check-in de la semana", "Días"],
  ["compra", "Recibir una compra", "Compras"],
  ["categorias", "Comprar en varias categorías", "Categorías"],
  ["resena", "Publicar una reseña", "Reseñas"],
  ["invita", "Invitar a un amigo que compre", "Amigos"],
];
const fmt = (n: number) => new Intl.NumberFormat("es-PE").format(Math.round(n));

function Num({ label, value, onChange, step = 1, min = 0 }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number }) {
  const id = React.useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs text-muted-foreground">
        {label}
      </label>
      <Input id={id} type="number" inputMode="decimal" min={min} step={step} value={Number.isFinite(value) ? value : 0} onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))} />
    </div>
  );
}

/** Lo que un juego devuelve en promedio, en puntos: la misma cuenta que hace el servidor. */
export function expectedPrize(game: Game, puntosPorSol: number) {
  const total = game.premios.reduce((sum, p) => sum + p.peso, 0) || 1;
  const average = game.premios.reduce((sum, p) => sum + (p.peso / total) * (p.zcoins + p.cupon * puntosPorSol), 0);
  if (game.tipo !== "raspa") return average;
  const win = (game.probabilidad ?? 0) / 100;
  return win * average + (1 - win) * (game.consuelo ?? 0);
}

export function ProgramExtras<T extends ExtraRules>({ draft, set }: { draft: T; set: (patch: Partial<ExtraRules>) => void }) {
  const coin = draft.nombreMoneda;
  const soles = (puntos: number) => (draft.puntosPorSolDescuento > 0 ? `S/ ${(puntos / draft.puntosPorSolDescuento).toFixed(2)}` : "S/ 0");
  const at = <V,>(list: V[], index: number, patch: Partial<V>) => list.map((item, i) => (i === index ? { ...item, ...patch } : item));

  const checkin = draft.checkin ?? [];
  const racha = draft.rachaMetas ?? [];
  const canjes = draft.canjesCupon ?? [];
  const metas = draft.referidosMetas ?? [];
  const ranking = draft.rankingPremios ?? [];
  const antiguedad = draft.antiguedad ?? [];
  const juegos = draft.juegos ?? [];
  const sorteos = draft.sorteos ?? [];

  const setGame = (index: number, patch: Partial<Game>) => set({ juegos: at(juegos, index, patch) });
  const setPrize = (g: number, p: number, patch: Partial<GamePrize>) => {
    const prize = { ...juegos[g].premios[p], ...patch };
    // El nombre que ve el cliente sale del valor: así nunca dice un premio distinto del que se paga
    if (prize.zcoins > 0) Object.assign(prize, { nombre: `${fmt(prize.zcoins)} ${coin}`, etiqueta: fmt(prize.zcoins) });
    else Object.assign(prize, { nombre: `Cupón de S/ ${prize.cupon}`, etiqueta: `S/ ${prize.cupon}` });
    setGame(g, { premios: at(juegos[g].premios, p, prize) });
  };

  return (
    <>
      <Section title="Check-in diario y racha" description={`${coin} por entrar cada día. La semana se repite; las metas de racha pagan un extra al llegar a esos días seguidos.`}>
        <div className="grid grid-cols-4 gap-3 sm:grid-cols-7">
          {checkin.map((value, i) => (
            <Num key={i} label={`Día ${i + 1}`} value={value} onChange={(v) => set({ checkin: checkin.map((c, j) => (j === i ? v : c)) })} />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Una semana completa da {fmt(checkin.reduce((a, b) => a + b, 0))} {coin} ({soles(checkin.reduce((a, b) => a + b, 0))} en descuento).
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {racha.map((meta, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border p-3">
              <Num label="Días seguidos" min={2} value={meta.dias} onChange={(dias) => set({ rachaMetas: at(racha, i, { dias }) })} />
              <Num label="Premio" value={meta.premio} onChange={(premio) => set({ rachaMetas: at(racha, i, { premio }) })} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Misiones de la semana" description={`De lunes a domingo. Cada misión paga una vez por semana al cumplirse. Con premio 0, la misión no se muestra.`}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {MISSIONS.map(([id, label, unit]) => {
            const m = draft.misiones?.[id] ?? { meta: 1, premio: 0 };
            const put = (patch: Partial<{ meta: number; premio: number }>) => set({ misiones: { ...(draft.misiones ?? {}), [id]: { ...m, ...patch } } });
            return (
              <div key={id} className="space-y-2 rounded-xl border p-3">
                <p className="text-sm font-semibold">{label}</p>
                <div className="grid grid-cols-2 gap-2">
                  <Num label={unit} min={1} value={m.meta} onChange={(meta) => put({ meta })} />
                  <Num label="Premio" value={m.premio} onChange={(premio) => put({ premio })} />
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Un cliente que cumpla todas gana {fmt(MISSIONS.reduce((sum, [id]) => sum + (draft.misiones?.[id]?.premio ?? 0), 0))} {coin} por semana ({soles(MISSIONS.reduce((sum, [id]) => sum + (draft.misiones?.[id]?.premio ?? 0), 0))}).
        </p>
      </Section>

      <Section title="Canje por cupones" description={`Cupones personales que el cliente compra con ${coin}. Hoy ${fmt(draft.puntosPorSolDescuento)} ${coin} equivalen a S/ 1 de descuento directo.`}>
        <div className="grid gap-3 lg:grid-cols-2">
          {canjes.map((c, i) => (
            <div key={c.clave} className="grid grid-cols-2 gap-2 rounded-xl border p-3 sm:grid-cols-4">
              <Num label="Valor del cupón (S/)" min={1} value={c.valor} onChange={(valor) => set({ canjesCupon: at(canjes, i, { valor, nombre: `Cupón S/ ${valor}` }) })} />
              <Num label={`Costo (${coin})`} min={1} value={c.costo} onChange={(costo) => set({ canjesCupon: at(canjes, i, { costo }) })} />
              <Num label="Compra mínima (S/)" value={c.minimo} onChange={(minimo) => set({ canjesCupon: at(canjes, i, { minimo }) })} />
              <Num label="Días de validez" min={1} value={c.dias} onChange={(dias) => set({ canjesCupon: at(canjes, i, { dias }) })} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Referidos: metas del mes" description="Premio extra para quien invita al llegar a ese número de amigos con su primera compra recibida en el mes.">
        <div className="grid gap-3 sm:grid-cols-3">
          {metas.map((meta, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border p-3">
              <Num label="Amigos" min={1} value={meta.amigos} onChange={(amigos) => set({ referidosMetas: at(metas, i, { amigos }) })} />
              <Num label="Premio" min={1} value={meta.premio} onChange={(premio) => set({ referidosMetas: at(metas, i, { premio }) })} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Ranking del mes" description={`${coin} para los tres primeros al cerrar cada mes. Cuesta ${fmt(ranking.reduce((a, b) => a + b, 0))} ${coin} al mes (${soles(ranking.reduce((a, b) => a + b, 0))}).`}>
        <div className="grid gap-3 sm:grid-cols-3">
          {ranking.map((value, i) => (
            <Num key={i} label={`${i + 1}.º puesto`} value={value} onChange={(v) => set({ rankingPremios: ranking.map((r, j) => (j === i ? v : r)) })} />
          ))}
        </div>
      </Section>

      <Section title="Insignias" description={`${coin} que da cada insignia la primera vez que el cliente la consigue. Con 0, la insignia se muestra sin premio.`}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {BADGES.map(([id, label]) => (
            <Num key={id} label={label} value={draft.insignias?.[id] ?? 0} onChange={(v) => set({ insignias: { ...(draft.insignias ?? {}), [id]: v } })} />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Un cliente que las consiga todas recibe {fmt(BADGES.reduce((sum, [id]) => sum + (draft.insignias?.[id] ?? 0), 0))} {coin}, una sola vez.
        </p>
      </Section>

      <Section title="Regalos por antigüedad" description="Se cuentan los meses desde la primera compra recibida. Cada vez se paga solo el hito más alto alcanzado: un cliente antiguo recibe uno, no todos los anteriores.">
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {antiguedad.map((hito, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border p-3">
              <Num label="Meses" min={1} value={hito.meses} onChange={(meses) => set({ antiguedad: at(antiguedad, i, { meses }) })} />
              <Num label="Regalo" value={hito.premio} onChange={(premio) => set({ antiguedad: at(antiguedad, i, { premio }) })} />
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Total para un cliente que cobre cada hito a su tiempo: {fmt(antiguedad.reduce((sum, h) => sum + h.premio, 0))} {coin} ({soles(antiguedad.reduce((sum, h) => sum + h.premio, 0))}).
        </p>
      </Section>

      <Section title="Juegos" description="Cada premio sale con la probabilidad de su peso. Un juego no se puede guardar si devuelve, en promedio, tanto o más de lo que cuesta.">
        <div className="grid gap-4 lg:grid-cols-2">
          {juegos.map((game, g) => {
            const expected = expectedPrize(game, draft.puntosPorSolDescuento);
            const back = game.costo > 0 ? (expected / game.costo) * 100 : 0;
            const total = game.premios.reduce((sum, p) => sum + p.peso, 0) || 1;
            return (
              <div key={game.clave} className="space-y-3 rounded-xl border p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold">{game.nombre}</p>
                  <p className={cn("text-xs font-semibold", back >= 100 ? "text-destructive" : back >= 90 ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
                    Devuelve {back.toFixed(0)}% ({fmt(expected)} de {fmt(game.costo)})
                  </p>
                </div>
                <div className={cn("grid gap-2", game.tipo === "raspa" ? "grid-cols-3" : "grid-cols-1 sm:grid-cols-[140px_1fr]")}>
                  <Num label={`Costo (${coin})`} min={1} value={game.costo} onChange={(costo) => setGame(g, { costo })} />
                  {game.tipo === "raspa" ? (
                    <>
                      <Num label="% de boletos ganadores" value={game.probabilidad ?? 0} onChange={(probabilidad) => setGame(g, { probabilidad })} />
                      <Num label="Consuelo" value={game.consuelo ?? 0} onChange={(consuelo) => setGame(g, { consuelo })} />
                    </>
                  ) : (
                    <Field label="Texto de la tarjeta">
                      <Input maxLength={40} value={game.detalle} onChange={(e) => setGame(g, { detalle: e.target.value })} />
                    </Field>
                  )}
                </div>
                {game.tipo === "raspa" && (
                  <Field label="Texto de la tarjeta">
                    <Input maxLength={40} value={game.detalle} onChange={(e) => setGame(g, { detalle: e.target.value })} />
                  </Field>
                )}
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="pb-1 font-medium">Premio</th>
                      <th className="pb-1 font-medium">Valor</th>
                      <th className="pb-1 font-medium">Peso</th>
                      <th className="pb-1 text-right font-medium">Sale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {game.premios.map((prize, p) => (
                      <tr key={prize.id}>
                        <td className="py-1 pr-2 text-muted-foreground">{prize.zcoins > 0 ? coin : "Cupón (S/)"}</td>
                        <td className="py-1 pr-2">
                          <Input
                            aria-label={`Valor del premio ${p + 1} de ${game.nombre}`}
                            type="number"
                            min={1}
                            className="h-8"
                            value={prize.zcoins > 0 ? prize.zcoins : prize.cupon}
                            onChange={(e) => {
                              const v = Math.max(1, Number(e.target.value) || 1);
                              setPrize(g, p, prize.zcoins > 0 ? { zcoins: Math.round(v) } : { cupon: v });
                            }}
                          />
                        </td>
                        <td className="py-1 pr-2">
                          <Input aria-label={`Peso del premio ${p + 1} de ${game.nombre}`} type="number" min={0.1} step={0.5} className="h-8" value={prize.peso} onChange={(e) => setPrize(g, p, { peso: Math.max(0.1, Number(e.target.value) || 0.1) })} />
                        </td>
                        <td className="py-1 text-right text-xs text-muted-foreground tabular-nums">{((prize.peso / total) * 100).toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Sorteos" description={`El premio es el pozo en ${coin}: lo que pone la tienda más un porcentaje de lo pagado en tickets. Sin tickets no hay sorteo.`}>
        <div className="grid gap-3 lg:grid-cols-2">
          {sorteos.map((raffle, i) => (
            <div key={raffle.clave} className="space-y-2 rounded-xl border p-3">
              <p className="text-sm font-semibold">
                {raffle.nombre} <span className="font-normal text-muted-foreground">· {raffle.frecuencia === "diario" ? "cada día, 9:00 p. m." : "domingos, 8:00 p. m."}</span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                <Num label="Ticket" min={1} value={raffle.costo} onChange={(costo) => set({ sorteos: at(sorteos, i, { costo }) })} />
                <Num label="Pone la tienda" value={raffle.pozoBase} onChange={(pozoBase) => set({ sorteos: at(sorteos, i, { pozoBase }) })} />
                <Num label="% de tickets al pozo" value={raffle.pozoPorcentaje} onChange={(pozoPorcentaje) => set({ sorteos: at(sorteos, i, { pozoPorcentaje: Math.min(100, pozoPorcentaje) }) })} />
              </div>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
