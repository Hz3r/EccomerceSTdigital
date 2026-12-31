"use client"

import * as React from "react"
import { Loader2, PencilIcon, PlusIcon, TicketPercent, TrashIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { confirmAction, toast } from "@/components/feedback"
import api from "@/lib/axios"
import { formatPrice } from "@/lib/format"
import { cn } from "@/lib/utils"

interface Coupon {
  id: string
  codigo: string
  titulo: string
  tipo: "MONTO" | "PORCENTAJE"
  valor: number
  tope?: number
  minimo: number
  venceEn: string | null
  dias: number
  maxUsos: number | null
  origen: string
  isActivo: boolean
  cliente: { nombre: string; email: string } | null
  guardados: number
  usos: number
  descontado: number
}

type Form = { codigo: string; titulo: string; tipo: "MONTO" | "PORCENTAJE"; valor: string; tope: string; minimo: string; venceEn: string; maxUsos: string; origen: string; isActivo: boolean }
const EMPTY: Form = { codigo: "", titulo: "", tipo: "MONTO", valor: "", tope: "", minimo: "0", venceEn: "", maxUsos: "", origen: "Promoción", isActivo: true }
// Las fechas de vencimiento son días de Perú, se abra el panel desde donde se abra
const date = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeZone: "America/Lima" })
const limaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" })
const message = (err: unknown, fallback: string) => (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback

const toForm = (c: Coupon): Form => ({
  codigo: c.codigo,
  titulo: c.titulo,
  tipo: c.tipo,
  valor: String(c.valor),
  tope: c.tope != null ? String(c.tope) : "",
  minimo: String(c.minimo),
  venceEn: c.venceEn ? limaDay.format(new Date(c.venceEn)) : "",
  maxUsos: c.maxUsos != null ? String(c.maxUsos) : "",
  origen: c.origen,
  isActivo: c.isActivo,
})

function status(c: Coupon) {
  if (!c.isActivo) return { label: "Apagado", className: "bg-muted text-muted-foreground" }
  if (c.venceEn && c.dias < 0) return { label: "Vencido", className: "bg-destructive/10 text-destructive" }
  if (c.maxUsos != null && c.usos >= c.maxUsos) return { label: "Agotado", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" }
  return { label: "Activo", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" }
}

export default function CouponsPage() {
  const [coupons, setCoupons] = React.useState<Coupon[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [editing, setEditing] = React.useState<Coupon | "new" | null>(null)
  const [form, setForm] = React.useState<Form>(EMPTY)
  const [error, setError] = React.useState("")
  const [saving, setSaving] = React.useState(false)

  const load = React.useCallback(
    () =>
      api
        .get("/coupons/admin")
        .then((res) => setCoupons(res.data.data))
        .catch(() => toast.error("No se pudieron cargar los cupones"))
        .finally(() => setIsLoading(false)),
    []
  )
  React.useEffect(() => {
    void load()
  }, [load])

  const open = (target: Coupon | "new") => {
    setForm(target === "new" ? EMPTY : toForm(target))
    setError("")
    setEditing(target)
  }
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError("")
    // El vencimiento es al final de ese día (hora de Perú)
    const body = { ...form, tope: form.tipo === "PORCENTAJE" ? form.tope : "", venceEn: form.venceEn ? `${form.venceEn}T23:59:59-05:00` : "" }
    try {
      if (editing === "new") await api.post("/coupons/admin", body)
      else if (editing) await api.put(`/coupons/admin/${editing.id}`, body)
      toast.success(editing === "new" ? "Cupón creado" : "Cupón guardado")
      setEditing(null)
      await load()
    } catch (err) {
      setError(message(err, "No se pudo guardar el cupón"))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (coupon: Coupon) => {
    const used = coupon.usos > 0 ? ` Los ${coupon.usos} pedidos que lo usaron conservan su descuento.` : ""
    if (!(await confirmAction({ title: `¿Borrar el cupón ${coupon.codigo}?`, description: `Dejará de funcionar y saldrá de "Mis cupones" de los clientes.${used}`, confirmText: "Borrar", destructive: true }))) return
    try {
      await api.delete(`/coupons/admin/${coupon.id}`)
      setCoupons((prev) => prev.filter((c) => c.id !== coupon.id))
      toast.success("Cupón borrado")
    } catch {
      toast.error("No se pudo borrar el cupón")
    }
  }

  const toggle = async (coupon: Coupon) => {
    setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? { ...c, isActivo: !c.isActivo } : c)))
    try {
      await api.put(`/coupons/admin/${coupon.id}`, { isActivo: !coupon.isActivo })
    } catch {
      setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? { ...c, isActivo: coupon.isActivo } : c)))
      toast.error("No se pudo cambiar el cupón")
    }
  }

  const totalOff = coupons.reduce((sum, c) => sum + c.descontado, 0)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Cupones</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Códigos de descuento para el carrito. Cada cliente usa un cupón una sola vez; un pedido cancelado lo libera.
          </p>
        </div>
        <div className="flex items-center gap-4">
          {coupons.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Descontado en total <b className="text-foreground">{formatPrice(totalOff)}</b>
            </p>
          )}
          <Button onClick={() => open("new")}>
            <PlusIcon className="size-4" />
            Nuevo cupón
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : coupons.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-10 text-center">
          <TicketPercent className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-semibold">Aún no hay cupones</p>
          <p className="mt-1 text-sm text-muted-foreground">Crea el primero para una campaña, un código de redes o un cliente.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Código</th>
                <th className="px-4 py-3 font-medium">Descuento</th>
                <th className="px-4 py-3 font-medium">Vence</th>
                <th className="px-4 py-3 font-medium">Usos</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {coupons.map((c) => {
                const st = status(c)
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <p className="font-mono font-bold">{c.codigo}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.titulo} · {c.origen}
                        {c.cliente ? ` · solo ${c.cliente.nombre}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{c.tipo === "MONTO" ? formatPrice(c.valor) : `${c.valor}%`}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.minimo > 0 ? `Mínimo ${formatPrice(c.minimo)}` : "Sin mínimo"}
                        {c.tope != null ? ` · tope ${formatPrice(c.tope)}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{c.venceEn ? date.format(new Date(c.venceEn)) : "No vence"}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">
                        {c.usos}
                        {c.maxUsos != null ? ` / ${c.maxUsos}` : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatPrice(c.descontado)} · {c.guardados} guardados
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggle(c)}
                        title={c.isActivo ? "Apagar el cupón" : "Encender el cupón"}
                        className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", st.className)}
                      >
                        {st.label}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" aria-label={`Editar ${c.codigo}`} onClick={() => open(c)}>
                          <PencilIcon className="size-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Borrar ${c.codigo}`} onClick={() => remove(c)}>
                          <TrashIcon className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(next) => !next && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Nuevo cupón" : "Editar cupón"}</DialogTitle>
            <DialogDescription>El cliente lo escribe en el carrito o lo guarda en Mis cupones.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="codigo">Código</Label>
                <Input id="codigo" required maxLength={40} className="font-mono uppercase" placeholder="NAVIDAD15" value={form.codigo} onChange={(e) => set("codigo", e.target.value.toUpperCase())} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="origen">Campaña u origen</Label>
                <Input id="origen" maxLength={60} placeholder="Campaña de Navidad" value={form.origen} onChange={(e) => set("origen", e.target.value)} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="titulo">Título (lo ve el cliente)</Label>
              <Input id="titulo" required maxLength={80} placeholder="15% de descuento" value={form.titulo} onChange={(e) => set("titulo", e.target.value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor="tipo">Descuenta</Label>
                <select id="tipo" className="h-9 rounded-md border bg-background px-3 text-sm" value={form.tipo} onChange={(e) => set("tipo", e.target.value as Form["tipo"])}>
                  <option value="MONTO">Un monto (S/)</option>
                  <option value="PORCENTAJE">Un porcentaje</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="valor">{form.tipo === "MONTO" ? "Monto (S/)" : "Porcentaje (%)"}</Label>
                <Input id="valor" required type="number" min={0.01} max={form.tipo === "PORCENTAJE" ? 100 : undefined} step="0.01" value={form.valor} onChange={(e) => set("valor", e.target.value)} />
              </div>
              {form.tipo === "PORCENTAJE" ? (
                <div className="grid gap-1.5">
                  <Label htmlFor="tope">Tope (S/, opcional)</Label>
                  <Input id="tope" type="number" min={0.01} step="0.01" value={form.tope} onChange={(e) => set("tope", e.target.value)} />
                </div>
              ) : (
                <div className="grid gap-1.5">
                  <Label htmlFor="minimo">Compra mínima (S/)</Label>
                  <Input id="minimo" type="number" min={0} step="0.01" value={form.minimo} onChange={(e) => set("minimo", e.target.value)} />
                </div>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              {form.tipo === "PORCENTAJE" && (
                <div className="grid gap-1.5">
                  <Label htmlFor="minimo">Compra mínima (S/)</Label>
                  <Input id="minimo" type="number" min={0} step="0.01" value={form.minimo} onChange={(e) => set("minimo", e.target.value)} />
                </div>
              )}
              <div className="grid gap-1.5">
                <Label htmlFor="venceEn">Vence (opcional)</Label>
                <Input id="venceEn" type="date" value={form.venceEn} onChange={(e) => set("venceEn", e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="maxUsos">Usos en total (opcional)</Label>
                <Input id="maxUsos" type="number" min={1} step={1} placeholder="Sin límite" value={form.maxUsos} onChange={(e) => set("maxUsos", e.target.value)} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={form.isActivo} onChange={(e) => set("isActivo", e.target.checked)} />
              Activo (los clientes pueden usarlo)
            </label>
            {error && (
              <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="size-4 animate-spin" />}
                {editing === "new" ? "Crear cupón" : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
