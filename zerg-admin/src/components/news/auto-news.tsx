"use client"

import * as React from "react"
import { Loader2, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Toggle } from "@/components/cms/form"
import { toast } from "@/components/feedback"
import api from "@/lib/axios"

export interface AutoNewsState {
  semana: boolean
  producto: boolean
  ofertas: boolean
  ranking: boolean
  creados: string[]
}

const TYPES = [
  ["semana", "Qué ver esta semana", "Cada lunes, con las series de la semana y el producto para verlas. Usa los mismos títulos de “Estrenos automáticos”."],
  ["producto", "Producto nuevo", "Cuando agregas un producto al catálogo, con su descripción y sus planes. No cuenta los que ya existían."],
  ["ofertas", "Ofertas de la semana", "Cada semana en que haya ofertas vigentes, con precio, descuento y fecha de fin."],
  ["ranking", "Ranking del mes", "El día 1, con los primeros puestos del mes que cerró."],
] as const

const message = (err: unknown, fallback: string) => (err as { response?: { data?: { message?: string } } }).response?.data?.message ?? fallback

/** Borradores que la tienda redacta sola con sus propios datos. Nacen ocultos: se revisan y se publican a mano. */
export function AutoNews({ state, onChange, onCreated }: { state: AutoNewsState | null; onChange: (s: AutoNewsState) => void; onCreated: () => void }) {
  const [busy, setBusy] = React.useState(false)
  if (!state) return null
  const anyOn = TYPES.some(([key]) => state[key])

  const toggle = async (key: (typeof TYPES)[number][0], value: boolean) => {
    onChange({ ...state, [key]: value })
    try {
      onChange((await api.put("/articles/admin/auto", { [key]: value })).data.data)
    } catch (err) {
      onChange(state)
      toast.error(message(err, "No se pudo guardar"))
    }
  }

  const run = async () => {
    setBusy(true)
    try {
      const res = await api.post("/articles/admin/auto/run")
      onChange(res.data.data)
      toast.success(res.data.message)
      if (res.data.data.nuevos > 0) onCreated()
    } catch (err) {
      toast.error(message(err, "No se pudieron generar los borradores"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Sparkles className="size-4" />
            Borradores automáticos
          </h2>
          <p className="text-sm text-muted-foreground">La tienda redacta estos artículos con sus propios datos y los deja ocultos en la lista de arriba. Revísalos, edítalos si hace falta y publícalos tú.</p>
        </div>
        <Button variant="outline" size="sm" disabled={busy || !anyOn} onClick={run}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          Generar ahora
        </Button>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        {TYPES.map(([key, label, hint]) => (
          <Toggle key={key} label={label} hint={hint} checked={state[key]} onChange={(v) => toggle(key, v)} />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Se revisa cada 6 horas. Cada borrador se crea una sola vez: si lo borras, no vuelve a aparecer.</p>
    </section>
  )
}
