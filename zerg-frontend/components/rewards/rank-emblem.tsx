import { RANKS } from "@/lib/demo/rewards-data";

// Torre de la temporada: un piso por rango. Los pisos alcanzados se encienden con el color de su rango.
export function RankEmblem({ reached, className }: { reached: number; className?: string }) {
  const floors = RANKS.length;
  return (
    <svg viewBox="0 0 220 260" role="img" aria-label={reached >= 0 ? `Torre de temporada: rango ${RANKS[reached].nombre}` : "Torre de temporada: sin rango todavía"} className={className}>
      <defs>
        <radialGradient id="emblem-glow" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor={reached >= 0 ? RANKS[reached].color : "#05c48a"} stopOpacity="0.45" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="120" rx="108" ry="118" fill="url(#emblem-glow)" />
      {/* Base */}
      <path d="M38 222 L62 198 H158 L182 222 L168 246 H52 Z" fill="#12211d" stroke="#2a4039" strokeWidth="2" />
      <path d="M70 214 H150 L158 228 H62 Z" fill="#05c48a" opacity="0.9" />
      <path d="M96 217h28v3.4l-17 5.2h17V229H96v-3.4l17-5.2H96z" fill="#071512" />
      {/* Pisos: del más ancho (abajo) al más angosto (arriba) */}
      {RANKS.map((rank, i) => {
        const on = i <= reached;
        const width = 132 - i * 20;
        const y = 178 - i * 34;
        const x = 110 - width / 2;
        const cut = 14;
        return (
          <g key={rank.id} opacity={on ? 1 : 0.38}>
            <path
              d={`M${x + cut} ${y} H${x + width - cut} L${x + width} ${y + 13} L${x + width - cut} ${y + 26} H${x + cut} L${x} ${y + 13} Z`}
              fill={on ? rank.color : "#22332e"}
              stroke={on ? "#ffffff" : "#3a5049"}
              strokeOpacity={on ? 0.55 : 1}
              strokeWidth="1.5"
            />
            <path d={`M${x + cut} ${y} H${x + width - cut} L${x + width - cut - 8} ${y + 9} H${x + cut + 8} Z`} fill="#ffffff" opacity={on ? 0.35 : 0.06} />
            <path d={`M${x} ${y + 13} L${x + cut} ${y + 26} H${x + width - cut} L${x + width} ${y + 13} Z`} fill="#000000" opacity="0.22" />
          </g>
        );
      })}
      {/* Punta */}
      <path
        d={`M110 ${178 - floors * 34 + 6} l11 14 -11 14 -11 -14z`}
        fill={reached === floors - 1 ? RANKS[floors - 1].color : "#22332e"}
        stroke={reached === floors - 1 ? "#ffffff" : "#3a5049"}
        strokeWidth="1.5"
        opacity={reached === floors - 1 ? 1 : 0.5}
      />
    </svg>
  );
}
