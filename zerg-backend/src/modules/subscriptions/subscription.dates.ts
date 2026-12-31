// Fechas de las suscripciones: días que faltan y nueva fecha al renovar.

export const DAY = 86_400_000;
export const DAYS_PER_MONTH = 30;

/** "3 meses" → 3 */
export const monthsOf = (duracion: string) => Math.max(1, parseInt(duracion, 10) || 1);

const limaDay = (date: Date) => Math.floor((date.getTime() - 5 * 3_600_000) / DAY);
/** Días de calendario (hora de Perú) que faltan para vencer: 0 = vence hoy, negativo = ya venció. */
export const daysLeft = (venceEn: Date, now = new Date()) => limaDay(venceEn) - limaDay(now);

/** Nueva fecha de vencimiento al renovar: los días que quedaban no se pierden. */
export function renewedExpiry(venceAnterior: Date | null, duracion: string, now = new Date()) {
  const from = venceAnterior && venceAnterior.getTime() > now.getTime() ? venceAnterior : now;
  return new Date(from.getTime() + monthsOf(duracion) * DAYS_PER_MONTH * DAY);
}
