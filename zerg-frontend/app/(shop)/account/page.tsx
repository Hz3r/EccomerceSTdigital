"use client";

import { Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Coins as CoinsIcon, Heart, KeyRound, LayoutDashboard, Loader2, Package, Settings, TicketPercent, User, UserPlus } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { loginHref } from "@/lib/auth-redirect";
import { assetUrl } from "@/lib/site-settings";
import { MyAccesses } from "@/components/account/my-accesses";
import { MyFavorites } from "@/components/account/my-favorites";
import { MyOrders } from "@/components/account/my-orders";
import { AccountCoupons, AccountOverview, AccountSettings, AccountSubscriptions, DemoOrders } from "@/components/account/account-sections";
import { Coins } from "@/components/rewards/coin";
import { RankBadge } from "@/components/rewards/rank-badge";
import { DEMO_ACCOUNTS } from "@/lib/demo/account-data";
import { rankProgress } from "@/lib/demo/rewards-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";
import { couponUsable } from "@/lib/demo/offers-data";
import { needsAttention } from "@/lib/demo/subscriptions-data";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { id: "resumen", label: "Resumen", icon: LayoutDashboard },
  { id: "suscripciones", label: "Suscripciones", icon: KeyRound },
  { id: "pedidos", label: "Pedidos", icon: Package },
  { id: "cupones", label: "Cupones", icon: TicketPercent },
  { id: "favoritos", label: "Favoritos", icon: Heart },
  { id: "datos", label: "Mis datos", icon: Settings },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

// Enlaces antiguos (?tab=accesos, ?tab=puntos) siguen llegando a su sección nueva
const ALIASES: Record<string, SectionId> = { accesos: "suscripciones" };
const EXTERNAL = [
  { href: "/recompensas", label: "Recompensas", icon: CoinsIcon },
  { href: "/referidos", label: "Invita y gana", icon: UserPlus },
];

const TITLES: Record<SectionId, [string, string]> = {
  resumen: ["Resumen", "Lo importante de tu cuenta, de un vistazo."],
  suscripciones: ["Mis suscripciones", "Cuánto le queda a cada plan, tus accesos y cómo renovar."],
  pedidos: ["Mis pedidos", "Tu historial de compras y su estado."],
  cupones: ["Mis cupones", "Se aplican en el carrito. Los disponibles van primero."],
  favoritos: ["Favoritos", "Los productos que guardaste con el corazón."],
  datos: ["Mis datos", "Tu perfil y los avisos que quieres recibir."],
};

function AccountBody({ real, onLogout }: { real: boolean; onLogout?: () => void }) {
  const params = useSearchParams();
  const router = useRouter();
  const requested = params.get("tab") ?? "";
  const { subscriptions, coupons } = useDemoRewards();
  const section: SectionId = SECTIONS.find((s) => s.id === requested)?.id ?? ALIASES[requested] ?? "resumen";
  const badge: Partial<Record<SectionId, number>> = { suscripciones: subscriptions.filter(needsAttention).length, cupones: coupons.filter(couponUsable).length };

  // "Mis puntos" ahora vive en el centro de recompensas
  useEffect(() => {
    if (requested === "puntos") router.replace("/recompensas");
  }, [requested, router]);

  const [title, subtitle] = TITLES[section];

  // En móvil las secciones van en una fila que se desliza: la activa se trae a la vista
  const strip = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = strip.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !active || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2 });
  }, [section]);

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[220px_1fr]">
      <nav aria-label="Secciones de tu cuenta" className="min-w-0 lg:sticky lg:top-36 lg:self-start">
        <ul ref={strip} className="relative -mx-4 flex gap-1 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <li key={id} className="shrink-0">
              <Link
                href={id === "resumen" ? "/account" : `/account?tab=${id}`}
                scroll={false}
                aria-current={section === id ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  section === id ? "bg-brand/15 text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span className="whitespace-nowrap">{label}</span>
                {badge[id] ? (
                  <span className={cn("ml-auto rounded-full px-1.5 text-[11px] font-bold", id === "suscripciones" ? "bg-orange-500 text-white" : "bg-brand text-brand-ink")}>{badge[id]}</span>
                ) : null}
              </Link>
            </li>
          ))}
          <li aria-hidden className="mx-1 w-px shrink-0 bg-border lg:mx-0 lg:my-2 lg:h-px lg:w-auto" />
          {EXTERNAL.map(({ href, label, icon: Icon }) => (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <Icon className="size-4 shrink-0" />
                <span className="whitespace-nowrap">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0">
        <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
        <p className="mb-4 text-sm text-muted-foreground">{subtitle}</p>
        {section === "resumen" && <AccountOverview />}
        {section === "suscripciones" && (
          <div className="space-y-6">
            <AccountSubscriptions />
            {real && (
              <div>
                <h3 className="font-bold">Mis accesos</h3>
                <p className="text-sm text-muted-foreground">Usuarios, contraseñas y perfiles de tus servicios. No los compartas con nadie.</p>
                <MyAccesses />
              </div>
            )}
          </div>
        )}
        {section === "pedidos" && (real ? <MyOrders /> : <DemoOrders />)}
        {section === "cupones" && <AccountCoupons />}
        {section === "favoritos" && <MyFavorites />}
        {section === "datos" && <AccountSettings onLogout={onLogout} />}
      </div>
    </div>
  );
}

export default function AccountPage() {
  const { user, isLoading, logout } = useAuth();
  const { profile } = useDemoRewards();
  const router = useRouter();
  // Etapa visual: sin sesión real, el perfil de demostración hace de cuenta
  const demo = !user && Boolean(profile.nombre);
  const needsLogin = !isLoading && !user && !demo;

  useEffect(() => {
    if (needsLogin) router.replace(loginHref("/account"));
  }, [needsLogin, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!user && !demo) return null;

  const account = DEMO_ACCOUNTS[profile.id];
  const nombre = user?.nombre ?? profile.nombre ?? "";
  const email = user?.email ?? account?.email ?? "";
  const since = user?.creadoEn ?? account?.miembroDesde;
  const rankInfo = rankProgress(profile.gastoMes);
  const rank = rankInfo.actual;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl bg-surface-ink p-4 text-white sm:flex-nowrap sm:p-5 md:p-6">
        <span className="flex size-12 shrink-0 text-xl sm:size-16 sm:text-2xl items-center justify-center rounded-full bg-brand font-black text-brand-ink">
          {user?.avatarUrl ? <img src={assetUrl(user.avatarUrl)} alt="" className="size-full rounded-full object-cover" /> : nombre ? nombre.charAt(0).toUpperCase() : <User className="size-7" />}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-extrabold tracking-tight sm:text-2xl">{nombre}</h1>
          <p className="truncate text-sm text-white/70">
            {email}
            {since && <span className="hidden sm:inline"> · Cliente desde {new Date(since).toLocaleDateString("es-PE", { month: "long", year: "numeric" })}</span>}
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {rank && (
            <Link href="/recompensas" className="flex items-center gap-1.5 rounded-full py-0.5 pr-3 pl-1 text-xs font-black tracking-wide uppercase focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none" style={{ backgroundColor: `${rank.color}26`, color: rank.color, boxShadow: `inset 0 0 0 1px ${rank.color}` }}>
              <RankBadge rank={rankInfo.index} size={30} />
              {rank.nombre}
            </Link>
          )}
          <Link href="/recompensas" className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/15 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none">
            <Coins amount={profile.zcoins} className="text-sm" />
          </Link>
        </div>
      </header>

      <Suspense>
        <AccountBody real={Boolean(user)} onLogout={user ? logout : undefined} />
      </Suspense>
    </div>
  );
}
