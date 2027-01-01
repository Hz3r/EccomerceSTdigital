"use client"

import * as React from "react"
import { CheckCircle2, CircleAlert, EyeOff, Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/feedback"
import api from "@/lib/axios"
import { cn } from "@/lib/utils"

interface WatchState {
  configurado: boolean
  activo: boolean
  error: string
  region: string
  fuente: "tmdb" | "tvmaze"
  series: { activo: boolean; error: string }
  modo: "manual" | "auto"
  actualizadoEn: string | null
  items: { id: string; titulo: string; tipo: string; poster: string | null; plataformas: string[]; producto: string | null; oculto: boolean }[]
  proveedores: { id: number; nombre: string; logo: string | null; elegido: string; automatico: string | null }[]
}

const message = (err: unknown, fallback: string) => (err as { response?: { data?: { message?: string } } }).response?.data?.message ?? fallback

/** Estrenos automáticos y buscador "¿Dónde verlo?": conexión con TMDB, modo y qué producto vende cada plataforma. */
export function WatchAdmin({ products }: { products: { id: string; nombre: string }[] }) {
  const [state, setState] = React.useState<WatchState | null>(null)
  const [busy, setBusy] = React.useState("")

  React.useEffect(() => {
    api.get("/watch/admin").then((res) => setState(res.data.data)).catch(() => setState(null))
  }, [])

  const save = async (body: object, done?: string) => {
    setBusy("save")
    try {
      setState((await api.put("/watch/admin", body)).data.data)
      if (done) toast.success(done)
    } catch (err) {
      toast.error(message(err, "No se pudo guardar"))
    } finally {
      setBusy("")
    }
  }

  const refresh = async () => {
    setBusy("refresh")
    try {
      const res = await api.post("/watch/admin/refresh")
      setState(res.data.data)
      toast.success(res.data.message)
    } catch (err) {
      toast.error(message(err, "No se pudo actualizar"))
      api.get("/watch/admin").then((res) => setState(res.data.data)).catch(() => {})
    } finally {
      setBusy("")
    }
  }

  if (!state) return null
  const ok = state.fuente === "tvmaze" ? !state.series.error : state.activo
  const hidden = state.items.filter((i) => i.oculto).map((i) => i.id)
  const shown = state.items.filter((i) => !i.oculto && i.producto).length
  const mapa = Object.fromEntries(state.proveedores.filter((p) => p.elegido).map((p) => [String(p.id), p.elegido]))

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Estrenos automáticos y buscador “¿Dónde verlo?”</h2>
          <p className="text-sm text-muted-foreground">En automático, la portada se llena sola. Sin clave de TMDB usa TVmaze (gratis): las series con capítulos nuevos esta semana. Con clave de TMDB suma películas, disponibilidad en Perú y el buscador.</p>
        </div>
        {(state.configurado || state.modo === "auto") && (
          <Button variant="outline" size="sm" disabled={busy !== ""} onClick={refresh}>
            {busy === "refresh" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            Actualizar ahora
          </Button>
        )}
      </div>

      <p className={cn("flex items-start gap-2 rounded-xl border px-3 py-2 text-sm", ok ? "border-emerald-500/40 bg-emerald-500/10" : "border-amber-500/40 bg-amber-500/10")}>
        {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />}
        <span>
          {state.fuente === "tvmaze" ? (
            <>
              <b>Fuente: TVmaze</b> (solo series, sin costo).{" "}
              {state.series.error ? <>Último intento: {state.series.error}; la portada conserva lo último guardado. </> : state.actualizadoEn ? <>Última actualización: {new Date(state.actualizadoEn).toLocaleString("es-PE", { dateStyle: "medium", timeStyle: "short" }).replace(/\.$/, "")}. </> : null}
              El buscador “¿Dónde verlo?” sigue oculto: necesita la clave de TMDB (<code>TMDB_API_KEY</code>).
            </>
          ) : state.activo ? (
            <>
              <b>Conectado a TMDB</b> (región {state.region}). El buscador está visible en la tienda.
              {state.actualizadoEn && <> Última actualización: {new Date(state.actualizadoEn).toLocaleString("es-PE", { dateStyle: "medium", timeStyle: "short" }).replace(/\.$/, "")}.</>}
            </>
          ) : (
            <>
              <b>TMDB no responde:</b> {state.error || "aún no se pudo conectar"}. El buscador está oculto en la tienda hasta que vuelva.
            </>
          )}
        </span>
      </p>

      <fieldset className="space-y-2" disabled={busy !== ""}>
        <legend className="text-sm font-semibold">Qué muestra “Qué ver esta semana”</legend>
        {(
          [
            ["manual", "Manual", "Los estrenos que cargas abajo, en el orden que elijas."],
            ["auto", "Automático", state.fuente === "tvmaze" ? "Series con capítulos nuevos esta semana según TVmaze, solo las de plataformas que vendes. Si no hay ninguna, se usan los manuales." : "Lo más visto de la semana según TMDB, solo títulos que se ven con un producto tuyo. Si no hay ninguno, se usan los manuales."],
          ] as const
        ).map(([value, label, hint]) => (
          <label key={value} className={cn("flex cursor-pointer items-start gap-3 rounded-xl border p-3", state.modo === value && "border-primary bg-primary/5", false)}>
            <input type="radio" name="watch-modo" className="mt-1" checked={state.modo === value} onChange={() => save({ modo: value }, value === "auto" ? "Estrenos en automático" : "Estrenos en manual")} />
            <span>
              <span className="block text-sm font-semibold">{label}</span>
              <span className="block text-xs text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {state.items.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold">Títulos de la semana</h3>
          <p className="text-xs text-muted-foreground">
            {shown} se ven con un producto tuyo y saldrían en la portada (máximo 12). Oculta los que no quieras mostrar.
          </p>
          <ul className="mt-2 divide-y rounded-xl border">
            {state.items.map((item) => (
              <li key={item.id} className={cn("flex items-center gap-3 px-3 py-2 text-sm", item.oculto && "opacity-50")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de la fuente */}
                {item.poster ? <img src={item.poster} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-12 w-8 shrink-0 rounded object-cover" /> : <span className="h-12 w-8 shrink-0 rounded bg-muted" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.titulo}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.tipo} · {item.plataformas.length > 0 ? item.plataformas.join(", ") : "sin plataforma"}
                  </span>
                </span>
                <span className={cn("hidden shrink-0 text-xs sm:block", item.producto ? "font-medium text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>{item.producto ?? "No se vende"}</span>
                <Button variant="ghost" size="sm" disabled={busy !== ""} aria-pressed={item.oculto} onClick={() => save({ ocultos: item.oculto ? hidden.filter((id) => id !== item.id) : [...hidden, item.id] })}>
                  <EyeOff className="size-4" />
                  {item.oculto ? "Mostrar" : "Ocultar"}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {state.proveedores.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold">Qué producto vende cada plataforma</h3>
          <p className="text-xs text-muted-foreground">Se empareja sola por el nombre. Cámbiala si se equivoca; esto también decide qué botón de compra sale en el buscador.</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {state.proveedores.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-xl border px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.nombre}</span>
                <select
                  aria-label={`Producto para ${p.nombre}`}
                  className="h-8 max-w-[55%] rounded-md border bg-background px-2 text-xs"
                  disabled={busy !== ""}
                  value={p.elegido}
                  onChange={(e) => {
                    const next = { ...mapa }
                    if (e.target.value) next[String(p.id)] = e.target.value
                    else delete next[String(p.id)]
                    save({ mapa: next })
                  }}
                >
                  <option value="">{p.automatico ? `Automático: ${p.automatico}` : "Automático: ninguno"}</option>
                  <option value="none">No se vende</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.nombre}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
