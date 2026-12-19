import { useId } from "react";
import { RANKS } from "@/lib/demo/rewards-data";
import { cn } from "@/lib/utils";

// Insignia de rango, al estilo de los rangos de un videojuego: cada nivel suma adornos al anterior.
//   Bronce: escudo · Plata: + laureles · Oro: + corona · Platino: + alas · Diamante: gema con rayos
// Todo es SVG dibujado aquí (sin imágenes): pesa poco y se ve nítido a cualquier tamaño.

const hex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0");
/** Mezcla un color con blanco (amount > 0) o con negro (amount < 0). */
function shade(color: string, amount: number) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const target = amount > 0 ? 255 : 0;
  const k = Math.abs(amount);
  return `#${hex(r + (target - r) * k)}${hex(g + (target - g) * k)}${hex(b + (target - b) * k)}`;
}

const SHAPES = [
  // Escudo clásico (Bronce, Plata, Oro)
  "M60 16 L96 28 V64 C96 88 80 106 60 116 C40 106 24 88 24 64 V28 Z",
  "M60 16 L96 28 V64 C96 88 80 106 60 116 C40 106 24 88 24 64 V28 Z",
  "M60 16 L96 28 V64 C96 88 80 106 60 116 C40 106 24 88 24 64 V28 Z",
  // Escudo de punta (Platino)
  "M60 12 L98 32 V72 L60 118 L22 72 V32 Z",
  // Gema (Diamante)
  "M60 10 L94 30 L102 64 L60 120 L18 64 L26 30 Z",
];

const WING = "M34 66 C16 58 6 42 3 24 C13 34 22 37 33 40 C24 45 19 50 17 56 C24 55 30 57 35 61 Z";
const LEAF_ANGLES = [205, 222, 239, 256];

export function RankBadge({ rank, size = 96, locked, animated, className }: {
  /** Posición del rango en RANKS (0 = Bronce) */
  rank: number;
  size?: number;
  /** Aún no alcanzado: se muestra apagado */
  locked?: boolean;
  /** Brillo que recorre la insignia y rayos girando (solo para la insignia principal) */
  animated?: boolean;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const tier = Math.min(RANKS.length - 1, Math.max(0, rank));
  const info = RANKS[tier];
  const c = locked ? "#5b6b66" : info.color;
  const light = shade(c, 0.6);
  const dark = shade(c, -0.45);
  const shape = SHAPES[tier];
  const gold = locked ? "#7d8a86" : "#ffd000";

  return (
    <svg viewBox="0 0 120 132" width={size} height={(size * 132) / 120} role="img" aria-label={`Insignia del rango ${info.nombre}${locked ? " (bloqueado)" : ""}`} className={cn("shrink-0", className)}>
      <defs>
        <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={light} />
          <stop offset="45%" stopColor={c} />
          <stop offset="100%" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}-panel`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={shade(c, -0.55)} />
          <stop offset="100%" stopColor={shade(c, -0.8)} />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <path d={shape} />
        </clipPath>
      </defs>

      {/* Rayos (Diamante) */}
      {tier >= 4 && !locked && (
        <g className={animated ? "rank-rays" : undefined} style={{ transformOrigin: "60px 64px" }} opacity="0.5">
          {Array.from({ length: 16 }, (_, i) => (
            <path key={i} d={i % 2 ? "M60 64 L58.4 14 L61.6 14 Z" : "M60 64 L57.6 3 L62.4 3 Z"} fill={c} transform={`rotate(${i * 22.5} 60 64)`} />
          ))}
        </g>
      )}

      {/* Alas (Platino y Diamante) */}
      {tier >= 3 && (
        <g fill={`url(#${id}-metal)`} stroke={dark} strokeWidth="1">
          <path d={WING} />
          <path d={WING} transform="translate(120 0) scale(-1 1)" />
        </g>
      )}

      {/* Laureles (desde Plata) */}
      {tier >= 1 && (
        <g fill={shade(c, 0.25)} stroke={dark} strokeWidth="0.6">
          {LEAF_ANGLES.map((a) => {
            const rad = (a * Math.PI) / 180;
            const x = 60 + 52 * Math.cos(rad);
            const y = 62 - 52 * Math.sin(rad);
            return (
              <g key={a}>
                <ellipse cx={x} cy={y} rx="4.2" ry="10" transform={`rotate(${-(a - 90) + 24} ${x} ${y})`} />
                <ellipse cx={120 - x} cy={y} rx="4.2" ry="10" transform={`rotate(${a - 90 - 24} ${120 - x} ${y})`} />
              </g>
            );
          })}
        </g>
      )}

      {/* Cuerpo */}
      <path d={shape} fill={`url(#${id}-metal)`} stroke={dark} strokeWidth="2" strokeLinejoin="round" />
      <path d={shape} fill={`url(#${id}-panel)`} transform="translate(60 66) scale(0.8) translate(-60 -66)" />
      {tier >= 4 && (
        <g stroke={light} strokeOpacity="0.45" strokeWidth="1" fill="none" clipPath={`url(#${id}-clip)`}>
          <path d="M26 30 L60 46 L94 30 M18 64 L60 46 L102 64 M60 46 V120" />
        </g>
      )}

      {/* Marca Z */}
      <path d="M44 50h32v7.6L56.6 73.4H76V82H44v-7.6l19.4-15.8H44z" fill={light} stroke={dark} strokeWidth="1" />

      {/* Puntos de nivel */}
      <g fill={gold} stroke={shade(gold, -0.45)} strokeWidth="0.6">
        {Array.from({ length: tier + 1 }, (_, i) => {
          const x = 60 + (i - tier / 2) * 9;
          return <path key={i} d={`M${x} 88 l3.2 3.6 -3.2 3.6 -3.2 -3.6z`} />;
        })}
      </g>

      {/* Corona (desde Oro) */}
      {tier >= 2 && (
        <g fill={gold} stroke={shade(gold, -0.45)} strokeWidth="1" strokeLinejoin="round">
          <path d="M43 20 L46 5 L54 13 L60 2 L66 13 L74 5 L77 20 Z" />
          {tier >= 4 && <circle cx="60" cy="14" r="2.4" fill={light} />}
        </g>
      )}

      {/* Brillo que recorre la insignia */}
      {animated && !locked && (
        <g clipPath={`url(#${id}-clip)`}>
          <rect className="rank-shine" x="-40" y="0" width="26" height="132" fill="#fff" opacity="0.35" transform="skewX(-20)" />
        </g>
      )}

      {/* Candado */}
      {locked && (
        <g transform="translate(60 112)">
          <circle r="11" fill="#0f1f1b" stroke="#3a5049" strokeWidth="1.5" />
          <path d="M-4 -1 v-3 a4 4 0 0 1 8 0 v3" fill="none" stroke="#9fb0ab" strokeWidth="1.8" />
          <rect x="-5.5" y="-1.5" width="11" height="8" rx="1.8" fill="#9fb0ab" />
        </g>
      )}
    </svg>
  );
}
