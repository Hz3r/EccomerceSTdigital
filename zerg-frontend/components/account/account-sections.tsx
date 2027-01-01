"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarCheck, Check, CheckCircle2, Clock, Flame, Gift, Package, RefreshCw, Send, TicketPercent, Trophy, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { Coins, formatCoins } from "@/components/rewards/coin";
import { CouponTicket } from "@/components/offers/coupon-ticket";
import { SubscriptionCard } from "@/components/renewal/subscription-card";
import { RenewDialog } from "@/components/renewal/renew-dialog";
import { formatPrice } from "@/lib/catalog";
import { DEMO_ACCOUNTS, DEMO_ORDERS, NOTIFICATION_CHANNELS, NOTIFICATION_TOPICS, type DemoOrder } from "@/lib/demo/account-data";
import { REFERRAL_REWARD, BADGES } from "@/lib/demo/community-data";
import { couponUsable } from "@/lib/demo/offers-data";
import { COIN, WEEKLY_MISSIONS, checkInReward, rankProgress } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { needsAttention, productOf, statusText, type DemoSubscription } from "@/lib/demo/subscriptions-data";
import { cn } from "@/lib/utils";
import api from "@/lib/axios";
import { USE_MOCKS } from "@/lib/api";
import { apiErrorMessage } from "@/lib/auth-redirect";
import { useAuth } from "@/hooks/useAuth";
import { PhoneVerify } from "@/components/security/phone-verify";
import { ONBOARDING } from "@/lib/demo/content-data";

const day = (iso: string) => new Date(iso).toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" });

function Card({ title, href, linkLabel = "Ver todo", children, className }: { title: string; href?: string; linkLabel?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-3xl border bg-card p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-bold">{title}</h3>
        {href && (
          <Link href={href} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-strong hover:underline">
            {linkLabel}
            <ArrowRight className="size-3.5" />
          </Link>
        )}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

const ORDER_STATE: Record<DemoOrder["estado"], { icon: typeof Clock; className: string }> = {
  "En revisión": { icon: Clock, className: "bg-brand-yellow/20 text-foreground" },
  Enviado: { icon: Send, className: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  Completado: { icon: CheckCircle2, className: "bg-brand/15 text-brand-strong" },
};

function OrderRow({ order }: { order: DemoOrder }) {
  const state = ORDER_STATE[order.estado];
  const Icon = state.icon;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <span className="font-mono">{order.numero}</span>
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", state.className)}>
            <Icon className="size-3" />
            {order.estado}
          </span>
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {order.items.join(" · ")} · {day(order.fecha)}
        </p>
      </div>
      <div className="text-right">
        <p className="text-sm font-bold tabular-nums">{formatPrice(order.total)}</p>
        <Coins amount={order.zcoins} signed className={cn("text-xs", order.estado === "En revisión" ? "text-muted-foreground" : "text-brand-strong")} iconClassName="size-3" />
      </div>
    </li>
  );
}

/** Pedidos de ejemplo del perfil de demostración. */
export function DemoOrders({ limit }: { limit?: number }) {
  const { profile } = useDemoRewards();
  const orders = (DEMO_ORDERS[profile.id] ?? []).slice(0, limit);
  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-3xl border border-dashed px-6 py-10 text-center">
        <Package className="size-8 text-muted-foreground" />
        <p className="mt-3 font-bold">Aún no tienes pedidos</p>
        <Button className="mt-4 rounded-xl" render={<Link href="/products" />} nativeButton={false}>
          Ver productos
        </Button>
      </div>
    );
  }
  return <ul className="divide-y rounded-2xl border bg-card">{orders.map((order) => <OrderRow key={order.numero} order={order} />)}</ul>;
}

