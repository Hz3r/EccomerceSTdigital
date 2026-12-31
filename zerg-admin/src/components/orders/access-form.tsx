"use client"

import { Eye, Globe, Loader2, Mail, MessageCircle, Save, TrashIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type Campo = "usuario" | "contrasena" | "perfil" | "pin" | "enlace" | "notas"
type Datos = Partial<Record<Campo, string>>

export interface Credential {
  id: string
  clave: string
  titulo: string | null
  origen: "PANEL" | "ZERG"
  datos: Datos | null
  venceEn: string | null
  publicadoEn: string | null
  enviadoCorreoEn: string | null
  enviadoWhatsappEn: string | null
  vistoEn: string | null
}

export interface Draft {
  datos: Datos
  titulo: string
  venceEn: string
  /** Se empezó a escribir sin acceso guardado: nunca debe reemplazar uno que aparezca después */
  nuevo: boolean
  /** Identifica el formulario aunque su clave cambie, para que no pierda el cursor */
  form: string
}

export const toDraft = (c: Credential | null, clave: string): Draft => ({
  datos: { ...(c?.datos ?? {}) },
  titulo: c?.titulo ?? "",
  venceEn: c?.venceEn?.slice(0, 10) ?? "",
  nuevo: !c,
  form: clave,
})

const FIELDS: { key: Exclude<Campo, "notas">; label: string; placeholder: string }[] = [
  { key: "usuario", label: "Usuario / correo", placeholder: "cuenta@correo.com" },
  { key: "contrasena", label: "Contraseña", placeholder: "••••••••" },
  { key: "perfil", label: "Perfil", placeholder: "Perfil 3" },
  { key: "pin", label: "PIN", placeholder: "1234" },
  { key: "enlace", label: "Enlace", placeholder: "https://… (activación o invitación)" },
]

const area =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
const shortDate = new Intl.DateTimeFormat("es-PE", { dateStyle: "short", timeStyle: "short" })

function Sent({ icon: Icon, label, at }: { icon: typeof Globe; label: string; at: string | null }) {
  if (!at) return null
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand/15 px-2 py-0.5 text-[11px] font-semibold text-brand-strong dark:text-brand-bright" title={shortDate.format(new Date(at))}>
      <Icon className="size-3" />
      {label}
    </span>
  )
}

interface Props {
  /** Nombre del acceso cuando el producto tiene varios */
  nombre?: string
  credential: Credential | null
  draft: Draft
  dirty: boolean
  saving: boolean
  error?: string
  onChange: (draft: Draft) => void
  onSave: () => void
  /** Solo en accesos guardados */
  onDelete?: () => void
  /** Solo en formularios sin guardar que se pueden quitar */
  onDiscard?: () => void
}

/** Un acceso de un producto del pedido (un combo tiene varios). */
export function AccessForm({ nombre, credential: c, draft, dirty, saving, error, onChange, onSave, onDelete, onDiscard }: Props) {
  const editDatos = (campo: Campo, value: string) => onChange({ ...draft, datos: { ...draft.datos, [campo]: value } })
  return (
    <div role={nombre ? "group" : undefined} aria-label={nombre} className="space-y-2 border-t pt-2">
      {nombre && <p className="text-xs font-bold">{nombre}</p>}
      {c && (
        <div className="flex flex-wrap items-center gap-1">
          {c.origen === "ZERG" && <span className="rounded-full border px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">Lo puso Zerg</span>}
          <Sent icon={Globe} label="Web" at={c.publicadoEn} />
          <Sent icon={Mail} label="Correo" at={c.enviadoCorreoEn} />
          <Sent icon={MessageCircle} label="WhatsApp" at={c.enviadoWhatsappEn} />
          <Sent icon={Eye} label="Visto" at={c.vistoEn} />
        </div>
      )}
      {c && !c.datos && <p className="text-xs text-destructive">No se pudieron leer los datos guardados (¿cambió CREDENTIALS_KEY?). Vuelve a escribirlos.</p>}
      {/* Mientras se guarda no se puede escribir: al terminar se descarta el borrador */}
      <fieldset disabled={saving} className="min-w-0 space-y-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[11px] font-medium text-muted-foreground">Título (opcional)</span>
            <Input value={draft.titulo} placeholder="Prime Video" maxLength={80} autoComplete="off" onChange={(e) => onChange({ ...draft, titulo: e.target.value })} className="bg-background text-xs" />
          </label>
          {FIELDS.map((f) => (
            <label key={f.key} className={cn("space-y-1", f.key === "enlace" && "sm:col-span-2")}>
              <span className="text-[11px] font-medium text-muted-foreground">{f.label}</span>
              <Input
                value={draft.datos[f.key] ?? ""}
                placeholder={f.placeholder}
                maxLength={300}
                autoComplete="off"
                onChange={(e) => editDatos(f.key, e.target.value)}
                className="bg-background font-mono text-xs"
              />
            </label>
          ))}
          <label className="space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">Vence (opcional)</span>
            <Input type="date" value={draft.venceEn} onChange={(e) => onChange({ ...draft, venceEn: e.target.value })} className="bg-background text-xs" />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-[11px] font-medium text-muted-foreground">Indicaciones para el cliente</span>
            <textarea
              rows={2}
              maxLength={1000}
              value={draft.datos.notas ?? ""}
              placeholder="Ej.: No cambies la contraseña. Usa solo tu perfil."
              onChange={(e) => editDatos("notas", e.target.value)}
              className={cn(area, "bg-background")}
            />
          </label>
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          {onDelete && (
            <Button size="sm" variant="ghost" className="text-destructive" onClick={onDelete}>
              <TrashIcon className="size-3.5" />
              Borrar
            </Button>
          )}
          {onDiscard && (
            <Button size="sm" variant="ghost" onClick={onDiscard}>
              <XIcon className="size-3.5" />
              Descartar
            </Button>
          )}
          <Button size="sm" variant={dirty ? "default" : "outline"} disabled={!dirty} onClick={onSave}>
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            {c ? "Guardar cambios" : "Guardar"}
          </Button>
        </div>
      </fieldset>
    </div>
  )
}
