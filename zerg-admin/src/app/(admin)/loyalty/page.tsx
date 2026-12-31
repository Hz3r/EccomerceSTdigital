"use client";

import * as React from "react";
import { Loader2, Minus, Plus, Trash2 } from "lucide-react";
import api from "@/lib/axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, PageIntro, SaveBar, Section, TagsInput, TextField, Toggle } from "@/components/cms/form";
import { toast } from "@/components/feedback";
import { ProgramExtras, type ExtraRules } from "@/components/loyalty/program-extras";

// Programa de puntos: reglas (niveles, canje, bonos) y ajustes manuales del saldo de un cliente.

interface Level {
  clave: string;
  nombre: string;
  gastoMinimo: number;
  puntosPorSol: number;
  bono?: number;
  beneficios: string[];
}

interface Rules {
  activo: boolean;
  nombreMoneda: string;
  puntosPorSolDescuento: number;
  canjeMinimo: number;
  canjeMaxPorcentaje: number;
  mesesVencimiento: number;
  bonos: { primeraCompra: number; resena: number; whatsapp: number; referidor: number; referido: number };
  referidosMaxMes: number;
  renovacionBonoPct?: number;
  niveles: Level[];
}
// Además, los premios de check-in, canjes, referidos, ranking, insignias, antigüedad, juegos y sorteos
type AllRules = Rules & ExtraRules;

interface Customer {
  id: string;
  nombre: string;
  email: string;
  rol?: string;
  saldo?: number;
}

interface Movement {
  id: string;
  tipo: string;
  puntos: number;
  descripcion: string;
  creadoEn: string;
}

interface Summary {
  saldo: number;
  valor: number;
  gasto12Meses: number;
  nivel: Level;
  movimientos: Movement[];
}

const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;
const fmt = (n: number) => new Intl.NumberFormat("es-PE").format(n);

function NumberField({ id, label, hint, value, onChange, min = 0, step = 1 }: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  step?: number;
}) {
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
      />
    </Field>
  );
}

