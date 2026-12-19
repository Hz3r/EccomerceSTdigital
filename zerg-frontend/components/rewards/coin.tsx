import { COIN } from "@/lib/demo/rewards-data";
import { cn } from "@/lib/utils";

export const formatCoins = (value: number) => new Intl.NumberFormat("es-PE").format(value);

/** Moneda de la tienda: disco amarillo con la Z. */
export function CoinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-4 shrink-0", className)}>
      <circle cx="12" cy="12" r="11" fill="#ffd000" />
      <circle cx="12" cy="12" r="8.2" fill="none" stroke="#b88a00" strokeWidth="1.2" />
      <path d="M8.2 8h7.6v1.9l-4.7 4.3h4.7V16H8.2v-1.9l4.7-4.3H8.2z" fill="#5c4300" />
    </svg>
  );
}

/** Cantidad de Zcoins con su icono. `signed` muestra + o − delante. */
export function Coins({ amount, signed, className, iconClassName }: { amount: number; signed?: boolean; className?: string; iconClassName?: string }) {
  const sign = signed ? (amount > 0 ? "+" : amount < 0 ? "−" : "") : "";
  return (
    <span className={cn("inline-flex items-center gap-1 font-bold tabular-nums", className)}>
      {sign}
      {formatCoins(Math.abs(amount))}
      <CoinIcon className={iconClassName} />
      <span className="sr-only">{COIN}</span>
    </span>
  );
}
