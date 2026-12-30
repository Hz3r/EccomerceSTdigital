"use client"

import * as React from "react"
import { CheckIcon, Globe, KeyRound, Loader2, Mail, MessageCircle, PlusIcon, Send, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useLiveVersion } from "@/lib/live"
import api from "@/lib/axios"
import { cn } from "@/lib/utils"
import { confirmAction, toast } from "@/components/feedback"
import { AccessForm, toDraft, type Credential, type Draft } from "./access-form"

type Canal = "WEB" | "EMAIL" | "WHATSAPP"

interface DeliveryData {
  items: { id: string; cantidad: number; producto: string; plan: string; duracion: string; perfiles?: string | null; credentials: Credential[] }[]
  canales: Record<Canal, { disponible: boolean; motivo: string | null }>
  destino: { email: string; telefono: string | null }
}

const CANALES: { key: Canal; label: string; icon: typeof Globe }[] = [
  { key: "WEB", label: "Mis accesos (web)", icon: Globe },
  { key: "EMAIL", label: "Correo", icon: Mail },
  { key: "WHATSAPP", label: "WhatsApp Business", icon: MessageCircle },
]

// El primer acceso de un producto; los siguientes (combos) son extra-2, extra-3…
const PRINCIPAL = "principal"

const omit = <T,>(record: Record<string, T>, key: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
const draftKey = (itemId: string, clave: string) => `${itemId}|${clave}`
const errorMessage = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback

/** Carga los accesos de cada producto del pedido y los envía por la web, correo y/o WhatsApp Business. */
export function CredentialDelivery({ orderId }: { orderId: string }) {
  const [data, setData] = React.useState<DeliveryData | null>(null)
  // Borradores, errores y "guardando" van por acceso: `itemId|clave`
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({})
  // Formularios agregados que todavía no se guardaron, por producto
  const [added, setAdded] = React.useState<Record<string, string[]>>({})
  const [saving, setSaving] = React.useState<string | null>(null)
  const [itemError, setItemError] = React.useState<Record<string, string>>({})
  const [canales, setCanales] = React.useState<Canal[]>(["WEB"])
  const [sending, setSending] = React.useState(false)
  const [results, setResults] = React.useState<{ canal: Canal; ok: boolean; mensaje: string }[] | null>(null)
  const liveVersion = useLiveVersion("orders")

  React.useEffect(() => {
    let cancelled = false
    api
      .get<{ data: DeliveryData }>(`/credentials/admin/orders/${orderId}`)
      .then((res) => {
        if (cancelled) return
        setData(res.data.data)
        // Los canales disponibles quedan marcados por defecto (la primera vez)
        setCanales((prev) => (prev.length === 1 && prev[0] === "WEB" ? CANALES.filter((c) => res.data.data.canales[c.key].disponible).map((c) => c.key) : prev))
      })
      .catch(() => !cancelled && setData(null))
    return () => {
      cancelled = true
    }
  }, [orderId, liveVersion])

  if (!data) {
    return (
      <div className="flex h-20 items-center justify-center rounded-xl border">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  // Los guardados más los que están por guardarse. Un producto sin nada muestra el formulario principal vacío.
  const clavesOf = (item: DeliveryData["items"][number]) => {
    const prefix = draftKey(item.id, "")
    // Con borrador también se muestra: si llega otro acceso en vivo, lo que se estaba escribiendo no se esconde
    const drafted = Object.keys(drafts).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length))
    const claves = [...new Set([...item.credentials.map((c) => c.clave), ...(added[item.id] ?? []), ...drafted])]
    return claves.length ? claves : [PRINCIPAL]
  }

  const addAccess = (item: DeliveryData["items"][number]) => {
    const claves = clavesOf(item)
    let n = 2
    while (claves.includes(`extra-${n}`)) n++
    // Se anotan también los que ya se veían sin guardar, para que no desaparezcan al agregar otro
    const unsavedClaves = claves.filter((k) => !item.credentials.some((c) => c.clave === k))
    setAdded((prev) => ({ ...prev, [item.id]: [...unsavedClaves, `extra-${n}`] }))
  }

  // Quita un formulario del panel (descartado o borrado), con su borrador
  const forget = (itemId: string, clave: string) => {
    const key = draftKey(itemId, clave)
    setAdded((prev) => ({ ...prev, [itemId]: (prev[itemId] ?? []).filter((k) => k !== clave) }))
    setDrafts((prev) => omit(prev, key))
    setItemError((prev) => omit(prev, key))
  }

  const setCredentials = (itemId: string, change: (list: Credential[]) => Credential[]) =>
    setData((prev) => prev && { ...prev, items: prev.items.map((i) => (i.id === itemId ? { ...i, credentials: change(i.credentials) } : i)) })

  const save = async (itemId: string, clave: string, draft: Draft) => {
    const key = draftKey(itemId, clave)
    setSaving(key)
    setItemError((prev) => ({ ...prev, [key]: "" }))
    try {
      const res = await api.put<{ data: Credential }>(`/credentials/admin/items/${itemId}/${clave}`, { datos: draft.datos, titulo: draft.titulo, venceEn: draft.venceEn || null })
      const credential = res.data.data
      setCredentials(itemId, (list) => (list.some((c) => c.clave === clave) ? list.map((c) => (c.clave === clave ? credential : c)) : [...list, credential]))
      forget(itemId, clave)
    } catch (err) {
      setItemError((prev) => ({ ...prev, [key]: errorMessage(err, "No se pudo guardar") }))
    } finally {
      setSaving(null)
    }
  }

  const remove = async (itemId: string, clave: string, nombre: string) => {
    if (!(await confirmAction({ title: "¿Borrar los accesos guardados?", description: `Se borrarán los datos de acceso guardados de «${nombre}» en este pedido.`, confirmText: "Borrar", destructive: true }))) return
    try {
      await api.delete(`/credentials/admin/items/${itemId}/${clave}`)
      toast.success("Accesos borrados")
    } catch {
      toast.error("No se pudieron borrar los accesos")
      return
    }
    setCredentials(itemId, (list) => list.filter((c) => c.clave !== clave))
    forget(itemId, clave)
  }

  const send = async () => {
    setSending(true)
    setResults(null)
    try {
      const res = await api.post<{ data: { results: { canal: Canal; ok: boolean; mensaje: string }[] } }>(`/credentials/admin/orders/${orderId}/send`, {
        canales: canales.filter((k) => data.canales[k].disponible),
      })
      setResults(res.data.data.results)
    } catch (err) {
      setResults([{ canal: canales[0] ?? "WEB", ok: false, mensaje: errorMessage(err, "No se pudo enviar") }])
    } finally {
      setSending(false)
    }
  }

  const saved = data.items.filter((i) => i.credentials.length > 0).length
  const unsaved = Object.keys(drafts).length > 0

  return (
    <section className="space-y-3 rounded-xl border p-3">
      <div className="flex items-start gap-2">
        <KeyRound className="mt-0.5 size-4 text-brand-strong dark:text-brand-bright" />
        <div>
          <h3 className="text-sm font-bold">Accesos del cliente</h3>
          <p className="text-xs text-muted-foreground">Se guardan cifrados. Llena solo lo que aplique a cada servicio.</p>
        </div>
      </div>

      {data.items.map((item) => {
        const claves = clavesOf(item)
        return (
          <div key={item.id} className="space-y-2 rounded-lg bg-muted/40 p-3">
            <p className="text-sm font-semibold">
              {item.producto} <span className="font-normal text-muted-foreground">· {[item.plan, item.perfiles].filter(Boolean).join(" · ")}{item.cantidad > 1 ? ` ×${item.cantidad}` : ""}</span>
            </p>
            {claves.map((clave) => {
              const key = draftKey(item.id, clave)
              const c = item.credentials.find((x) => x.clave === clave) ?? null
              const draft = drafts[key] ?? toDraft(c)
              // El principal vacío de siempre no se descarta; los agregados (o uno huérfano) sí
              const discardable = !c && claves.length > 1 && (clave !== PRINCIPAL || item.credentials.length > 0)
              return (
                <AccessForm
                  key={clave}
                  credential={c}
                  draft={draft}
                  dirty={Boolean(drafts[key])}
                  saving={saving === key}
                  error={itemError[key]}
                  onChange={(next) => setDrafts((prev) => ({ ...prev, [key]: next }))}
                  onSave={() => save(item.id, clave, draft)}
                  onDelete={c ? () => remove(item.id, clave, c.titulo || item.producto) : undefined}
                  onDiscard={discardable ? () => forget(item.id, clave) : undefined}
                />
              )
            })}
            <Button size="sm" variant="ghost" onClick={() => addAccess(item)}>
              <PlusIcon className="size-3.5" />
              Agregar otro acceso
            </Button>
          </div>
        )
      })}

      <div className="space-y-2 border-t pt-3">
        <p className="text-xs font-semibold">Enviar por</p>
        <div className="grid gap-1.5">
          {CANALES.map(({ key, label, icon: Icon }) => {
            const canal = data.canales[key]
            const checked = canales.includes(key)
            return (
              <label key={key} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm", canal.disponible ? "cursor-pointer" : "opacity-60")}>
                <input
                  type="checkbox"
                  disabled={!canal.disponible}
                  checked={checked && canal.disponible}
                  onChange={(e) => setCanales((prev) => (e.target.checked ? [...prev, key] : prev.filter((k) => k !== key)))}
                  className="size-4 accent-[var(--brand)]"
                />
                <Icon className="size-4 text-muted-foreground" />
                <span className="flex-1">
                  {label}
                  <span className="block text-[11px] text-muted-foreground">
                    {canal.motivo ?? (key === "EMAIL" ? data.destino.email : key === "WHATSAPP" ? data.destino.telefono : "El cliente los ve al iniciar sesión")}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
        {unsaved && <p className="text-xs text-viz-warning">Tienes cambios sin guardar: guárdalos antes de enviar.</p>}
        <Button
          className="w-full rounded-xl"
          disabled={sending || saved === 0 || unsaved || canales.filter((k) => data.canales[k].disponible).length === 0}
          onClick={send}
        >
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          {saved === 0 ? "Guarda al menos un acceso para enviar" : `Enviar accesos (${saved}/${data.items.length})`}
        </Button>
        {results && (
          <ul className="space-y-1">
            {results.map((r) => (
              <li key={r.canal} className={cn("flex items-start gap-1.5 text-xs", r.ok ? "text-brand-strong dark:text-brand-bright" : "text-destructive")}>
                {r.ok ? <CheckIcon className="mt-px size-3.5 shrink-0" /> : <XIcon className="mt-px size-3.5 shrink-0" />}
                <span>
                  <strong>{CANALES.find((c) => c.key === r.canal)?.label}:</strong> {r.mensaje}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
