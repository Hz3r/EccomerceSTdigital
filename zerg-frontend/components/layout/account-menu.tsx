"use client";

import Link from "next/link";
import { CalendarCheck, ChevronDown, Gift, Heart, KeyRound, LogOut, Package, TicketPercent, UserRound, Users, type LucideIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CountUp } from "@/components/ui/count-up";
import { CoinIcon, formatCoins } from "@/components/rewards/coin";
import { formatPrice } from "@/lib/catalog";
import { couponUsable } from "@/lib/demo/offers-data";
import { RANKS, checkInReward, rankProgress } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { needsAttention } from "@/lib/demo/subscriptions-data";
import { assetUrl } from "@/lib/site-settings";
import { cn } from "@/lib/utils";

type Tone = "neutral" | "warn" | "ok" | "gold";
const TONES: Record<Tone, string> = {
  neutral: "bg-muted text-foreground",
  warn: "bg-orange-500/12 text-orange-700 dark:text-orange-300",
  ok: "bg-brand/15 text-brand-strong",
  gold: "bg-brand-yellow/25 text-foreground",
};

function Row({ href, icon: Icon, label, badge, tone = "neutral" }: { href: string; icon: LucideIcon; label: string; badge?: string; tone?: Tone }) {
  return (
    <DropdownMenuItem render={<Link href={href} />} className="gap-3 py-2">
      <Icon className="size-4" />
      <span className="flex-1 font-medium">{label}</span>
      {badge && <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap tabular-nums", TONES[tone])}>{badge}</span>}
    </DropdownMenuItem>
  );
}

/**
 * Menú de cuenta de la cabecera: el avatar lleva el saldo de Zcoins y abre la lista con todo lo del
 * cliente (pedidos, accesos, cupones, recompensas). Un punto naranja avisa si hay algo por renovar.
 */
export function AccountMenu({ user, onLogout }: { user?: { nombre: string; email: string; avatarUrl?: string | null } | null; onLogout?: () => void }) {
  const { profile, subscriptions, coupons } = useDemoRewards();
  const name = user?.nombre || profile.nombre;
  if (!name) return null;
  const inProgram = Boolean(profile.nombre);
  const expiring = subscriptions.filter(needsAttention).length;
  const usable = coupons.filter(couponUsable).length;
  const progress = rankProgress(profile.gastoMes);
  const rank = progress.actual ?? RANKS[0];
  const reward = checkInReward(profile.racha);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Mi cuenta (${name})${expiring > 0 ? `: ${expiring} por renovar` : ""}`}
        className="flex h-10 items-center gap-2 rounded-full border bg-card py-1 pr-2 pl-1 text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:pr-2.5"
      >
        <span className="relative">
          <Avatar size="sm">
            {user?.avatarUrl && <AvatarImage src={assetUrl(user.avatarUrl)} alt="" />}
            <AvatarFallback className="bg-brand font-semibold text-brand-ink">{name.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          {expiring > 0 && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-orange-500 ring-2 ring-card" />}
        </span>
        {inProgram && (
          <span className="flex items-center gap-1.5 font-semibold tabular-nums">
            <CoinIcon />
            <CountUp value={profile.zcoins} format={formatCoins} />
          </span>
        )}
        <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl p-2">
        <div className="flex items-center gap-3 px-2 pt-1.5 pb-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-base font-bold text-brand-ink">{name.charAt(0).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold">{name}</p>
            {inProgram && rank ? (
              <>
                <p className="text-xs leading-snug text-muted-foreground">
                  Rango {rank.nombre}
                  {progress.siguiente && (
                    <>
                      {" · "}
                      <span className="whitespace-nowrap">faltan {formatPrice(progress.falta)} para {progress.siguiente.nombre}</span>
                    </>
                  )}
                </p>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${Math.round(progress.avance * 100)}%` }} />
                </div>
              </>
            ) : (
              user?.email && <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            )}
          </div>
        </div>
        <DropdownMenuSeparator />
        <Row href="/account?tab=pedidos" icon={Package} label="Mis pedidos" />
        <Row href="/suscripciones" icon={KeyRound} label="Mis accesos" badge={expiring > 0 ? `${expiring} por renovar` : undefined} tone="warn" />
        <Row href="/cupones" icon={TicketPercent} label="Mis cupones" badge={usable > 0 ? String(usable) : undefined} />
        <Row href="/account?tab=favoritos" icon={Heart} label="Favoritos" />
        {inProgram && (
          <>
            <DropdownMenuSeparator />
            <Row href="/recompensas" icon={Gift} label="Recompensas" badge={`${formatCoins(profile.zcoins)} Z`} tone="gold" />
            <Row href="/recompensas#misiones-title" icon={CalendarCheck} label="Check-in de hoy" badge={profile.checkInHoy ? "Hecho" : `+${reward}`} tone={profile.checkInHoy ? "neutral" : "ok"} />
            <Row href="/referidos" icon={Users} label="Invita y gana" />
          </>
        )}
        <DropdownMenuSeparator />
        <Row href="/account?tab=datos" icon={UserRound} label="Mis datos" />
        {onLogout && (
          <DropdownMenuItem variant="destructive" onClick={onLogout} className="gap-3 py-2">
            <LogOut className="size-4" />
            <span className="font-medium">Cerrar sesión</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
