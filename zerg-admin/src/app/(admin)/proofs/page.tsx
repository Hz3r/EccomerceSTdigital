"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, Loader2, ShieldAlert, TrashIcon, UploadIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageIntro, SaveBar, SettingsState } from "@/components/cms/form"
import { confirmAction } from "@/components/feedback"
import api from "@/lib/axios"
import { assetUrl } from "@/lib/format"
import { uploadErrorMessage, uploadImage } from "@/lib/upload"

interface Proof { id?: string; imagen: string; productId: string | null; etiqueta: string; fecha: string }
interface Product { id: string; nombre: string }

const OTHER = "__otro__"
const ACCEPT = "image/jpeg,image/png,image/webp"
// Día de hoy en Perú, para proponerlo como fecha del pago
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date())
const message = (err: unknown, fallback: string) => (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback
const selectClass = "h-9 w-full rounded-lg border bg-background px-2.5 text-sm outline-none focus-visible:border-brand"

export default function ProofsPage() {
  const [status, setStatus] = React.useState<"loading" | "error" | "ready">("loading")
  const [items, setItems] = React.useState<Proof[]>([])
  const [saved, setSaved] = React.useState<Proof[]>([])
  const [products, setProducts] = React.useState<Product[]>([])
  const [max, setMax] = React.useState(40)
  const [uploading, setUploading] = React.useState(0)
  const [saving, setSaving] = React.useState(false)
  const [savedAt, setSavedAt] = React.useState<Date | null>(null)
  const [error, setError] = React.useState("")
  // Comprobantes que se eligieron como "otro" aunque aún no tengan etiqueta escrita
  const [custom, setCustom] = React.useState<Set<string>>(new Set())
  const fileRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    Promise.all([api.get("/proofs/admin"), api.get("/products")])
      .then(([p, pr]) => {
        const list: Proof[] = p.data.data.items
        setItems(list)
        setSaved(list)
        setMax(p.data.data.maximo)
        setCustom(new Set(list.filter((x) => !x.productId).map((x) => x.imagen)))
        const all: Product[] = pr.data.data?.products ?? pr.data.data ?? []
        setProducts([...all].sort((a, b) => a.nombre.localeCompare(b.nombre)))
        setStatus("ready")
      })
      .catch(() => setStatus("error"))
  }, [])

  const dirty = JSON.stringify(items) !== JSON.stringify(saved)
  const patch = (i: number, change: Partial<Proof>) => setItems((list) => list.map((p, k) => (k === i ? { ...p, ...change } : p)))
  const move = (i: number, dir: -1 | 1) =>
    setItems((list) => {
      const next = [...list]
      const j = i + dir
      if (j < 0 || j >= next.length) return list
      ;[next[i], next[j]] = [next[j]!, next[i]!]
      return next
    })

  const upload = async (files: File[]) => {
    setError("")
    const room = max - items.length
    if (files.length > room) setError(`Caben ${Math.max(room, 0)} más: el máximo es ${max} comprobantes.`)
    const batch = files.slice(0, Math.max(room, 0))
    setUploading(batch.length)
    for (const file of batch) {
      try {
        const imagen = await uploadImage("general", file)
        // Los nuevos salen primero en la tienda
        setItems((list) => [{ imagen, productId: null, etiqueta: "", fecha: today() }, ...list])
      } catch (err) {
        setError(uploadErrorMessage(err, `No se pudo subir ${file.name}`))
      } finally {
        setUploading((n) => n - 1)
      }
    }
    if (fileRef.current) fileRef.current.value = ""
  }

  const remove = async (i: number) => {
    const ok = await confirmAction({
      title: "¿Quitar este comprobante?",
      description: "Dejará de verse en la tienda y su imagen se borrará al guardar.",
      confirmText: "Quitar",
      destructive: true,
    })
    if (ok) setItems((list) => list.filter((_, k) => k !== i))
  }

  const save = async () => {
    const missing = items.findIndex((p) => !p.productId && !p.etiqueta.trim())
    if (missing >= 0) return setError(`Comprobante ${missing + 1}: elige el producto o escribe una etiqueta.`)
    setSaving(true)
    setError("")
    try {
      const res = await api.put("/proofs/admin", { items })
      const list: Proof[] = res.data.data.items
      setItems(list)
      setSaved(list)
      setSavedAt(new Date())
    } catch (err) {
      setError(message(err, "No se pudieron guardar los comprobantes"))
    } finally {
      setSaving(false)
    }
  }

  if (status !== "ready") return <SettingsState status={status} />

  return (
    <div className="space-y-6">
      <PageIntro
        title="Pagos de clientes"
        description="Capturas de pago reales que se muestran en la portada, debajo de las opiniones, en un carrusel que se mueve solo. Sin comprobantes, la sección no aparece."
      />

      <div className="flex gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600" />
        <div className="space-y-1">
          <p className="font-semibold">Antes de subir una captura, tapa los datos del cliente</p>
          <p className="text-muted-foreground">
            Nombre completo, número de teléfono, número de operación y cualquier cuenta bancaria. La imagen se publica tal como la subes: el panel
            no la recorta ni la difumina. Sube solo pagos de clientes que estén de acuerdo en que se muestren.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            if (files.length > 0) upload(files)
          }}
        />
        <Button onClick={() => fileRef.current?.click()} disabled={uploading > 0 || items.length >= max}>
          {uploading > 0 ? <Loader2 className="animate-spin" /> : <UploadIcon />}
          {uploading > 0 ? `Subiendo ${uploading}…` : "Subir capturas"}
        </Button>
        <p className="text-sm text-muted-foreground">
          {items.length} de {max}. Puedes elegir varias a la vez (JPG, PNG o WebP). El carrusel gira en bucle cuando hay suficientes para llenar la
          fila.
        </p>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Aún no hay comprobantes. Sube la primera captura para que la sección aparezca en la portada.
        </p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {items.map((p, i) => {
            const other = !p.productId && (custom.has(p.imagen) || Boolean(p.etiqueta))
            return (
              <li key={p.imagen} className="flex gap-3 rounded-2xl border bg-card p-3">
                <a href={assetUrl(p.imagen)} target="_blank" rel="noreferrer" className="shrink-0" title="Ver la imagen completa">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assetUrl(p.imagen)} alt={`Comprobante ${i + 1}`} className="h-36 w-24 rounded-lg border object-cover object-top" />
                </a>
                <div className="min-w-0 flex-1 space-y-2">
                  <label className="block text-xs font-semibold text-muted-foreground">
                    Producto
                    <select
                      className={`${selectClass} mt-1 font-normal text-foreground`}
                      value={p.productId ?? (other ? OTHER : "")}
                      onChange={(e) => {
                        const v = e.target.value
                        setCustom((set) => {
                          const next = new Set(set)
                          if (v === OTHER) next.add(p.imagen)
                          else next.delete(p.imagen)
                          return next
                        })
                        patch(i, v === OTHER || v === "" ? { productId: null } : { productId: v, etiqueta: "" })
                      }}
                    >
                      <option value="">Elige el producto…</option>
                      {products.map((pr) => (
                        <option key={pr.id} value={pr.id}>
                          {pr.nombre}
                        </option>
                      ))}
                      <option value={OTHER}>Otro (escribir etiqueta)</option>
                    </select>
                  </label>
                  {other && (
                    <Input
                      value={p.etiqueta}
                      maxLength={60}
                      placeholder="Ej.: Pack familiar, Renovación de 3 meses"
                      aria-label={`Etiqueta del comprobante ${i + 1}`}
                      onChange={(e) => patch(i, { etiqueta: e.target.value })}
                    />
                  )}
                  <label className="block text-xs font-semibold text-muted-foreground">
                    Fecha del pago
                    <Input type="date" className="mt-1 font-normal" value={p.fecha} max={today()} onChange={(e) => patch(i, { fecha: e.target.value })} />
                  </label>
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="icon-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Mover antes el comprobante ${i + 1}`}>
                      <ArrowUp />
                    </Button>
                    <Button variant="outline" size="icon-sm" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`Mover después el comprobante ${i + 1}`}>
                      <ArrowDown />
                    </Button>
                    <span className="ml-1 text-xs text-muted-foreground">Posición {i + 1}</span>
                    <Button variant="ghost" size="icon-sm" className="ml-auto text-destructive" onClick={() => remove(i)} aria-label={`Quitar el comprobante ${i + 1}`}>
                      <TrashIcon />
                    </Button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <SaveBar dirty={dirty} saving={saving} savedAt={savedAt} error={error} onSave={save} onDiscard={() => { setItems(saved); setError("") }} />
    </div>
  )
}
