"use client";

import { useState } from "react";
import { Gift, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { useCart } from "@/hooks/useCart";
import { formatPrice } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import type { Plan, Product } from "@/types";

const DESIGNS = [
  { id: "cumple", label: "Cumpleaños", emoji: "🎂", from: "#be185d", to: "#fb7185" },
  { id: "amor", label: "Con cariño", emoji: "💚", from: "#0a9e78", to: "#01f1c4" },
  { id: "gracias", label: "Gracias", emoji: "🙌", from: "#4b2fb8", to: "#c084fc" },
  { id: "fiesta", label: "Celebración", emoji: "🎉", from: "#b45309", to: "#fbbf24" },
];

/** "Regalar este plan": a quién, con qué mensaje y qué tarjeta; se paga como cualquier pedido. */
export function GiftButton({ product, plan, quantity = 1, disabled }: { product: Product; plan: Plan; quantity?: number; disabled?: boolean }) {
  const { addItem } = useCart();
  const [open, setOpen] = useState(false);
  const [design, setDesign] = useState(DESIGNS[0]);
  const [form, setForm] = useState({ para: "", whatsapp: "", mensaje: "", de: "" });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    addItem(plan, product, quantity);
    setOpen(false);
    toast.success("Regalo en tu carrito", `${product.nombre} para ${form.para}. Se lo enviamos por WhatsApp cuando pagues.`);
  };

  return (
    <>
      <Button type="button" variant="ghost" className="mt-2 h-10 w-full rounded-xl text-sm" disabled={disabled} onClick={() => setOpen(true)}>
        <Gift className="size-4 text-brand-strong" />
        Regalar este plan
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          <DialogHeader className="text-left">
            <DialogTitle className="text-lg font-extrabold">Regalar {product.nombre}</DialogTitle>
            <DialogDescription>
              {plan.duracion} · {formatPrice(plan.precio * quantity)}. Quien lo recibe no necesita cuenta: le llega una tarjeta con sus accesos.
            </DialogDescription>
          </DialogHeader>

          {/* Vista previa de la tarjeta */}
          <div className="relative overflow-hidden rounded-2xl p-5 text-white" style={{ backgroundImage: `linear-gradient(135deg, ${design.from}, ${design.to})` }} aria-label="Vista previa de la tarjeta de regalo">
            <span aria-hidden className="absolute inset-0 bg-checker opacity-20" />
            <p className="relative text-3xl">{design.emoji}</p>
            <p className="relative mt-2 text-lg font-black tracking-tight">Para {form.para || "tu persona favorita"}</p>
            <p className="relative mt-1 min-h-10 text-sm text-white/90">{form.mensaje || "Escribe un mensaje y aparecerá aquí."}</p>
            <p className="relative mt-3 text-xs font-semibold text-white/80">
              {product.nombre} · {plan.duracion}
              {form.de && ` · De ${form.de}`}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <fieldset>
              <legend className="text-sm font-semibold">Tarjeta</legend>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {DESIGNS.map((d) => (
                  <label
                    key={d.id}
                    className={cn(
                      "cursor-pointer rounded-xl border-2 py-2 text-center text-xs font-semibold has-focus-visible:ring-2 has-focus-visible:ring-ring",
                      design.id === d.id ? "border-brand bg-brand/10" : "border-border hover:border-brand/50"
                    )}
                  >
                    <input type="radio" name="tarjeta" className="sr-only" checked={design.id === d.id} onChange={() => setDesign(d)} />
                    <span aria-hidden className="block text-lg">
                      {d.emoji}
                    </span>
                    {d.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="regalo-para">Para</Label>
                <Input id="regalo-para" className="h-10 rounded-xl" placeholder="Nombre" required maxLength={40} value={form.para} onChange={(e) => setForm({ ...form, para: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="regalo-whatsapp">Su WhatsApp</Label>
                <Input
                  id="regalo-whatsapp"
                  type="tel"
                  inputMode="tel"
                  className="h-10 rounded-xl"
                  placeholder="987 654 321"
                  required
                  pattern="\+?[0-9 \-]{9,20}"
                  title="Escribe el número de WhatsApp, ej. 987 654 321"
                  value={form.whatsapp}
                  onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="regalo-mensaje">Mensaje (opcional)</Label>
              <textarea
                id="regalo-mensaje"
                rows={2}
                maxLength={140}
                placeholder="¡Feliz cumpleaños! Para que no te pierdas ningún estreno."
                className="w-full rounded-xl border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                value={form.mensaje}
                onChange={(e) => setForm({ ...form, mensaje: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="regalo-de">De parte de (opcional)</Label>
              <Input id="regalo-de" className="h-10 rounded-xl" placeholder="Tu nombre" maxLength={40} value={form.de} onChange={(e) => setForm({ ...form, de: e.target.value })} />
            </div>
            <Button type="submit" className="h-11 w-full rounded-xl font-semibold">
              <Send className="size-4" />
              Agregar regalo al carrito · {formatPrice(plan.precio * quantity)}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