export default function LoyaltyPage() {
  const [saved, setSaved] = React.useState<AllRules | null>(null);
  const [draft, setDraft] = React.useState<AllRules | null>(null);
  const [loadError, setLoadError] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [savedAt, setSavedAt] = React.useState<Date | null>(null);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    api
      .get<{ data: AllRules }>("/loyalty/rules")
      .then((res) => {
        setSaved(res.data.data);
        setDraft(res.data.data);
      })
      .catch((err) => setLoadError(errorMessage(err, "No se pudieron cargar las reglas. ¿Está corriendo el backend con la última migración?")));
  }, []);

  if (loadError) return <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm">{loadError}</p>;
  if (!draft || !saved) {
    return (
      <div className="flex h-60 items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const set = (patch: Partial<AllRules>) => setDraft({ ...draft, ...patch });
  const setLevel = (index: number, patch: Partial<Level>) =>
    set({ niveles: draft.niveles.map((level, i) => (i === index ? { ...level, ...patch } : level)) });
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const base = draft.niveles[0]?.puntosPorSol ?? 0;
  const top = Math.max(...draft.niveles.map((l) => l.puntosPorSol), 0);
  const pct = (rate: number) => (draft.puntosPorSolDescuento > 0 ? ((rate / draft.puntosPorSolDescuento) * 100).toFixed(1) : "0");

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const res = await api.put<{ data: AllRules }>("/loyalty/rules", draft);
      setSaved(res.data.data);
      setDraft(res.data.data);
      setSavedAt(new Date());
    } catch (err) {
      setError(errorMessage(err, "No se pudieron guardar las reglas."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageIntro
        title="Puntos y niveles"
        description="Los clientes ganan puntos al recibir sus pedidos y los canjean como descuento. Aquí defines cuánto ganan, cuánto vale cada punto y los niveles."
        storePath="/recompensas"
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Programa" description="Reglas generales del canje.">
          <Toggle
            label="Programa activo"
            hint="Apagado: nadie gana ni canjea puntos y la tienda oculta el programa. Los saldos se conservan."
            checked={draft.activo}
            onChange={(activo) => set({ activo })}
          />
          <TextField id="coin" label="Nombre de los puntos" value={draft.nombreMoneda} onChange={(nombreMoneda) => set({ nombreMoneda })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              id="rate"
              label="Puntos que valen S/ 1"
              hint="Ej. 100 puntos = S/ 1 de descuento."
              min={1}
              value={draft.puntosPorSolDescuento}
              onChange={(puntosPorSolDescuento) => set({ puntosPorSolDescuento })}
            />
            <NumberField
              id="min"
              label="Mínimo para canjear"
              hint="Con menos puntos aún no se pueden usar."
              value={draft.canjeMinimo}
              onChange={(canjeMinimo) => set({ canjeMinimo })}
            />
            <NumberField
              id="max"
              label="Tope por pedido (%)"
              hint="Parte del pedido que se puede pagar con puntos."
              value={draft.canjeMaxPorcentaje}
              onChange={(canjeMaxPorcentaje) => set({ canjeMaxPorcentaje })}
            />
            <NumberField
              id="expiry"
              label="Vencen tras (meses sin comprar)"
              hint="0 = los puntos no vencen."
              value={draft.mesesVencimiento}
              onChange={(mesesVencimiento) => set({ mesesVencimiento })}
            />
          </div>
          <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
            Con estas reglas devuelves entre <b className="text-foreground">{pct(base)}%</b> y <b className="text-foreground">{pct(top)}%</b> de cada venta en
            puntos, según el nivel del cliente. Compáralo con tu margen antes de guardar.
          </p>
        </Section>

        <Section title="Bonos únicos" description="Puntos extra que se pagan una sola vez. 0 = sin bono.">
          <NumberField
            id="bonus-first"
            label="Primera compra"
            hint="Al entregarse el primer pedido del cliente."
            value={draft.bonos.primeraCompra}
            onChange={(primeraCompra) => set({ bonos: { ...draft.bonos, primeraCompra } })}
          />
          <NumberField
            id="bonus-review"
            label="Reseña publicada"
            hint="Una vez por producto comprado, cuando apruebas la reseña."
            value={draft.bonos.resena}
            onChange={(resena) => set({ bonos: { ...draft.bonos, resena } })}
          />
          <NumberField
            id="bonus-phone"
            label="WhatsApp verificado"
            hint="Solo aplica si la verificación de WhatsApp está activa."
            value={draft.bonos.whatsapp}
            onChange={(whatsapp) => set({ bonos: { ...draft.bonos, whatsapp } })}
          />
          <div className="grid gap-4 border-t pt-4 sm:grid-cols-3">
            <NumberField
              id="bonus-referrer"
              label="Referidos: quien invita"
              hint="Cuando su invitado recibe su primera compra."
              value={draft.bonos.referidor}
              onChange={(referidor) => set({ bonos: { ...draft.bonos, referidor } })}
            />
            <NumberField
              id="bonus-invitee"
              label="Referidos: el invitado"
              hint="Al recibir su primera compra."
              value={draft.bonos.referido}
              onChange={(referido) => set({ bonos: { ...draft.bonos, referido } })}
            />
            <NumberField
              id="referral-cap"
              label="Tope de referidos al mes"
              hint="Por cliente. 0 = sin límite."
              value={draft.referidosMaxMes}
              onChange={(referidosMaxMes) => set({ referidosMaxMes })}
            />
            <NumberField
              id="renewal-bonus"
              label="Bono por renovar a tiempo (%)"
              hint="Puntos extra al renovar una suscripción antes de que venza. 0 = sin bono."
              value={draft.renovacionBonoPct ?? 50}
              onChange={(renovacionBonoPct) => set({ renovacionBonoPct })}
            />
          </div>
        </Section>
      </div>

      <Section
        title="Niveles"
        description="Rangos de la temporada: dependen de lo que el cliente compra en el mes y se reinician el día 1. El primero siempre empieza en S/ 0."
        aside={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={draft.niveles.length >= 8}
            onClick={() => {
              const last = draft.niveles[draft.niveles.length - 1];
              set({
                niveles: [
                  ...draft.niveles,
                  { clave: `nivel-${Date.now()}`, nombre: "Nuevo nivel", gastoMinimo: (last?.gastoMinimo ?? 0) + 500, puntosPorSol: last?.puntosPorSol ?? 1, bono: 0, beneficios: [] },
                ],
              });
            }}
          >
            <Plus className="size-4" />
            Agregar nivel
          </Button>
        }
      >
        <div className="grid gap-4 lg:grid-cols-2">
          {draft.niveles.map((level, i) => (
            <div key={level.clave} className="space-y-3 rounded-xl border p-4">
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <TextField id={`level-name-${i}`} label={`Nivel ${i + 1}`} value={level.nombre} onChange={(nombre) => setLevel(i, { nombre })} />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Eliminar el nivel ${level.nombre}`}
                  disabled={draft.niveles.length <= 1}
                  onClick={() => set({ niveles: draft.niveles.filter((_, index) => index !== i) })}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <NumberField
                  id={`level-spend-${i}`}
                  label="Compras del mes (S/)"
                  value={i === 0 ? 0 : level.gastoMinimo}
                  onChange={(gastoMinimo) => setLevel(i, { gastoMinimo: i === 0 ? 0 : gastoMinimo })}
                />
                <NumberField
                  id={`level-rate-${i}`}
                  label="Puntos por cada sol"
                  hint={`Devuelve ${pct(level.puntosPorSol)}% de la compra.`}
                  step={0.5}
                  value={level.puntosPorSol}
                  onChange={(puntosPorSol) => setLevel(i, { puntosPorSol })}
                />
                {i > 0 && (
                  <NumberField
                    id={`level-bonus-${i}`}
                    label="Bono al alcanzarlo"
                    hint="Puntos, una vez por mes."
                    value={level.bono ?? 0}
                    onChange={(bono) => setLevel(i, { bono })}
                  />
                )}
              </div>
              <Field label="Beneficios (se muestran en la tienda)">
                <TagsInput value={level.beneficios} onChange={(beneficios) => setLevel(i, { beneficios })} placeholder="Ej. Soporte prioritario" />
              </Field>
            </div>
          ))}
        </div>
      </Section>

      <ProgramExtras draft={draft} set={set} />

      <CustomerPoints coin={saved.nombreMoneda} />

      <SaveBar dirty={dirty} saving={saving} savedAt={savedAt} error={error} onSave={save} onDiscard={() => setDraft(saved)} />
    </div>
  );
}

// Saldo de un cliente y ajuste manual (compensaciones, correcciones). Todo ajuste queda en su historial con el motivo.
function CustomerPoints({ coin }: { coin: string }) {
  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [query, setQuery] = React.useState("");
  const [selected, setSelected] = React.useState<Customer | null>(null);
  const [summary, setSummary] = React.useState<Summary | null>(null);
  const [points, setPoints] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    Promise.all([api.get<{ data: Customer[] }>("/users"), api.get<{ data: Customer[] }>("/loyalty/admin/users")])
      .then(([users, balances]) => {
        const saldo = new Map(balances.data.data.map((b) => [b.id, b.saldo ?? 0]));
        setCustomers(
          users.data.data
            .filter((u) => u.rol !== "ADMIN")
            .map((u) => ({ ...u, saldo: saldo.get(u.id) ?? 0 }))
            .sort((a, b) => (b.saldo ?? 0) - (a.saldo ?? 0))
        );
      })
      .catch(() => toast.error("No se pudo cargar la lista de clientes"));
  }, []);

  const open = async (customer: Customer) => {
    setSelected(customer);
    setSummary(null);
    setPoints("");
    setReason("");
    try {
      const res = await api.get<{ data: Summary }>(`/loyalty/admin/users/${customer.id}`);
      setSummary(res.data.data);
    } catch (err) {
      toast.error(errorMessage(err, "No se pudo leer el saldo"));
    }
  };

  const adjust = async (sign: 1 | -1) => {
    if (!selected) return;
    const amount = Math.abs(Math.round(Number(points)));
    if (!amount) return toast.error("Escribe cuántos puntos");
    if (reason.trim().length < 3) return toast.error("Escribe el motivo del ajuste");
    setBusy(true);
    try {
      const res = await api.post<{ data: Summary }>(`/loyalty/admin/users/${selected.id}/adjust`, { puntos: sign * amount, motivo: reason.trim() });
      setSummary(res.data.data);
      setCustomers((list) => list.map((c) => (c.id === selected.id ? { ...c, saldo: res.data.data.saldo } : c)));
      setPoints("");
      setReason("");
      toast.success(sign > 0 ? `Sumaste ${fmt(amount)} ${coin}` : `Restaste ${fmt(amount)} ${coin}`);
    } catch (err) {
      toast.error(errorMessage(err, "No se pudo aplicar el ajuste"));
    } finally {
      setBusy(false);
    }
  };

  const q = query.trim().toLowerCase();
  const shown = (q ? customers.filter((c) => c.nombre.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)) : customers).slice(0, 30);

  return (
    <Section title="Saldo de los clientes" description="Busca un cliente para ver su historial o sumarle y restarle puntos a mano.">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <Input aria-label="Buscar cliente" placeholder="Buscar por nombre o correo" value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="max-h-96 divide-y overflow-y-auto rounded-xl border text-sm">
            {shown.length === 0 && <li className="px-3 py-6 text-center text-muted-foreground">Sin clientes que coincidan.</li>}
            {shown.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => open(c)}
                  aria-pressed={selected?.id === c.id}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-muted/60 ${selected?.id === c.id ? "bg-muted" : ""}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{c.nombre}</span>
                    <span className="block truncate text-xs text-muted-foreground">{c.email}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{fmt(c.saldo ?? 0)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          {!selected ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Elige un cliente de la lista.</p>
          ) : !summary ? (
            <div className="flex h-40 items-center justify-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-muted/50 p-4">
                <p className="font-semibold">{selected.nombre}</p>
                <p className="mt-1 text-3xl font-black tracking-tight tabular-nums">
                  {fmt(summary.saldo)} <span className="text-sm font-semibold text-muted-foreground">{coin}</span>
                </p>
                <p className="text-sm text-muted-foreground">
                  Rango {summary.nivel.nombre} · S/ {summary.gasto12Meses.toFixed(2)} este mes · equivale a S/ {summary.valor.toFixed(2)}
                </p>
              </div>

              <div className="space-y-3 rounded-xl border p-4">
                <p className="text-sm font-semibold">Ajuste manual</p>
                <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
                  <Input aria-label="Puntos" type="number" min={1} placeholder="Puntos" value={points} onChange={(e) => setPoints(e.target.value)} />
                  <Input aria-label="Motivo" placeholder="Motivo (lo verá el cliente)" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
                </div>
                <div className="flex gap-2">
                  <Button type="button" disabled={busy} onClick={() => adjust(1)}>
                    <Plus className="size-4" />
                    Sumar
                  </Button>
                  <Button type="button" variant="outline" disabled={busy} onClick={() => adjust(-1)}>
                    <Minus className="size-4" />
                    Restar
                  </Button>
                </div>
              </div>

              <ul className="max-h-60 divide-y overflow-y-auto rounded-xl border text-sm">
                {summary.movimientos.length === 0 && <li className="px-3 py-6 text-center text-muted-foreground">Sin movimientos.</li>}
                {summary.movimientos.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate">{m.descripcion}</span>
                      <span className="block text-xs text-muted-foreground">{new Date(m.creadoEn).toLocaleDateString("es-PE")}</span>
                    </span>
                    <span className={`shrink-0 font-semibold tabular-nums ${m.puntos > 0 ? "text-primary" : "text-muted-foreground"}`}>
                      {m.puntos > 0 ? "+" : "−"}
                      {fmt(Math.abs(m.puntos))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
