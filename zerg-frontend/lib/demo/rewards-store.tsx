"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DEMO_PROFILES, applyLiveMissions, applyLiveRules, checkInReward, type DemoProfile, type HistoryEntry, type Reward } from "./rewards-data";
import { DEMO_SUBSCRIPTIONS, type DemoSubscription, applyLiveRenewalBonus } from "./subscriptions-data";
import { USE_MOCKS, claimCoupon, getMyCoupons, getMySubscriptions, buyRaffleTickets, getCommunity, getContent, getReferrals, getOffers, getRaffles, loyaltyCheckIn, playGame as playGameApi, quoteCoupon, redeemCouponReward, type GameResult } from "@/lib/api";
import { applyLiveGames, applyLiveRaffles } from "./games-data";
import { getLoyaltyRules, useLoyalty } from "@/lib/loyalty";
import { toast } from "@/components/ui/toast";
import { apiErrorMessage } from "@/lib/auth-redirect";
import { useAuth } from "@/hooks/useAuth";
import { DEMO_REFERRALS, EMPTY_COMMUNITY, applyLiveArticles, applyLiveCommunityRules, applyLiveReferralRules, demoCommunity, toCommunityState, toReferralState, type CommunityState, type ReferralState } from "./community-data";
import { applyLiveOnboarding, applyLiveReleases } from "./content-data";
import { CODE_OF_DAY, applyLiveOffers, DEMO_COUPONS, SECRET_CODES, couponDiscount, couponUsable, isExpired, type Coupon } from "./offers-data";

// Cupones: con backend (sin NEXT_PUBLIC_USE_MOCKS) son los reales de la cuenta; el resto sigue de ejemplo.
// Estado de demostración de recompensas: el perfil elegido y lo que el visitante "hace" (check-in, canjes).
// Vive solo en este navegador; al cambiar de perfil o recargar vuelve a los datos de ejemplo.

const KEY = "zerg:demo-perfil";
// El cupón del carrito se recuerda en esta pestaña: recargar o ir directo al checkout no lo pierde
const COUPON_KEY = "zerg:cupon";

interface DemoRewards {
  /** Cambia cuando llegan del servidor las reglas o los sorteos */
  liveVersion: string;
  profile: DemoProfile;
  profiles: DemoProfile[];
  setProfile: (id: string) => void;
  /** Reclama el check-in de hoy. Devuelve los Zcoins ganados (0 si ya estaba reclamado). */
  checkIn: () => number;
  /** Canjea una recompensa. Devuelve false si no alcanza el saldo. */
  redeem: (reward: Reward, resultado?: string) => boolean;
  /** Con backend: cambia Zcoins por un cupón real. Devuelve el motivo si no se puede. */
  redeemCoupon: (reward: Reward) => Promise<string | null>;
  /** Con backend: juega una partida. El servidor decide el premio; devuelve el motivo si no se puede. */
  playGame: (reward: Reward) => Promise<GameResult | string>;
  /** Con backend: tras revelar el premio, muestra el saldo y los cupones reales. */
  settleGame: () => void;
  /** Con backend: compra tickets de un sorteo. Devuelve el motivo si no se puede. */
  buyTickets: (reward: Reward, cantidad: number) => Promise<string | null>;
  /** Suma Zcoins por un premio (ruleta, caja…). */
  grant: (puntos: number, titulo: string, detalle: string) => void;
  /** Ranking del mes, insignias y antigüedad: los de la cuenta con backend; los del perfil de ejemplo sin él. */
  community: CommunityState;
  /** "Invita y gana": los invitados de la cuenta con backend; los del perfil de ejemplo sin él. */
  referrals: ReferralState;
  /** Suscripciones: las de la cuenta con backend; las del perfil de ejemplo sin él. */
  subscriptions: DemoSubscription[];
  /** Vuelve a leer las suscripciones de la cuenta. */
  refreshSubscriptions: () => void;
  /** Renueva una suscripción: nuevo plan, nuevos días restantes y los Zcoins que da. */
  renewSubscription: (id: string, change: { planIndex: number; diasRestantes: number; zcoins: number; titulo: string }) => void;
  /** Hay una cuenta para guardar y usar cupones (la real con backend; el perfil de ejemplo sin él). */
  signedIn: boolean;
  /** "Mis cupones": los de la cuenta con backend; los del perfil de ejemplo sin él. */
  coupons: Coupon[];
  /** Vuelve a leer los cupones de la cuenta (tras un pedido). */
  refreshCoupons: () => void;
  /** Cupón puesto en el carrito (null si no hay). */
  appliedCoupon: Coupon | null;
  /** Aplica un código al carrito. Devuelve el motivo si no se puede. */
  applyCoupon: (codigo: string, subtotal: number) => Promise<string | null>;
  removeCoupon: () => void;
  /** Canjea un código secreto y lo guarda en "Mis cupones". Devuelve el motivo si no se puede. */
  claimCode: (codigo: string) => Promise<string | null>;
  /** Guarda en "Mis cupones" un cupón ganado en un juego o canjeado con Zcoins. */
  addCoupon: (valor: number, origen: string, minimo?: number) => void;
}