/** Resumen de la cuenta: lo urgente primero (renovaciones), luego recompensas, cupones, invitados y pedidos. */
export function AccountOverview() {
  const { profile, subscriptions, coupons, checkIn, referrals, community } = useDemoRewards();
  const [renewing, setRenewing] = useState<DemoSubscription | null>(null);
  const progress = rankProgress(profile.gastoMes);
  const urgent = subscriptions.filter(needsAttention).sort((a, b) => a.diasRestantes - b.diasRestantes);
  const usable = coupons.filter(couponUsable).sort((a, b) => a.dias - b.dias);
  const missions = WEEKLY_MISSIONS.filter((m) => (profile.misiones[m.id] ?? 0) >= m.meta).length;
  const badges = community.insignias.length;

  const claim = () => {
    const earned = checkIn();
    if (earned > 0) toast.success(`+${formatCoins(earned)} ${COIN}`, `Día ${profile.racha + 1} de tu racha.`);
  };

  return (
    <div className="space-y-4">
      {urgent.length > 0 && (
        <section aria-labelledby="urgente-title" className="rounded-3xl border bg-card p-5">
          <h3 id="urgente-title" className="flex items-center gap-2 font-bold">
            <RefreshCw className="size-4 text-orange-500" />
            {urgent.length === 1 ? "Tienes 1 suscripción por renovar" : `Tienes ${urgent.length} suscripciones por renovar`}
          </h3>
          <ul className="mt-3 space-y-2">
            {urgent.slice(0, 3).map((sub) => (
              <li key={sub.id} className="flex items-center justify-between gap-3 rounded-2xl bg-background/70 px-3 py-2">
                <span className="min-w-0 text-sm">
                  <b className="block truncate">{productOf(sub).nombre}</b>
                  <span className="text-xs text-muted-foreground">{statusText(sub.diasRestantes)}</span>
                </span>
                <Button size="sm" variant="outline" className="h-8 shrink-0 rounded-lg border-orange-500/60 font-semibold text-orange-600 hover:bg-orange-500/10 hover:text-orange-600 dark:text-orange-400" onClick={() => setRenewing(sub)}>
                  {sub.diasRestantes < 0 ? "Reactivar" : "Renovar"}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Temporada" href="/recompensas" linkLabel="Ir a recompensas">
          <p className="text-2xl font-black tracking-tight uppercase" style={{ color: progress.actual?.color }}>
            {progress.actual?.nombre ?? "Sin rango"}
          </p>
          <div role="progressbar" aria-label="Avance al siguiente rango" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.avance * 100)} className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
            <div className="bar-fill h-full rounded-full" style={{ width: `${progress.avance * 100}%`, backgroundColor: (progress.siguiente ?? progress.actual)?.color }} />
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {progress.siguiente ? (
              <>
                Te faltan <b className="text-foreground">{formatPrice(progress.falta)}</b> para {progress.siguiente.nombre}
              </>
            ) : (
              "Estás en el rango más alto."
            )}
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-muted/60 px-1 py-2">
              <dd className="text-sm font-black tabular-nums">{formatCoins(profile.zcoins)}</dd>
              <dt className="text-[11px] text-muted-foreground">{COIN}</dt>
            </div>
            <div className="rounded-xl bg-muted/60 px-1 py-2">
              <dd className="text-sm font-black tabular-nums">{WEEKLY_MISSIONS.length > 0 ? `${missions}/${WEEKLY_MISSIONS.length}` : usable.length}</dd>
              <dt className="text-[11px] text-muted-foreground">{WEEKLY_MISSIONS.length > 0 ? "Misiones" : "Cupones"}</dt>
            </div>
            <div className="rounded-xl bg-muted/60 px-1 py-2">
              <dd className="text-sm font-black tabular-nums">
                {badges}/{BADGES.length}
              </dd>
              <dt className="text-[11px] text-muted-foreground">Insignias</dt>
            </div>
          </dl>
        </Card>

        <Card title="Racha diaria">
          <div className="flex items-center gap-3">
            <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl", profile.racha > 0 ? "bg-orange-500/15 text-orange-500" : "bg-muted text-muted-foreground")}>
              <Flame className="size-6" />
            </span>
            <p className="flex-1 leading-tight">
              <span className="text-2xl font-black tabular-nums">{profile.racha}</span> <span className="font-semibold">{profile.racha === 1 ? "día" : "días"}</span>
              <span className="block text-xs text-muted-foreground">{profile.checkInHoy ? "Check-in de hoy reclamado" : "Reclama hoy para no perderla"}</span>
            </p>
          </div>
          {profile.checkInHoy ? (
            <p className="mt-4 flex h-10 items-center justify-center gap-1.5 rounded-xl bg-brand/15 text-sm font-bold text-brand-strong">
              <Check className="size-4" />
              Vuelve mañana
            </p>
          ) : (
            <Button className="mt-4 h-10 w-full rounded-xl bg-brand-yellow font-bold text-brand-ink hover:bg-brand-yellow/85" onClick={claim}>
              <CalendarCheck className="size-4" />
              Reclamar +{checkInReward(profile.racha + 1)} {COIN}
            </Button>
          )}
          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Trophy className="size-3.5 text-brand-yellow" />A los 7 días seguidos ganas 50 {COIN} extra.
          </p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title={`Cupones disponibles (${usable.length})`} href="/account?tab=cupones">
          {usable.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <TicketPercent className="size-4" />
              Gánalos en la ruleta y las cajas, o canjéalos con tus Zcoins.
            </p>
          ) : (
            <ul className="space-y-2">
              {usable.slice(0, 2).map((coupon) => (
                <li key={coupon.id} className="flex items-center justify-between gap-3 rounded-xl border border-dashed px-3 py-2">
                  <span className="min-w-0">
                    <b className="block truncate text-sm">{coupon.titulo}</b>
                    <span className={cn("text-xs", coupon.dias <= 3 ? "font-semibold text-orange-600 dark:text-orange-400" : "text-muted-foreground")}>
                      {coupon.dias === 0 ? "Vence hoy" : `Vence en ${coupon.dias} ${coupon.dias === 1 ? "día" : "días"}`}
                    </span>
                  </span>
                  <Button size="sm" variant="outline" className="h-8 shrink-0 rounded-lg" render={<Link href={`/cart?cupon=${coupon.codigo}`} />} nativeButton={false}>
                    Usar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Invita y gana" href="/referidos" linkLabel="Ver mis invitados">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <UserPlus className="size-4 shrink-0 text-brand-strong" />
            <span>
              {referrals && referrals.amigos.length > 0 ? (
                <>
                  <b className="text-foreground">{referrals.amigos.filter((a) => a.estado === "compró").length}</b> de {referrals.amigos.length} invitados ya compraron.
                </>
              ) : (
                "Aún no invitas a nadie."
              )}{" "}
              Ganas {formatCoins(REFERRAL_REWARD.tu)} {COIN} por cada amigo.
            </span>
          </p>
          {referrals?.codigo && (
            <p className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm">
              <span className="text-muted-foreground">Tu código</span>
              <span className="font-mono font-bold">{referrals.codigo}</span>
            </p>
          )}
        </Card>
      </div>

      <Card title="Últimos pedidos" href="/account?tab=pedidos">
        <DemoOrders limit={2} />
      </Card>

      <RenewDialog sub={renewing} onClose={() => setRenewing(null)} />
    </div>
  );
}

/** Suscripciones dentro de la cuenta (las mismas tarjetas de /suscripciones). */
export function AccountSubscriptions() {
  const { subscriptions } = useDemoRewards();
  const [renewing, setRenewing] = useState<DemoSubscription | null>(null);
  const sorted = [...subscriptions].sort((a, b) => a.diasRestantes - b.diasRestantes);
  if (sorted.length === 0) {
    return <p className="rounded-3xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">Cuando compres un plan aparecerá aquí con su fecha de vencimiento.</p>;
  }
  return (
    <div className="space-y-3">
      {sorted.map((sub) => (
        <SubscriptionCard key={sub.id} sub={sub} onRenew={setRenewing} />
      ))}
      <RenewDialog sub={renewing} onClose={() => setRenewing(null)} />
    </div>
  );
}

/** Cupones dentro de la cuenta: los disponibles primero. */
export function AccountCoupons() {
  const { coupons } = useDemoRewards();
  const sorted = [...coupons].sort((a, b) => Number(couponUsable(b)) - Number(couponUsable(a)) || a.dias - b.dias);
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {sorted.length === 0 && <p className="rounded-3xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground xl:col-span-2">Aún no tienes cupones. Gánalos en la ruleta, las cajas y las misiones.</p>}
      {sorted.map((coupon) => (
        <CouponTicket key={coupon.id} coupon={coupon} />
      ))}
      <Button variant="outline" className="justify-self-start rounded-xl xl:col-span-2" render={<Link href="/cupones" />} nativeButton={false}>
        <Gift className="size-4" />
        Canjear un código
      </Button>
    </div>
  );
}

/** Mis datos de una cuenta real: nombre, correo y WhatsApp verificado. Todo lo que se ve se guarda de verdad. */
function RealAccountSettings({ onLogout }: { onLogout?: () => void }) {
  const { user, refreshUser } = useAuth();
  const [nombre, setNombre] = useState(user?.nombre ?? "");
  const [telefono, setTelefono] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (!user) return null;
  const whatsappBonus = ONBOARDING.find((s) => s.id === "whatsapp")?.premio ?? 0;
  const digits = telefono.replace(/\D/g, "");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.put("/auth/profile", { nombre });
      await refreshUser();
      toast.success("Datos guardados");
    } catch (err) {
      setError(apiErrorMessage(err, "No pudimos guardar tus datos. Inténtalo de nuevo."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={save} className="rounded-3xl border bg-card p-5">
        <h3 className="font-bold">Tus datos</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="datos-nombre">Nombre</Label>
            <Input id="datos-nombre" className="h-10 rounded-xl" autoComplete="name" required minLength={2} maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="datos-correo">Correo</Label>
            <Input id="datos-correo" className="h-10 rounded-xl" value={user.email} readOnly aria-describedby="datos-correo-nota" />
            <p id="datos-correo-nota" className={cn("flex items-center gap-1 text-xs", user.emailVerificado === false ? "text-muted-foreground" : "text-brand-strong")}>
              {user.emailVerificado === false ? (
                "Aún sin confirmar. Te pediremos el código al comprar."
              ) : (
                <>
                  <BadgeCheck className="size-3.5" />
                  Verificado
                </>
              )}
            </p>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={saving || nombre.trim() === user.nombre} className="mt-5 h-10 rounded-xl px-5 font-semibold">
          {saving ? "Guardando…" : "Guardar cambios"}
        </Button>
      </form>

      <section aria-labelledby="datos-wa-title" className="rounded-3xl border bg-card p-5">
        <h3 id="datos-wa-title" className="font-bold">
          WhatsApp
        </h3>
        {user.telefonoVerificado ? (
          <p className="mt-2 flex items-center gap-1.5 text-sm">
            <BadgeCheck className="size-4 text-brand-strong" />
            <span className="font-mono">+{user.telefonoVerificado.replace(/^\+/, "")}</span>
            <span className="text-muted-foreground">· verificado</span>
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Confírmalo con un código: ahí te avisamos de tus pedidos{whatsappBonus > 0 ? ` y ganas ${formatCoins(whatsappBonus)} ${COIN}` : ""}.
            </p>
            <div className="mt-3 max-w-sm space-y-1.5">
              <Label htmlFor="datos-whatsapp">Tu número</Label>
              <Input id="datos-whatsapp" type="tel" inputMode="tel" autoComplete="tel" className="h-10 rounded-xl" placeholder="987 654 321" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
            </div>
            {digits.length >= 9 && (
              <div className="mt-3 max-w-xl">
                <PhoneVerify telefono={telefono} onVerified={() => void refreshUser().then(() => toast.success("WhatsApp verificado"))} />
              </div>
            )}
          </>
        )}
      </section>

      {onLogout && (
        <Button variant="outline" className="h-11 w-full rounded-xl" onClick={onLogout}>
          Cerrar sesión
        </Button>
      )}
    </div>
  );
}

/** Mis datos: con backend, los de la cuenta; sin él, la pantalla de ejemplo. */
export function AccountSettings({ onLogout }: { onLogout?: () => void }) {
  return USE_MOCKS ? <DemoAccountSettings onLogout={onLogout} /> : <RealAccountSettings onLogout={onLogout} />;
}

/** Ejemplo (sin backend): perfil, WhatsApp, cumpleaños y qué avisos recibir por cada canal. */
function DemoAccountSettings({ onLogout }: { onLogout?: () => void }) {
  const { profile } = useDemoRewards();
  const account = DEMO_ACCOUNTS[profile.id];
  const [form, setForm] = useState({ nombre: profile.nombre ?? "", whatsapp: account?.whatsapp ?? "", cumple: account?.cumple ?? "" });
  // Todo encendido por defecto, salvo novedades por WhatsApp (para no saturar ese canal)
  const [prefs, setPrefs] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NOTIFICATION_TOPICS.flatMap((t) => NOTIFICATION_CHANNELS.map((c) => [`${t.id}:${c}`, !(t.id === "novedades" && c === "WhatsApp")])))
  );

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success("Datos guardados", form.cumple && !account?.cumple ? "Te llegará un cupón el día de tu cumpleaños." : undefined);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={save} className="rounded-3xl border bg-card p-5">
        <h3 className="font-bold">Tus datos</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="datos-nombre">Nombre</Label>
            <Input id="datos-nombre" className="h-10 rounded-xl" autoComplete="name" required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="datos-correo">Correo</Label>
            <Input id="datos-correo" className="h-10 rounded-xl" value={account?.email ?? ""} readOnly aria-describedby="datos-correo-nota" />
            <p id="datos-correo-nota" className="flex items-center gap-1 text-xs text-brand-strong">
              <BadgeCheck className="size-3.5" />
              Verificado
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="datos-whatsapp">WhatsApp</Label>
            <Input
              id="datos-whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              className="h-10 rounded-xl"
              placeholder="987 654 321"
              value={form.whatsapp}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
            />
            {account?.whatsappVerificado && form.whatsapp === account.whatsapp ? (
              <p className="flex items-center gap-1 text-xs text-brand-strong">
                <BadgeCheck className="size-3.5" />
                Verificado
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Verifícalo con un código y gana 100 {COIN}.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="datos-cumple">Cumpleaños</Label>
            <Input id="datos-cumple" type="date" autoComplete="bday" className="h-10 rounded-xl" value={form.cumple} onChange={(e) => setForm({ ...form, cumple: e.target.value })} />
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Gift className="size-3.5 text-brand-strong" />
              Cada año te regalamos un cupón ese día.
            </p>
          </div>
        </div>
        <Button type="submit" className="mt-5 h-10 rounded-xl px-5 font-semibold">
          Guardar cambios
        </Button>
      </form>

      <section aria-labelledby="avisos-pref-title" className="rounded-3xl border bg-card p-5">
        <h3 id="avisos-pref-title" className="font-bold">
          Avisos
        </h3>
        <p className="text-sm text-muted-foreground">Elige qué quieres recibir y por dónde.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="pb-2 font-semibold">
                  Tema
                </th>
                {NOTIFICATION_CHANNELS.map((channel) => (
                  <th key={channel} scope="col" className="w-12 pb-2 text-center text-[11px] font-semibold sm:w-20 sm:text-xs">
                    {channel === "WhatsApp" ? <><span className="sm:hidden">WApp</span><span className="hidden sm:inline">WhatsApp</span></> : channel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {NOTIFICATION_TOPICS.map((topic) => {
                const locked = "fijo" in topic && topic.fijo;
                return (
                  <tr key={topic.id}>
                    <th scope="row" className="py-3 pr-3 text-left font-normal">
                      <span className="font-semibold">{topic.titulo}</span>
                      <span className="block text-xs text-muted-foreground">
                        {topic.texto}
                        {locked && " Siempre activo por al menos un canal."}
                      </span>
                    </th>
                    {NOTIFICATION_CHANNELS.map((channel) => {
                      const key = `${topic.id}:${channel}`;
                      // El aviso de vencimiento no se puede apagar del todo: WhatsApp queda fijo
                      const fixed = locked && channel === "WhatsApp";
                      return (
                        <td key={channel} className="py-3 text-center">
                          <input
                            type="checkbox"
                            className="size-4 accent-brand disabled:opacity-60"
                            aria-label={`${topic.titulo} por ${channel}`}
                            checked={fixed || prefs[key]}
                            disabled={fixed}
                            onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {onLogout && (
        <Button variant="outline" className="h-11 w-full rounded-xl" onClick={onLogout}>
          Cerrar sesión
        </Button>
      )}
    </div>
  );
}
