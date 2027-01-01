"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, Clapperboard, Loader2, Newspaper, PencilIcon, PlusIcon, TrashIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { confirmAction, toast } from "@/components/feedback"
import api from "@/lib/axios"
import { WatchAdmin } from "@/components/watch/watch-admin"
import { AutoNews, type AutoNewsState } from "@/components/news/auto-news"
import { cn } from "@/lib/utils"

interface Article {
  id: string
  slug: string
  titulo: string
  resumen: string
  categoria: string
  cuerpo: string
  productId: string | null
  producto: string | null
  isPublicado: boolean
  publicadoEn: string
  minutos: number
}
interface Release {
  id?: string
  titulo: string
  tipo: string
  genero: string
  dia: string
  nota: string
  productId: string
}
interface ProductOption {
  id: string
  nombre: string
}

const CATEGORIES = ["Estrenos", "Guías", "Tienda", "Ahorro"]
const RELEASE_TYPES = ["Serie", "Película", "Anime", "Álbum", "Deporte"]
const MAX_RELEASES = 12

// Las fechas se escriben y se muestran en hora de Perú, se abra el panel desde donde se abra
const when = new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima" })
const limaInput = (iso: string | Date) => new Date(new Date(iso).getTime() - 5 * 3_600_000).toISOString().slice(0, 16)
const fromLimaInput = (value: string) => (value ? `${value}:00-05:00` : "")
const message = (err: unknown, fallback: string) => (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback

type ArticleForm = { titulo: string; slug: string; resumen: string; categoria: string; cuerpo: string; productId: string; publicadoEn: string; isPublicado: boolean }
const emptyArticle = (): ArticleForm => ({ titulo: "", slug: "", resumen: "", categoria: "Estrenos", cuerpo: "", productId: "", publicadoEn: limaInput(new Date()), isPublicado: true })

export default function NewsPage() {
  const [articles, setArticles] = React.useState<Article[]>([])
  const [releases, setReleases] = React.useState<Release[]>([])
  const [savedReleases, setSavedReleases] = React.useState("[]")
  const [products, setProducts] = React.useState<ProductOption[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [editing, setEditing] = React.useState<Article | "new" | null>(null)
  const [form, setForm] = React.useState<ArticleForm>(emptyArticle)
  const [error, setError] = React.useState("")
  const [saving, setSaving] = React.useState(false)
  const [savingReleases, setSavingReleases] = React.useState(false)
  const [now] = React.useState(() => Date.now())
  const [auto, setAuto] = React.useState<AutoNewsState | null>(null)

  const load = React.useCallback(
    () =>
      Promise.all([api.get("/articles/admin"), api.get("/products"), api.get("/articles/admin/auto").catch(() => null)])
        .then(([res, productRes, autoRes]) => {
          if (autoRes) setAuto(autoRes.data.data)
          setArticles(res.data.data.novedades)
          setReleases(res.data.data.estrenos)
          setSavedReleases(JSON.stringify(res.data.data.estrenos))
          setProducts((productRes.data.data as ProductOption[]).map((p) => ({ id: p.id, nombre: p.nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre)))
        })
        .catch(() => toast.error("No se pudieron cargar las novedades"))
        .finally(() => setIsLoading(false)),
    []
  )
  React.useEffect(() => {
    void load()
  }, [load])

  // ---------- Artículos ----------
  const open = (target: Article | "new") => {
    setForm(
      target === "new"
        ? emptyArticle()
        : { titulo: target.titulo, slug: target.slug, resumen: target.resumen, categoria: target.categoria, cuerpo: target.cuerpo, productId: target.productId ?? "", publicadoEn: limaInput(target.publicadoEn), isPublicado: target.isPublicado }
    )
    setError("")
    setEditing(target)
  }
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError("")
    const body = { ...form, publicadoEn: fromLimaInput(form.publicadoEn) }
    try {
      if (editing === "new") await api.post("/articles/admin", body)
      else if (editing) await api.put(`/articles/admin/${editing.id}`, body)
      toast.success(editing === "new" ? "Artículo creado" : "Artículo guardado")
      setEditing(null)
      await load()
    } catch (err) {
      setError(message(err, "No se pudo guardar el artículo"))
    } finally {
      setSaving(false)
    }
  }
  const remove = async (article: Article) => {
    if (!(await confirmAction({ title: `¿Borrar "${article.titulo}"?`, description: "Deja de verse en la tienda y su enlace deja de funcionar. Para ocultarlo sin borrarlo, desmarca Publicado.", confirmText: "Borrar", destructive: true }))) return
    try {
      await api.delete(`/articles/admin/${article.id}`)
      toast.success("Artículo borrado")
      await load()
    } catch {
      toast.error("No se pudo borrar el artículo")
    }
  }
  const statusOf = (a: Article) => (!a.isPublicado ? (auto?.creados.includes(a.id) ? "Borrador" : "Oculto") : new Date(a.publicadoEn).getTime() > now ? "Programado" : "Publicado")

  // ---------- Estrenos ----------
  const setRelease = (index: number, patch: Partial<Release>) => setReleases((list) => list.map((r, i) => (i === index ? { ...r, ...patch } : r)))
  const move = (index: number, by: number) =>
    setReleases((list) => {
      const next = [...list]
      const [item] = next.splice(index, 1)
      next.splice(index + by, 0, item)
      return next
    })
  const saveReleases = async () => {
    setSavingReleases(true)
    try {
      const res = await api.put("/articles/admin/releases", { items: releases })
      setReleases(res.data.data)
      setSavedReleases(JSON.stringify(res.data.data))
      toast.success("Estrenos guardados")
    } catch (err) {
      toast.error(message(err, "No se pudieron guardar los estrenos"))
    } finally {
      setSavingReleases(false)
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
        <h1 className="text-2xl font-extrabold tracking-tight">Novedades y estrenos</h1>
        <p className="mt-1 text-sm text-muted-foreground">Lo que la tienda muestra en Novedades y en “Qué ver esta semana” de la portada.</p>
      </div>

      {/* Artículos */}
      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Newspaper className="size-4" />
              Novedades
            </h2>
            <p className="text-sm text-muted-foreground">Estrenos, guías y noticias de la tienda. La más reciente sale primero y es la destacada.</p>
          </div>
          <Button onClick={() => open("new")}>
            <PlusIcon className="size-4" />
            Nuevo artículo
          </Button>
        </div>
        {articles.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aún no hay artículos. Sin artículos, la tienda no muestra novedades en la portada.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Artículo</th>
                  <th className="px-4 py-3 font-medium">Tema</th>
                  <th className="px-4 py-3 font-medium">Fecha</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {articles.map((a) => (
                  <tr key={a.id}>
                    <td className="max-w-md px-4 py-3">
                      <p className="font-semibold">
                        {a.titulo}
                        {auto?.creados.includes(a.id) && <span className="ml-2 rounded-full bg-violet-500/15 px-2 py-0.5 align-middle text-[11px] font-semibold text-violet-700 dark:text-violet-300">Automático</span>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        /novedades/{a.slug} · {a.minutos} min{a.producto ? ` · ${a.producto}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">{a.categoria}</td>
                    <td className="px-4 py-3 text-muted-foreground">{when.format(new Date(a.publicadoEn))}</td>
                    <td className="px-4 py-3">
                      <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", statusOf(a) === "Publicado" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : statusOf(a) === "Programado" ? "bg-sky-500/15 text-sky-700 dark:text-sky-400" : "bg-muted text-muted-foreground")}>
                        {statusOf(a)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" aria-label={`Editar ${a.titulo}`} onClick={() => open(a)}>
                          <PencilIcon className="size-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Borrar ${a.titulo}`} onClick={() => remove(a)}>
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

      <AutoNews state={auto} onChange={setAuto} onCreated={load} />

      <WatchAdmin products={products} />

      {/* Estrenos */}
      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Clapperboard className="size-4" />
              Qué ver esta semana
            </h2>
            <p className="text-sm text-muted-foreground">Hasta {MAX_RELEASES} estrenos, en este orden. Cada uno enlaza al producto donde se ve. Sin estrenos, la portada no muestra la sección.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" disabled={releases.length >= MAX_RELEASES} onClick={() => setReleases((list) => [...list, { titulo: "", tipo: "Serie", genero: "", dia: "", nota: "", productId: "" }])}>
              <PlusIcon className="size-4" />
              Agregar
            </Button>
            <Button onClick={saveReleases} disabled={savingReleases || JSON.stringify(releases) === savedReleases}>
              {savingReleases && <Loader2 className="size-4 animate-spin" />}
              Guardar estrenos
            </Button>
          </div>
        </div>
        {releases.length === 0 ? (
          <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aún no hay estrenos cargados.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {releases.map((r, i) => (
              <li key={r.id ?? `nuevo-${i}`} className="grid gap-2 rounded-2xl border bg-card p-3 md:grid-cols-[1.4fr_0.8fr_1fr_0.8fr_1.2fr_1.2fr_auto]">
                <Input aria-label={`Título del estreno ${i + 1}`} placeholder="Título" maxLength={60} value={r.titulo} onChange={(e) => setRelease(i, { titulo: e.target.value })} />
                <select aria-label={`Tipo del estreno ${i + 1}`} className={select} value={r.tipo} onChange={(e) => setRelease(i, { tipo: e.target.value })}>
                  {RELEASE_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <Input aria-label={`Género del estreno ${i + 1}`} placeholder="Género" maxLength={40} value={r.genero} onChange={(e) => setRelease(i, { genero: e.target.value })} />
                <Input aria-label={`Día del estreno ${i + 1}`} placeholder="Viernes" maxLength={20} value={r.dia} onChange={(e) => setRelease(i, { dia: e.target.value })} />
                <Input aria-label={`Nota del estreno ${i + 1}`} placeholder="Temporada 2 completa" maxLength={60} value={r.nota} onChange={(e) => setRelease(i, { nota: e.target.value })} />
                <select aria-label={`Dónde se ve el estreno ${i + 1}`} className={select} value={r.productId} onChange={(e) => setRelease(i, { productId: e.target.value })}>
                  <option value="">Dónde se ve…</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
                <div className="flex justify-end gap-1">
                  <Button variant="ghost" size="icon" aria-label={`Subir el estreno ${i + 1}`} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Bajar el estreno ${i + 1}`} disabled={i === releases.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Quitar el estreno ${i + 1}`} onClick={() => setReleases((list) => list.filter((_, j) => j !== i))}>
                    <TrashIcon className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog open={editing !== null} onOpenChange={(next) => !next && setEditing(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Nuevo artículo" : "Editar artículo"}</DialogTitle>
            <DialogDescription>Texto simple: un párrafo por línea. Una línea que empieza con ## es un subtítulo.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="art-title">Título</Label>
              <Input id="art-title" required maxLength={120} value={form.titulo} onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="art-summary">Resumen (se ve en la lista)</Label>
              <Input id="art-summary" required maxLength={240} value={form.resumen} onChange={(e) => setForm((f) => ({ ...f, resumen: e.target.value }))} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor="art-category">Tema</Label>
                <select id="art-category" className={select} value={form.categoria} onChange={(e) => setForm((f) => ({ ...f, categoria: e.target.value }))}>
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="art-product">Servicio del que habla</Label>
                <select id="art-product" className={select} value={form.productId} onChange={(e) => setForm((f) => ({ ...f, productId: e.target.value }))}>
                  <option value="">Ninguno</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="art-date">Fecha de publicación</Label>
                <Input id="art-date" required type="datetime-local" value={form.publicadoEn} onChange={(e) => setForm((f) => ({ ...f, publicadoEn: e.target.value }))} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="art-body">Texto</Label>
              <textarea
                id="art-body"
                required
                rows={10}
                maxLength={20000}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm leading-relaxed"
                placeholder={"Primer párrafo del artículo.\n\n## Un subtítulo\nOtro párrafo."}
                value={form.cuerpo}
                onChange={(e) => setForm((f) => ({ ...f, cuerpo: e.target.value }))}
              />
            </div>
            {editing !== "new" && (
              <div className="grid gap-1.5">
                <Label htmlFor="art-slug">Dirección</Label>
                <Input id="art-slug" className="font-mono" maxLength={80} value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))} />
                <p className="text-xs text-muted-foreground">Si la cambias, los enlaces ya compartidos dejan de funcionar.</p>
              </div>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={form.isPublicado} onChange={(e) => setForm((f) => ({ ...f, isPublicado: e.target.checked }))} />
              Publicado (con una fecha futura, aparece solo cuando llegue)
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
                {editing === "new" ? "Publicar" : "Guardar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