const Context = createContext<DemoRewards | null>(null);

const MOVEMENT_LABEL: Record<string, string> = {
  COMPRA: "Compra",
  BONO: "Bono",
  CANJE: "Canje",
  DEVOLUCION: "Devolución de puntos",
  REVERSA: "Pedido cancelado",
  VENCIMIENTO: "Puntos vencidos",
  AJUSTE: "Ajuste de la tienda",
};

const entry = (data: Omit<HistoryEntry, "id" | "fecha">): HistoryEntry => ({ ...data, id: `demo-${Date.now()}-${Math.round(Math.random() * 1e6)}`, fecha: new Date().toISOString() });

export function DemoRewardsProvider({ children }: { children: React.ReactNode }) {
  const [profileId, setProfileId] = useState("activo");
  const [state, setState] = useState<Record<string, DemoProfile>>(() => Object.fromEntries(DEMO_PROFILES.map((p) => [p.id, p])));

  // El perfil elegido se recuerda entre páginas (se lee tras montar para no romper la hidratación)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = localStorage.getItem(KEY);
        if (saved && DEMO_PROFILES.some((p) => p.id === saved)) setProfileId(saved);
      } catch {
        // sin almacenamiento: se queda el perfil por defecto
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const [subs, setSubs] = useState<Record<string, DemoSubscription[]>>(DEMO_SUBSCRIPTIONS);
  const [couponsByProfile, setCoupons] = useState<Record<string, Coupon[]>>(DEMO_COUPONS);
  const [appliedCoupon, setAppliedState] = useState<Coupon | null>(null);
  const setApplied = useCallback((coupon: Coupon | null) => {
    setAppliedState(coupon);
    try {
      if (coupon) sessionStorage.setItem(COUPON_KEY, JSON.stringify(coupon));
      else sessionStorage.removeItem(COUPON_KEY);
    } catch {
      // sin almacenamiento: el cupón dura mientras no se recargue
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = sessionStorage.getItem(COUPON_KEY);
        if (saved) setAppliedState(JSON.parse(saved) as Coupon);
      } catch {
        // dato ilegible: se ignora
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  const demoProfile = state[profileId] ?? DEMO_PROFILES[0];
  const demoSubscriptions = useMemo(() => subs[profileId] ?? [], [subs, profileId]);
  const demoCoupons = useMemo(() => couponsByProfile[profileId] ?? [], [couponsByProfile, profileId]);

  // Cupones reales de la cuenta
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [realCoupons, setRealCoupons] = useState<Coupon[]>([]);
  const [couponsVersion, setCouponsVersion] = useState(0);
  const refreshCoupons = useCallback(() => setCouponsVersion((v) => v + 1), []);
  useEffect(() => {
    if (USE_MOCKS) return;
    let cancelled = false;
    (userId ? getMyCoupons().catch(() => [] as Coupon[]) : Promise.resolve([] as Coupon[])).then((list) => {
      if (cancelled) return;
      setRealCoupons(list);

    });
    return () => {
      cancelled = true;
    };
  }, [userId, couponsVersion]);
  // Al cerrar sesión el cupón del carrito deja de valer (no al cargar la página, cuando la sesión aún se está leyendo)
  const hadUser = useRef(false);
  useEffect(() => {
    if (!USE_MOCKS && hadUser.current && !userId) setApplied(null);
    hadUser.current = Boolean(userId);
  }, [userId, setApplied]);
  const coupons = USE_MOCKS ? demoCoupons : realCoupons;

  // Zcoins, rango, racha e historial reales de la cuenta
  const { summary, refresh: refreshLoyalty } = useLoyalty();
  const [rulesLoaded, setRulesLoaded] = useState(false);
  useEffect(() => {
    if (USE_MOCKS) return;
    let cancelled = false;
    getLoyaltyRules().then((rules) => {
      if (cancelled || !rules) return;
      applyLiveRules(rules);
      applyLiveReferralRules(rules);
      applyLiveCommunityRules(rules);
      applyLiveOnboarding(rules);
      applyLiveRenewalBonus(rules.renovacionBonoPct);
      applyLiveGames((rules as unknown as { juegos?: Parameters<typeof applyLiveGames>[0] }).juegos ?? []);
      setRulesLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  // Ofertas, packs y código del día reales (se vuelven a leer cada 2 minutos: las unidades bajan)
  const [offersLoaded, setOffersLoaded] = useState(0);
  useEffect(() => {
    if (USE_MOCKS) return;
    let cancelled = false;
    const load = () =>
      getOffers()
        .then((data) => {
          if (cancelled) return;
          applyLiveOffers(data);
          setOffersLoaded((n) => n + 1);
        })
        .catch(() => {});
    void load();
    const timer = setInterval(load, 120_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // Novedades y estrenos reales
  const [contentLoaded, setContentLoaded] = useState(0);
  useEffect(() => {
    if (USE_MOCKS) return;
    let cancelled = false;
    getContent()
      .then((data) => {
        if (cancelled) return;
        applyLiveArticles(data.novedades);
        applyLiveReleases(data.estrenos, data.dondeVer);
      })
      // Si falla, la tienda sigue sin esas secciones
      .catch(() => applyLiveArticles([]))
      .finally(() => !cancelled && setContentLoaded((n) => n + 1));
    return () => {
      cancelled = true;
    };
  }, []);

  // Ranking del mes (lo ve cualquiera) e insignias y antigüedad de la cuenta
  const [liveCommunity, setLiveCommunity] = useState<CommunityState>(EMPTY_COMMUNITY);
  const [liveMissions, setLiveMissions] = useState<Record<string, number>>({});
  // El saldo cambia al reclamar el check-in o recibir un pedido: el avance de las misiones también
  const saldoKey = summary?.saldo ?? -1;
  useEffect(() => {
    if (USE_MOCKS) return;
    let cancelled = false;
    getCommunity(Boolean(userId))
      .then((data) => {
        if (cancelled) return;
        setLiveCommunity(toCommunityState(data));
        setLiveMissions(applyLiveMissions(data.misiones ?? []));
        // Al leerlas, el servidor paga las insignias y regalos recién conseguidos: el saldo cambió
        if (data.ganado > 0) refreshLoyalty();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId, refreshLoyalty, saldoKey]);

  // Invitados reales de la cuenta
  const [liveReferrals, setLiveReferrals] = useState<ReferralState | null>(null);
  useEffect(() => {
    if (USE_MOCKS || !userId) return;
    let cancelled = false;
    getReferrals()
      .then((data) => !cancelled && setLiveReferrals(toReferralState(data)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Sorteos: pozo, cierre y tickets del cliente
  const [rafflesVersion, setRafflesVersion] = useState(0);
  const [rafflesLoaded, setRafflesLoaded] = useState(0);
  useEffect(() => {
    if (USE_MOCKS || !userId) return;
    let cancelled = false;
    getRaffles()
      .then((list) => {
        if (cancelled) return;
        applyLiveRaffles(list);
        setRafflesLoaded((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId, rafflesVersion]);

  // Lo que ya se reclamó en esta pantalla y el servidor aún no devolvió
  const [pending, setPending] = useState<{ puntos: number; checkIn: boolean } | null>(null);
  const nombre = user?.nombre?.trim().split(/\s+/)[0] || null;
  const realProfile = useMemo<DemoProfile>(
    () => ({
      id: "cuenta",
      etiqueta: "Tu cuenta",
      nombre: userId ? (nombre ?? "Cliente") : null,
      zcoins: (summary?.saldo ?? 0) + (pending?.puntos ?? 0),
      gastoMes: summary?.gastoTemporada ?? 0,
      racha: (summary?.racha ?? 0) + (pending?.checkIn ? 1 : 0),
      checkInHoy: Boolean(summary?.checkInHoy) || Boolean(pending?.checkIn),
      misiones: liveMissions,
      historial: (summary?.movimientos ?? []).map((m) => ({
        id: m.id,
        tipo: m.puntos < 0 ? "canje" : "ganado",
        titulo: m.descripcion,
        detalle: m.referencia ? `Pedido ${m.referencia}` : MOVEMENT_LABEL[m.tipo] ?? "",
        puntos: m.puntos,
        fecha: m.creadoEn,
      })),
    }),
    [userId, nombre, summary, pending, liveMissions]
  );
  const profile = USE_MOCKS ? demoProfile : realProfile;

  // Suscripciones reales de la cuenta
  const [realSubs, setRealSubs] = useState<DemoSubscription[]>([]);
  const [subsVersion, setSubsVersion] = useState(0);
  const refreshSubscriptions = useCallback(() => setSubsVersion((v) => v + 1), []);
  useEffect(() => {
    if (USE_MOCKS) return;
    let cancelled = false;
    (userId ? getMySubscriptions().catch(() => [] as DemoSubscription[]) : Promise.resolve([] as DemoSubscription[])).then((list) => {
      if (!cancelled) setRealSubs(list);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, subsVersion]);
  const subscriptions = USE_MOCKS ? demoSubscriptions : realSubs;
  const signedIn = USE_MOCKS ? Boolean(profile.nombre) : Boolean(userId);

  const update = useCallback(
    (change: (current: DemoProfile) => DemoProfile) => setState((all) => ({ ...all, [profileId]: change(all[profileId] ?? DEMO_PROFILES[0]) })),
    [profileId]
  );

  const setProfile = useCallback((id: string) => {
    setProfileId(id);
    // Cambiar de perfil lo devuelve a su estado de ejemplo
    setState((all) => ({ ...all, [id]: DEMO_PROFILES.find((p) => p.id === id) ?? all[id] }));
    setSubs((all) => ({ ...all, [id]: DEMO_SUBSCRIPTIONS[id] ?? [] }));
    setCoupons((all) => ({ ...all, [id]: DEMO_COUPONS[id] ?? [] }));
    setApplied(null);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // sin almacenamiento
    }
  }, [setApplied]);

  const checkIn = useCallback(() => {
    if (!profile.nombre || profile.checkInHoy) return 0;
    const dia = profile.racha + 1;
    const puntos = checkInReward(dia);
    if (!USE_MOCKS) {
      // Se muestra al instante; el servidor confirma (o lo deshace si no se pudo)
      setPending({ puntos, checkIn: true });
      loyaltyCheckIn()
        .catch((err) => toast.info("No pudimos registrar tu check-in", apiErrorMessage(err, "Inténtalo de nuevo en un momento.")))
        .finally(() => {
          refreshLoyalty();
          // El saldo real llega enseguida: lo provisional se retira al mismo tiempo
          setTimeout(() => setPending(null), 600);
        });
      return puntos;
    }
    update((p) => ({
      ...p,
      racha: dia,
      checkInHoy: true,
      zcoins: p.zcoins + puntos,
      historial: [entry({ tipo: "ganado", titulo: `Check-in · día ${dia}`, detalle: "Racha diaria", puntos }), ...p.historial],
    }));
    return puntos;
  }, [profile, update, refreshLoyalty]);

  const redeemCoupon = useCallback<DemoRewards["redeemCoupon"]>(
    async (reward) => {
      if (!reward.clave) return "Este canje todavía no está disponible.";
      try {
        await redeemCouponReward(reward.clave);
        refreshLoyalty();
        refreshCoupons();
        return null;
      } catch (err) {
        refreshLoyalty();
        return apiErrorMessage(err, "No pudimos hacer el canje. Inténtalo de nuevo.");
      }
    },
    [refreshLoyalty, refreshCoupons]
  );

  const playGame = useCallback<DemoRewards["playGame"]>(async (reward) => {
    if (!reward.clave) return "Este juego todavía no está disponible.";
    try {
      const result = await playGameApi(reward.clave);
      // El saldo real ya incluye el premio: hasta revelarlo solo se muestra lo cobrado
      setPending({ puntos: -reward.costo, checkIn: false });
      return result;
    } catch (err) {
      return apiErrorMessage(err, "No pudimos iniciar la partida. Inténtalo de nuevo.");
    }
  }, []);
  const settleGame = useCallback(() => {
    refreshLoyalty();
    refreshCoupons();
    setTimeout(() => setPending(null), 600);
  }, [refreshLoyalty, refreshCoupons]);
  const buyTickets = useCallback<DemoRewards["buyTickets"]>(
    async (reward, cantidad) => {
      if (!reward.clave) return "Este sorteo todavía no está disponible.";
      try {
        await buyRaffleTickets(reward.clave, cantidad);
        return null;
      } catch (err) {
        return apiErrorMessage(err, "No pudimos comprar los tickets. Inténtalo de nuevo.");
      } finally {
        refreshLoyalty();
        setRafflesVersion((v) => v + 1);
      }
    },
    [refreshLoyalty]
  );

  const redeem = useCallback(
    (reward: Reward, resultado?: string) => {
      // Con backend solo se canjea lo que existe de verdad (redeemCoupon)
      if (!USE_MOCKS) return false;
      if (!profile.nombre || profile.zcoins < reward.costo) return false;
      update((p) => ({
        ...p,
        zcoins: p.zcoins - reward.costo,
        historial: [entry({ tipo: "canje", titulo: reward.nombre, detalle: resultado ?? reward.detalle, puntos: -reward.costo }), ...p.historial],
      }));
      return true;
    },
    [profile, update]
  );

  const grant = useCallback(
    (puntos: number, titulo: string, detalle: string) =>
      USE_MOCKS &&
      update((p) => ({ ...p, zcoins: p.zcoins + puntos, historial: [entry({ tipo: "ganado", titulo, detalle, puntos }), ...p.historial] })),
    [update]
  );

  const renewSubscription = useCallback<DemoRewards["renewSubscription"]>(
    (id, change) => {
      setSubs((all) => ({
        ...all,
        [profileId]: (all[profileId] ?? []).map((sub) =>
          sub.id === id ? { ...sub, planIndex: change.planIndex, diasRestantes: change.diasRestantes, racha: sub.diasRestantes >= 0 ? sub.racha + 1 : 1 } : sub
        ),
      }));
      if (change.zcoins > 0) grant(change.zcoins, change.titulo, "Renovación");
    },
    [profileId, grant]
  );

  const applyCoupon = useCallback<DemoRewards["applyCoupon"]>(
    async (codigo, subtotal) => {
      const code = codigo.trim().toUpperCase();
      if (!code) return "Escribe un código.";
      if (!USE_MOCKS) {
        if (!userId) return "Inicia sesión para usar un cupón.";
        try {
          setApplied((await quoteCoupon(code, subtotal)).cupon);
          return null;
        } catch (err) {
          return apiErrorMessage(err, "No pudimos comprobar ese código. Inténtalo de nuevo.");
        }
      }
      const coupon = coupons.find((c) => c.codigo === code) ?? (CODE_OF_DAY && code === CODE_OF_DAY.codigo ? CODE_OF_DAY : (SECRET_CODES[code] ?? null));
      if (!coupon) return "Ese código no existe. Revisa que esté bien escrito.";
      if (coupon.estado === "usado") return "Ese cupón ya fue usado.";
      if (isExpired(coupon)) return "Ese cupón ya venció.";
      if (subtotal < coupon.minimo) return `Este cupón pide una compra mínima de S/ ${coupon.minimo}. Te faltan S/ ${(coupon.minimo - subtotal).toFixed(2)}.`;
      setApplied(coupon);
      return null;
    },
    [coupons, userId, setApplied]
  );
  const removeCoupon = useCallback(() => setApplied(null), [setApplied]);

  const claimCode = useCallback<DemoRewards["claimCode"]>(
    async (codigo) => {
      const code = codigo.trim().toUpperCase();
      if (!signedIn) return "Inicia sesión para guardar cupones.";
      if (!code) return "Escribe un código.";
      if (!USE_MOCKS) {
        try {
          await claimCoupon(code);
          refreshCoupons();
          return null;
        } catch (err) {
          return apiErrorMessage(err, "No pudimos guardar ese código. Inténtalo de nuevo.");
        }
      }
      if (coupons.some((c) => c.codigo === code)) return "Ya tienes ese cupón.";
      const coupon = SECRET_CODES[code];
      if (!coupon) return "Ese código no existe o ya no está disponible.";
      setCoupons((all) => ({ ...all, [profileId]: [coupon, ...(all[profileId] ?? [])] }));
      return null;
    },
    [coupons, signedIn, profileId, refreshCoupons]
  );

  const addCoupon = useCallback<DemoRewards["addCoupon"]>(
    (valor, origen, minimo = Math.max(15, valor * 3)) => {
      // Con backend los juegos aún son de ejemplo: su premio no crea un cupón real
      if (!USE_MOCKS) return;
      const sufijo = Math.random().toString(36).slice(2, 5).toUpperCase();
      const coupon: Coupon = { id: `ganado-${Date.now()}-${sufijo}`, codigo: `PREMIO-${valor}${sufijo}`, titulo: `S/ ${valor} de descuento`, tipo: "monto", valor, minimo, dias: 30, origen, estado: "disponible" };
      setCoupons((all) => ({ ...all, [profileId]: [coupon, ...(all[profileId] ?? [])] }));
    },
    [profileId]
  );

  const referrals = useMemo<ReferralState>(
    () => (USE_MOCKS ? (DEMO_REFERRALS[profileId] ?? DEMO_REFERRALS.visitante) : userId && liveReferrals ? liveReferrals : { codigo: "", amigos: [] }),
    [profileId, userId, liveReferrals]
  );

  const community = useMemo<CommunityState>(() => (USE_MOCKS ? demoCommunity(profileId) : liveCommunity), [profileId, liveCommunity]);

  const value = useMemo(
    () => ({ community, referrals, liveVersion: `${rulesLoaded}:${rafflesLoaded}:${offersLoaded}:${contentLoaded}`, profile, profiles: DEMO_PROFILES, setProfile, checkIn, redeem, redeemCoupon, playGame, settleGame, buyTickets, grant, subscriptions, refreshSubscriptions, renewSubscription, signedIn, coupons, refreshCoupons, appliedCoupon, applyCoupon, removeCoupon, claimCode, addCoupon }),
    [community, referrals, rulesLoaded, rafflesLoaded, offersLoaded, contentLoaded, profile, setProfile, checkIn, redeem, redeemCoupon, playGame, settleGame, buyTickets, grant, subscriptions, refreshSubscriptions, renewSubscription, signedIn, coupons, refreshCoupons, appliedCoupon, applyCoupon, removeCoupon, claimCode, addCoupon]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Descuento en soles del cupón puesto en el carrito, para un subtotal. */
export function useCouponDiscount(subtotal: number) {
  const { appliedCoupon } = useDemoRewards();
  return appliedCoupon && couponUsable(appliedCoupon) ? couponDiscount(appliedCoupon, subtotal) : 0;
}

export function useDemoRewards() {
  const value = useContext(Context);
  if (!value) throw new Error("useDemoRewards debe usarse dentro de DemoRewardsProvider");
  return value;
}
