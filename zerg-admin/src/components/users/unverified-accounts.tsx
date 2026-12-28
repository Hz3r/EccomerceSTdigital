"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import api from "@/lib/axios"
import { confirmAction, toast } from "@/components/feedback"
import { ShieldAlertIcon, TrashIcon } from "lucide-react"

// Cuentas con contraseña que nunca confirmaron su correo ni compraron: lo que deja un ataque de
// registros masivos. El backend vuelve a comprobar cada cuenta antes de borrarla.
interface UnverifiedAccount {
  id: string
  nombre: string
  email: string
  creadoEn: string
  lastLoginAt: string | null
  pedidos: number
  resenas: number
  /** El dominio es de un servicio de correo temporal. */
  correoTemporal: boolean
  /** Se creó junto a otras 4 o más cuentas en 10 minutos. */
  rafaga: boolean
}

const dateTime = new Intl.DateTimeFormat("es-PE", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
const suspicious = (a: UnverifiedAccount) => a.correoTemporal || a.rafaga

export function UnverifiedAccounts({ version, onDeleted }: { version: number; onDeleted: () => void }) {
  const [accounts, setAccounts] = React.useState<UnverifiedAccount[]>([])
  const [open, setOpen] = React.useState(false)
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [isDeleting, setIsDeleting] = React.useState(false)

  const load = React.useCallback(async () => {
    try {
      const res = await api.get<{ data: UnverifiedAccount[] }>("/users/unverified")
      setAccounts(res.data.data)
      return res.data.data
    } catch {
      return []
    }
  }, [])

  React.useEffect(() => {
    void load()
  }, [load, version])

  const flagged = accounts.filter(suspicious)

  const openReview = () => {
    // Llegan marcadas solo las que tienen una señal clara; el resto las decide el administrador
    setSelected(new Set(flagged.map((a) => a.id)))
    setOpen(true)
  }

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const allSelected = accounts.length > 0 && selected.size === accounts.length

  const remove = async () => {
    const ids = [...selected]
    if (ids.length === 0) return
    const ok = await confirmAction({
      title: `¿Eliminar ${ids.length} cuenta${ids.length === 1 ? "" : "s"}?`,
      description: "Se borran las cuentas y sus reseñas. Sus pedidos sin pagar quedan sin dueño. Esta acción no se puede deshacer.",
      confirmText: "Eliminar",
      destructive: true,
    })
    if (!ok) return
    setIsDeleting(true)
    try {
      // El backend acepta hasta 500 por petición
      let deleted = 0
      let skipped = 0
      for (let i = 0; i < ids.length; i += 500) {
        const res = await api.post<{ data: { deleted: number; skipped: number } }>("/users/unverified/delete", { ids: ids.slice(i, i + 500) })
        deleted += res.data.data.deleted
        skipped += res.data.data.skipped
      }
      toast.success(
        `${deleted} cuenta${deleted === 1 ? "" : "s"} eliminada${deleted === 1 ? "" : "s"}`,
        skipped > 0 ? { description: `${skipped} no se borraron porque ya confirmaron su correo o compraron.` } : undefined
      )
      const rest = await load()
      setSelected(new Set())
      if (rest.length === 0) setOpen(false)
      onDeleted()
    } catch (err) {
      toast.error((err as { response?: { data?: { message?: string } } }).response?.data?.message ?? "No se pudieron eliminar las cuentas")
    } finally {
      setIsDeleting(false)
    }
  }

  if (accounts.length === 0) return null

  return (
    <>
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlertIcon className="mt-0.5 size-5 shrink-0 text-amber-500" />
            <div>
              <p className="font-semibold">
                {accounts.length} cuenta{accounts.length === 1 ? "" : "s"} sin confirmar y sin compras
              </p>
              <p className="text-sm text-muted-foreground">
                {flagged.length > 0
                  ? `${flagged.length} con señales de registro automático (correo temporal o creadas en ráfaga).`
                  : "Ninguna tiene señales de registro automático."}
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={openReview}>
            Revisar
          </Button>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Cuentas sin confirmar y sin compras</DialogTitle>
            <DialogDescription>
              Nunca confirmaron su correo ni recibieron un pedido. Vienen marcadas las que usan un correo temporal o se crearon en ráfaga; revisa la lista antes de borrar.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[55vh] overflow-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="w-10 p-2">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todas"
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(accounts.map((a) => a.id)))}
                    />
                  </th>
                  <th className="p-2">Cuenta</th>
                  <th className="p-2">Creada</th>
                  <th className="p-2">Señales</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="p-2">
                      <input type="checkbox" aria-label={`Seleccionar ${a.email}`} checked={selected.has(a.id)} onChange={() => toggle(a.id)} />
                    </td>
                    <td className="p-2">
                      <div className="font-medium">{a.nombre}</div>
                      <div className="break-all text-xs text-muted-foreground">{a.email}</div>
                    </td>
                    <td className="whitespace-nowrap p-2 text-xs">{dateTime.format(new Date(a.creadoEn))}</td>
                    <td className="p-2">
                      <div className="flex flex-wrap gap-1">
                        {a.correoTemporal && <Badge variant="destructive">Correo temporal</Badge>}
                        {a.rafaga && <Badge variant="destructive">En ráfaga</Badge>}
                        {a.pedidos > 0 && <Badge variant="secondary">{a.pedidos} pedido{a.pedidos === 1 ? "" : "s"} sin entregar</Badge>}
                        {a.resenas > 0 && <Badge variant="secondary">{a.resenas} reseña{a.resenas === 1 ? "" : "s"}</Badge>}
                        {!a.lastLoginAt && <Badge variant="outline">Nunca ingresó</Badge>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cerrar
            </Button>
            <Button variant="destructive" onClick={remove} disabled={selected.size === 0 || isDeleting}>
              <TrashIcon className="size-4" />
              {isDeleting ? "Eliminando..." : `Eliminar ${selected.size} seleccionada${selected.size === 1 ? "" : "s"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
