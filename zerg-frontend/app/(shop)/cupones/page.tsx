"use client";

import { useState } from "react";
import Link from "next/link";
import { Gift, TicketPercent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { CouponTicket } from "@/components/offers/coupon-ticket";
import { couponUsable, isExpired } from "@/lib/demo/offers-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "disponibles", label: "Disponibles" },
  { id: "usados", label: "Usados" },
  { id: "vencidos", label: "Vencidos" },
] as const;

// Mis cupones: los que el cliente ganó o recibió, y dónde canjear un código secreto.
export default function CouponsPage() {
  const { profile, coupons, claimCode } = useDemoRewards();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("disponibles");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const groups = {
    disponibles: coupons.filter(couponUsable).sort((a, b) => a.dias - b.dias),
    usados: coupons.filter((c) => c.estado === "usado"),
    vencidos: coupons.filter((c) => c.estado !== "usado" && isExpired(c)),
  };
  const rows = groups[tab];

  const claim = (e: React.FormEvent) => {
    e.preventDefault();
    const problem = claimCode(code);
    setError(problem ?? "");
    if (!problem) {
      toast.success("Cupón guardado", `${code.trim().toUpperCase()} ya está en tus cupones disponibles.`);
      setCode("");
      setTab("disponibles");
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Mis cupones</h1>
      <p className="mt-1 text-sm text-muted-foreground">Lo que ganaste en juegos, misiones y campañas. Se aplican en el carrito.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
      <div>
      <div role="tablist" aria-label="Mis cupones" className="grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-xl px-1 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors sm:text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              tab === t.id ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label} <span className="tabular-nums opacity-70">({groups[t.id].length})</span>
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 flex flex-col items-center rounded-3xl border border-dashed px-6 py-12 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-brand/15 text-brand-strong">
            <TicketPercent className="size-6" />
          </span>
          <p className="mt-4 font-bold">
            {!profile.nombre ? "Inicia sesión para ver tus cupones" : tab === "disponibles" ? "No tienes cupones disponibles" : tab === "usados" ? "Aún no usaste ningún cupón" : "No tienes cupones vencidos"}
          </p>
          {tab === "disponibles" && (
            <>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">Gánalos en la caja de cupones, la ruleta y las misiones de la temporada.</p>
              <Button className="mt-5 rounded-xl" render={<Link href={profile.nombre ? "/recompensas" : "/login?redirect=%2Fcupones"} />} nativeButton={false}>
                {profile.nombre ? "Ir a recompensas" : "Ingresar"}
              </Button>
            </>
          )}
        </div>
      ) : (
        <ul className="mt-4 grid gap-3 xl:grid-cols-2">
          {rows.map((coupon) => (
            <li key={coupon.id}>
              <CouponTicket coupon={coupon} />
            </li>
          ))}
        </ul>
      )}
      </div>

      {/* Columna lateral: canjear un código y cómo conseguir más. En móvil va después de los cupones. */}
      <aside className="space-y-4 self-start lg:sticky lg:top-36">
      <form onSubmit={claim} className="rounded-3xl border bg-card p-5">
        <label htmlFor="codigo-secreto" className="flex items-center gap-2 font-bold">
          <Gift className="size-4 text-brand-strong" />
          ¿Tienes un código?
        </label>
        <p className="text-sm text-muted-foreground">Los publicamos en nuestras redes y en el boletín. Escríbelo para guardarlo aquí.</p>
        <div className="mt-3 flex gap-2">
          <Input
            id="codigo-secreto"
            placeholder="Ej. TIKTOK5"
            autoCapitalize="characters"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "codigo-error" : undefined}
            className="h-11 rounded-xl font-mono uppercase"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setError("");
            }}
          />
          <Button type="submit" className="h-11 rounded-xl px-5 font-semibold">
            Canjear
          </Button>
        </div>
        {error && (
          <p id="codigo-error" role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </form>

        <div className="rounded-3xl bg-brand-mint p-5 ring-1 ring-brand/15">
          <h2 className="font-bold">Consigue más cupones</h2>
          <p className="mt-1 text-sm text-muted-foreground">Salen en la caja de cupones, la ruleta y las misiones de la temporada.</p>
          <Button variant="outline" className="mt-3 rounded-xl" render={<Link href="/recompensas" />} nativeButton={false}>
            Ir a recompensas
          </Button>
        </div>
      </aside>
      </div>
    </div>
  );
}
