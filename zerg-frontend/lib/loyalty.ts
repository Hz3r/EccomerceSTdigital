"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/axios";
import { USE_MOCKS } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { useLiveVersion } from "@/lib/live";

// Programa de puntos. Las reglas (niveles, canje, bonos) viven en el backend y se editan desde el panel.

export interface LoyaltyLevel {
  clave: string;
  nombre: string;
  gastoMinimo: number;
  puntosPorSol: number;
  /** Puntos que regala al alcanzarlo, una vez por temporada */
  bono?: number;
  beneficios: string[];
}

export interface CouponReward {
  clave: string;
  nombre: string;
  costo: number;
  valor: number;
  minimo: number;
  dias: number;
}

export interface LoyaltyRules {
  activo: boolean;
  nombreMoneda: string;
  puntosPorSolDescuento: number;
  canjeMinimo: number;
  canjeMaxPorcentaje: number;
  mesesVencimiento: number;
  bonos: { primeraCompra: number; resena: number; whatsapp: number; referidor: number; referido: number };
  referidosMaxMes: number;
  /** % extra de Zcoins por renovar antes del vencimiento */
  renovacionBonoPct?: number;
  checkin?: number[];
  rachaMetas?: { dias: number; premio: number }[];
  referidosMetas?: { amigos: number; premio: number }[];
  rankingPremios?: number[];
  insignias?: Record<string, number>;
  antiguedad?: { meses: number; premio: number }[];
  canjesCupon?: CouponReward[];
  niveles: LoyaltyLevel[];
}

export type PointMovementType = "COMPRA" | "BONO" | "CANJE" | "DEVOLUCION" | "REVERSA" | "VENCIMIENTO" | "AJUSTE";

export interface PointMovement {
  id: string;
  tipo: PointMovementType;
  puntos: number;
  descripcion: string;
  referencia?: string | null;
  creadoEn: string;
}

export interface LoyaltySummary {
  activo: boolean;
  saldo: number;
  valor: number;
  puedeCanjear: boolean;
  gasto12Meses: number;
  /** Lo comprado en la temporada (el mes en curso): define el rango */
  gastoTemporada?: number;
  racha?: number;
  checkInHoy?: boolean;
  nivel: LoyaltyLevel;
  siguienteNivel: LoyaltyLevel | null;
  faltaParaSiguiente: number;
  venceEn: string | null;
  movimientos: PointMovement[];
}

let rulesPromise: Promise<LoyaltyRules | null> | null = null;
export function getLoyaltyRules(): Promise<LoyaltyRules | null> {
  if (USE_MOCKS) return Promise.resolve(null);
  rulesPromise ??= api
    .get<{ data: LoyaltyRules }>("/loyalty/rules")
    .then((res) => res.data.data)
    .catch(() => {
      rulesPromise = null;
      return null;
    });
  return rulesPromise;
}

/** Reglas del programa: undefined mientras cargan, null si no hay programa (o no responde). */
export function useLoyaltyRules() {
  const [rules, setRules] = useState<LoyaltyRules | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    getLoyaltyRules().then((value) => !cancelled && setRules(value?.activo ? value : null));
    return () => {
      cancelled = true;
    };
  }, []);
  return rules;
}

/** Saldo, nivel e historial del cliente con sesión. Se actualiza solo cuando cambian sus pedidos o reseñas. */
export function useLoyalty() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<LoyaltySummary | null>(null);
  const [nonce, setNonce] = useState(0);
  const version = useLiveVersion("orders", "reviews", "notifications");
  const userId = user?.id;

  useEffect(() => {
    if (!userId || USE_MOCKS) return;
    let cancelled = false;
    api
      .get<{ data: LoyaltySummary }>("/loyalty/me")
      .then((res) => !cancelled && setSummary(res.data.data))
      .catch(() => !cancelled && setSummary(null));
    return () => {
      cancelled = true;
    };
  }, [userId, version, nonce]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  // Sin sesión no hay saldo que mostrar (aunque quede el de la sesión anterior en memoria)
  const current = userId && summary?.activo ? summary : null;
  return { summary: current, refresh };
}

export const formatPoints = (points: number) => new Intl.NumberFormat("es-PE").format(points);

/** Puntos que da un monto pagado. */
export const pointsFor = (monto: number, puntosPorSol: number) => Math.max(0, Math.floor(monto * puntosPorSol));

/** Lo máximo que se puede canjear en un pedido: saldo, mínimo y tope del % del pedido (igual que en el backend). */
export function maxRedeem(rules: LoyaltyRules, saldo: number, subtotal: number) {
  if (saldo <= 0 || saldo < rules.canjeMinimo) return { puntos: 0, descuento: 0 };
  const tope = Math.floor(((subtotal * rules.canjeMaxPorcentaje) / 100) * rules.puntosPorSolDescuento);
  const puntos = Math.max(0, Math.min(saldo, tope));
  return { puntos, descuento: Math.floor((puntos / rules.puntosPorSolDescuento) * 100) / 100 };
}
