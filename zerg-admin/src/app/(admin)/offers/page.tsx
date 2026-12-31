"use client"

import * as React from "react"
import { Layers, Loader2, PencilIcon, PlusIcon, TrashIcon, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { confirmAction, toast } from "@/components/feedback"
import api from "@/lib/axios"
import { formatPrice } from "@/lib/format"
import { cn } from "@/lib/utils"

interface PlanOption {
  id: string
  nombre: string
  duracion: string
  precio: number | string
  isActivo: boolean
  product: { id: string; nombre: string } | null
}
interface Offer {
  id: string
  planId: string
  precio: number
  iniciaEn: string
  terminaEn: string
  unidades: number
  destacada: boolean
  titulo: string | null
  motivo: string | null
  isActivo: boolean
  vendidas: number
  estado: "vigente" | "programada" | "terminada" | "agotada" | "apagada"
  plan: { nombre: string; duracion: string; precio: number; product: { nombre: string } | null }
}
interface Pack {
  id: string
  nombre: string
  descripcion: string
  etiqueta: string | null
  precio: number
  isActivo: boolean
  items: { planId: string; plan: { nombre: string; duracion: string; precio: number; product: { nombre: string } | null } }[]
}

type OfferForm = { planId: string; precio: string; iniciaEn: string; terminaEn: string; unidades: string; destacada: boolean; titulo: string; motivo: string; isActivo: boolean }
type PackForm = { nombre: string; descripcion: string; etiqueta: string; precio: string; planIds: string[]; isActivo: boolean }

const ESTADO: Record<Offer["estado"], { label: string; className: string }> = {
  vigente: { label: "Vigente", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  programada: { label: "Programada", className: "bg-sky-500/15 text-sky-700 dark:text-sky-400" },
  agotada: { label: "Agotada", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  terminada: { label: "Terminada", className: "bg-muted text-muted-foreground" },
  apagada: { label: "Apagada", className: "bg-muted text-muted-foreground" },
}

// Las fechas se escriben y se muestran en hora de Perú, se abra el panel desde donde se abra
const when = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima" })
const limaInput = (iso: string | Date) => new Date(new Date(iso).getTime() - 5 * 3_600_000).toISOString().slice(0, 16)
const fromLimaInput = (value: string) => (value ? `${value}:00-05:00` : "")
const message = (err: unknown, fallback: string) => (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback
const planLabel = (p: { nombre: string; duracion: string; product: { nombre: string } | null }) => `${p.product?.nombre ?? p.nombre} · ${p.duracion}`

const emptyOffer = (): OfferForm => ({ planId: "", precio: "", iniciaEn: limaInput(new Date()), terminaEn: limaInput(new Date(Date.now() + 24 * 3_600_000)), unidades: "50", destacada: false, titulo: "", motivo: "", isActivo: true })
const EMPTY_PACK: PackForm = { nombre: "", descripcion: "", etiqueta: "", precio: "", planIds: [], isActivo: true }

function ErrorNote({ error }: { error: string }) {
  if (!error) return null
  return (
    <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
      {error}
    </p>
  )
}

export default function OffersPage() {
  const [offers, setOffers] = React.useState<Offer[]>([])
  const [packs, setPacks] = React.useState<Pack[]>([])
  const [plans, setPlans] = React.useState<PlanOption[]>([])
  const [code, setCode] = React.useState("")
  const [savedCode, setSavedCode] = React.useState("")
  const [isLoading, setIsLoading] = React.useState(true)
  const [offerEditing, setOfferEditing] = React.useState<Offer | "new" | null>(null)
  const [offerForm, setOfferForm] = React.useState<OfferForm>(emptyOffer)
  const [packEditing, setPackEditing] = React.useState<Pack | "new" | null>(null)
  const [packForm, setPackForm] = React.useState<PackForm>(EMPTY_PACK)
  const [error, setError] = React.useState("")
  const [saving, setSaving] = React.useState(false)

  const load = React.useCallback(
    () =>
      Promise.all([api.get("/offers/admin"), api.get("/plans")])
        .then(([res, planRes]) => {
          setOffers(res.data.data.ofertas)
          setPacks(res.data.data.packs)
          setCode(res.data.data.codigoDia)
          setSavedCode(res.data.data.codigoDia)
          setPlans(planRes.data.data)
        })
        .catch(() => toast.error("No se pudieron cargar las ofertas"))
        .finally(() => setIsLoading(false)),
    []
  )
  React.useEffect(() => {
    void load()
  }, [load])

  const sellable = plans.filter((p) => p.isActivo).sort((a, b) => planLabel(a).localeCompare(planLabel(b)))
  const priceOf = (planId: string) => Number(plans.find((p) => p.id === planId)?.precio ?? 0)

  // ---------- Ofertas ----------
  const openOffer = (target: Offer | "new") => {
    setOfferForm(
      target === "new"
        ? emptyOffer()
        : { planId: target.planId, precio: String(target.precio), iniciaEn: limaInput(target.iniciaEn), terminaEn: limaInput(target.terminaEn), unidades: String(target.unidades), destacada: target.destacada, titulo: target.titulo ?? "", motivo: target.motivo ?? "", isActivo: target.isActivo }
    )
    setError("")
    setOfferEditing(target)
  }
  const offerBody = (f: OfferForm) => ({ ...f, precio: Number(f.precio), unidades: Number(f.unidades), iniciaEn: fromLimaInput(f.iniciaEn), terminaEn: fromLimaInput(f.terminaEn) })
  const saveOffer = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError("")
    try {
      if (offerEditing === "new") await api.post("/offers/admin", offerBody(offerForm))
      else if (offerEditing) await api.put(`/offers/admin/${offerEditing.id}`, offerBody(offerForm))
      toast.success(offerEditing === "new" ? "Oferta creada" : "Oferta guardada")
      setOfferEditing(null)
      await load()
    } catch (err) {
      setError(message(err, "No se pudo guardar la oferta"))
    } finally {
      setSaving(false)
    }
  }
  const removeOffer = async (offer: Offer) => {
    const sold = offer.vendidas > 0 ? ` Los ${offer.vendidas} pedidos que la usaron conservan su precio.` : ""
    if (!(await confirmAction({ title: `¿Borrar la oferta de ${planLabel(offer.plan)}?`, description: `El plan vuelve a su precio normal.${sold}`, confirmText: "Borrar", destructive: true }))) return
    try {
      await api.delete(`/offers/admin/${offer.id}`)
      toast.success("Oferta borrada")
      await load()
    } catch {
      toast.error("No se pudo borrar la oferta")
    }
  }

  // ---------- Packs ----------
  const openPack = (target: Pack | "new") => {
    setPackForm(target === "new" ? EMPTY_PACK : { nombre: target.nombre, descripcion: target.descripcion, etiqueta: target.etiqueta ?? "", precio: String(target.precio), planIds: target.items.map((i) => i.planId), isActivo: target.isActivo })
    setError("")
    setPackEditing(target)
  }
  const packFull = packForm.planIds.reduce((sum, id) => sum + priceOf(id), 0)
  const savePack = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError("")
    const body = { ...packForm, precio: Number(packForm.precio) }
    try {
      if (packEditing === "new") await api.post("/offers/admin/packs", body)
      else if (packEditing) await api.put(`/offers/admin/packs/${packEditing.id}`, body)
      toast.success(packEditing === "new" ? "Pack creado" : "Pack guardado")
      setPackEditing(null)
      await load()
    } catch (err) {
      setError(message(err, "No se pudo guardar el pack"))
    } finally {
      setSaving(false)
    }
  }
  const removePack = async (pack: Pack) => {
    if (!(await confirmAction({ title: `¿Borrar ${pack.nombre}?`, description: "Sus planes se siguen vendiendo por separado, a su precio normal.", confirmText: "Borrar", destructive: true }))) return
    try {
      await api.delete(`/offers/admin/packs/${pack.id}`)
      toast.success("Pack borrado")
      await load()
    } catch {
      toast.error("No se pudo borrar el pack")
    }
  }

  const saveCode = async () => {
    try {
      const res = await api.put("/offers/admin/code", { codigo: code })
      setCode(res.data.data.codigoDia)
      setSavedCode(res.data.data.codigoDia)
      toast.success(res.data.data.codigoDia ? "Código del día guardado" : "Ya no se anuncia ningún código")
    } catch (err) {
      toast.error(message(err, "No se pudo guardar el código"))
    }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const select = "h-9 w-full rounded-md border bg-background px-3 text-sm"
  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Ofertas y packs</h1>
        <p className="mt-1 text-sm text-muted-foreground">Lo que la tienda muestra en Ofertas, en la portada y en la franja superior. El precio lo aplica el servidor al crear el pedido.</p>
      </div>

      {/* Ofertas */}
      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Zap className="size-4" />
              Ofertas
            </h2>
            <p className="text-sm text-muted-foreground">Un plan a menor precio durante un tiempo y para un número de unidades. La destacada es la oferta del día.</p>
          </div>
          <Button onClick={() => openOffer("new")}>
            <PlusIcon className="size-4" />
            Nueva oferta
          </Button>
        </div>
        {offers.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aún no hay ofertas. Sin ofertas, la tienda no muestra esa sección.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Plan</th>
                  <th className="px-4 py-3 font-medium">Precio</th>
                  <th className="px-4 py-3 font-medium">Termina</th>
                  <th className="px-4 py-3 font-medium">Vendidas</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {offers.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{planLabel(o.plan)}</p>
                      {o.destacada && <p className="text-xs text-muted-foreground">Oferta del día{o.titulo ? ` · ${o.titulo}` : ""}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{formatPrice(o.precio)}</p>
                      <p className="text-xs text-muted-foreground line-through">{formatPrice(o.plan.precio)}</p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{when.format(new Date(o.terminaEn))}</td>
                    <td className="px-4 py-3 font-semibold">
                      {o.vendidas} / {o.unidades}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", ESTADO[o.estado].className)}>{ESTADO[o.estado].label}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" aria-label={`Editar la oferta de ${planLabel(o.plan)}`} onClick={() => openOffer(o)}>
                          <PencilIcon className="size-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Borrar la oferta de ${planLabel(o.plan)}`} onClick={() => removeOffer(o)}>
                          <TrashIcon className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Packs */}
      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Layers className="size-4" />
              Packs
            </h2>
            <p className="text-sm text-muted-foreground">Varios planes juntos a menor precio. El descuento se aplica solo cuando el pedido trae todos los planes del pack.</p>
          </div>
          <Button onClick={() => openPack("new")}>
            <PlusIcon className="size-4" />
            Nuevo pack
          </Button>
        </div>
        {packs.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aún no hay packs. Sin packs, la tienda no muestra esa sección.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {packs.map((p) => {
              const full = p.items.reduce((sum, i) => sum + i.plan.precio, 0)
              return (
                <li key={p.id} className={cn("rounded-2xl border bg-card p-4", !p.isActivo && "opacity-60")}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">
                        {p.nombre}
                        {!p.isActivo && <span className="ml-2 text-xs font-normal text-muted-foreground">Apagado</span>}
                      </p>
                      <p className="text-sm">
                        <b>{formatPrice(p.precio)}</b> <span className="text-xs text-muted-foreground line-through">{formatPrice(full)}</span>
                        <span className="text-xs text-muted-foreground"> · ahorra {formatPrice(full - p.precio)}</span>
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" aria-label={`Editar ${p.nombre}`} onClick={() => openPack(p)}>
                        <PencilIcon className="size-4" />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Borrar ${p.nombre}`} onClick={() => removePack(p)}>
                        <TrashIcon className="size-4" />
                      </Button>
                    </div>
                  </div>
                  <ul className="mt-2 space-y-0.5 text-sm text-muted-foreground">
                    {p.items.map((i) => (
                      <li key={i.planId}>
                        {planLabel(i.plan)} · {formatPrice(i.plan.precio)}
                      </li>
                    ))}
                  </ul>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Código del día */}
      <section className="rounded-2xl border bg-card p-4">
        <h2 className="text-lg font-bold">Código del día</h2>
        <p className="text-sm text-muted-foreground">El cupón que se anuncia en la franja superior y en Ofertas. Debe existir en Cupones y no ser personal. Déjalo vacío para no anunciar ninguno.</p>
        <div className="mt-3 flex max-w-md gap-2">
          <Input aria-label="Código del día" className="font-mono uppercase" placeholder="ZERG10" maxLength={40} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <Button onClick={saveCode} disabled={code === savedCode}>
            Guardar
          </Button>
        </div>
      </section>

      <Dialog open={offerEditing !== null} onOpenChange={(next) => !next && setOfferEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{offerEditing === "new" ? "Nueva oferta" : "Editar oferta"}</DialogTitle>
            <DialogDescription>Las fechas son en hora de Perú. Al terminar o agotarse, el plan vuelve a su precio normal.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveOffer} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="offer-plan">Plan</Label>
              <select id="offer-plan" required className={select} value={offerForm.planId} onChange={(e) => setOfferForm((f) => ({ ...f, planId: e.target.value }))}>
                <option value="">Elige un plan…</option>
                {sellable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {planLabel(p)} · {formatPrice(Number(p.precio))}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="offer-price">Precio de oferta (S/)</Label>
                <Input id="offer-price" required type="number" min={0.01} step="0.01" value={offerForm.precio} onChange={(e) => setOfferForm((f) => ({ ...f, precio: e.target.value }))} />
                {offerForm.planId && Number(offerForm.precio) > 0 && Number(offerForm.precio) < priceOf(offerForm.planId) && (
                  <p className="text-xs text-muted-foreground">−{Math.round((1 - Number(offerForm.precio) / priceOf(offerForm.planId)) * 100)}% sobre {formatPrice(priceOf(offerForm.planId))}</p>
                )}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="offer-units">Unidades</Label>
                <Input id="offer-units" required type="number" min={1} step={1} value={offerForm.unidades} onChange={(e) => setOfferForm((f) => ({ ...f, unidades: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="offer-start">Empieza</Label>
                <Input id="offer-start" required type="datetime-local" value={offerForm.iniciaEn} onChange={(e) => setOfferForm((f) => ({ ...f, iniciaEn: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="offer-end">Termina</Label>
                <Input id="offer-end" required type="datetime-local" value={offerForm.terminaEn} onChange={(e) => setOfferForm((f) => ({ ...f, terminaEn: e.target.value }))} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={offerForm.destacada} onChange={(e) => setOfferForm((f) => ({ ...f, destacada: e.target.checked }))} />
              Oferta del día (se muestra en grande)
            </label>
            {offerForm.destacada && (
              <div className="grid gap-4">
                <div className="grid gap-1.5">
                  <Label htmlFor="offer-title">Título (opcional)</Label>
                  <Input id="offer-title" maxLength={60} placeholder="Oferta del día" value={offerForm.titulo} onChange={(e) => setOfferForm((f) => ({ ...f, titulo: e.target.value }))} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="offer-reason">Motivo (opcional)</Label>
                  <Input id="offer-reason" maxLength={200} placeholder="Estreno de temporada: el precio más bajo del mes." value={offerForm.motivo} onChange={(e) => setOfferForm((f) => ({ ...f, motivo: e.target.value }))} />
                </div>
              </div>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={offerForm.isActivo} onChange={(e) => setOfferForm((f) => ({ ...f, isActivo: e.target.checked }))} />
              Activa
            </label>
            <ErrorNote error={error} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOfferEditing(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="size-4 animate-spin" />}
                {offerEditing === "new" ? "Crear oferta" : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={packEditing !== null} onOpenChange={(next) => !next && setPackEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{packEditing === "new" ? "Nuevo pack" : "Editar pack"}</DialogTitle>
            <DialogDescription>Elige de 2 a 6 planes de productos distintos y el precio del conjunto.</DialogDescription>
          </DialogHeader>
          <form onSubmit={savePack} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="pack-name">Nombre</Label>
                <Input id="pack-name" required maxLength={60} placeholder="Pack Maratón" value={packForm.nombre} onChange={(e) => setPackForm((f) => ({ ...f, nombre: e.target.value }))} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pack-tag">Etiqueta (opcional)</Label>
                <Input id="pack-tag" maxLength={24} placeholder="Más vendido" value={packForm.etiqueta} onChange={(e) => setPackForm((f) => ({ ...f, etiqueta: e.target.value }))} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pack-desc">Descripción</Label>
              <Input id="pack-desc" maxLength={200} placeholder="Todo el streaming para el fin de semana." value={packForm.descripcion} onChange={(e) => setPackForm((f) => ({ ...f, descripcion: e.target.value }))} />
            </div>
            <fieldset className="grid gap-1.5">
              <legend className="text-sm font-medium">Planes del pack</legend>
              <div className="max-h-48 overflow-y-auto rounded-md border p-2">
                {sellable.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/60">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={packForm.planIds.includes(p.id)}
                      onChange={(e) => setPackForm((f) => ({ ...f, planIds: e.target.checked ? [...f.planIds, p.id] : f.planIds.filter((id) => id !== p.id) }))}
                    />
                    <span className="flex-1">{planLabel(p)}</span>
                    <span className="text-muted-foreground">{formatPrice(Number(p.precio))}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-1.5">
              <Label htmlFor="pack-price">Precio del pack (S/)</Label>
              <Input id="pack-price" required type="number" min={0.01} step="0.01" value={packForm.precio} onChange={(e) => setPackForm((f) => ({ ...f, precio: e.target.value }))} />
              {packForm.planIds.length >= 2 && (
                <p className="text-xs text-muted-foreground">
                  Por separado: {formatPrice(packFull)}
                  {Number(packForm.precio) > 0 && Number(packForm.precio) < packFull ? ` · el cliente ahorra ${formatPrice(packFull - Number(packForm.precio))}` : ""}
                </p>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={packForm.isActivo} onChange={(e) => setPackForm((f) => ({ ...f, isActivo: e.target.checked }))} />
              Activo
            </label>
            <ErrorNote error={error} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPackEditing(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="size-4 animate-spin" />}
                {packEditing === "new" ? "Crear pack" : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
