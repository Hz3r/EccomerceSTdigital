import { getPrisma } from "../../config/database.js";
import { notifyUser } from "../notifications/notification.service.js";
import { addBonusOnce, streak } from "./loyalty.service.js";
import { getRules, season, week, type LoyaltyRules } from "./loyalty.rules.js";

// Ranking del mes, insignias y regalos por antigüedad. Todo se calcula con lo que ya está guardado
// (pedidos, reseñas, movimientos de puntos) y cada premio se paga una sola vez, en Zcoins.

const PAID: ("ENVIADO" | "COMPLETADO")[] = ["ENVIADO", "COMPLETADO"];
const DAY_MS = 86_400_000;
const MONTH_MS = 30.44 * DAY_MS;
const TOP = 5;

// ==================== Ranking ====================

/** "Carla Vargas Ríos" → "Carla V." */
const publicName = (nombre: string) => {
  const [first = "Cliente", second] = nombre.trim().split(/\s+/);
  return second ? `${first} ${second.charAt(0).toUpperCase()}.` : first;
};

/** Zcoins ganados por compras en la temporada (los pedidos anulados restan), de mayor a menor. */
async function standings(temporada: { inicio: Date; cierre: Date }) {
  const rows = await getPrisma().pointMovement.groupBy({
    by: ["userId"],
    where: { tipo: { in: ["COMPRA", "REVERSA"] }, creadoEn: { gte: temporada.inicio, lte: temporada.cierre }, user: { rol: "CLIENTE", isActive: true } },
    _sum: { puntos: true },
  });
  return rows
    .map((r) => ({ userId: r.userId, puntos: r._sum.puntos ?? 0 }))
    .filter((r) => r.puntos > 0)
    // A igualdad de puntos, orden estable por id: el ranking no baila entre lecturas
    .sort((a, b) => b.puntos - a.puntos || a.userId.localeCompare(b.userId));
}

export async function ranking(userId?: string | null, now = Date.now()) {
  const rules = await getRules();
  const temporada = season(now);
  const all = rules.activo ? await standings(temporada) : [];
  const top = all.slice(0, TOP);
  const users = await getPrisma().user.findMany({ where: { id: { in: top.map((r) => r.userId) } }, select: { id: true, nombre: true } });
  const names = new Map(users.map((u) => [u.id, u.nombre]));
  const index = userId ? all.findIndex((r) => r.userId === userId) : -1;
  return {
    cierre: temporada.cierre,
    premios: rules.rankingPremios,
    top: top.map((r, i) => ({ posicion: i + 1, nombre: publicName(names.get(r.userId) ?? ""), puntos: r.puntos, yo: r.userId === userId })),
    mio: index >= 0 ? { posicion: index + 1, puntos: all[index]!.puntos } : null,
  };
}

let closedSeason = "";
/** Paga a los tres primeros de la temporada anterior. Se puede llamar las veces que sea: paga una vez. */
export async function closeRanking(now = Date.now()) {
  const rules = await getRules();
  const actual = season(now);
  const anterior = season(actual.inicio.getTime() - DAY_MS);
  if (!rules.activo || closedSeason === anterior.clave) return 0;
  const top = (await standings(anterior)).slice(0, rules.rankingPremios.length);
  let paid = 0;
  for (const [i, row] of top.entries()) {
    const premio = rules.rankingPremios[i] ?? 0;
    if (!(await addBonusOnce(row.userId, `ranking:${anterior.clave}:${i + 1}`, premio, `Puesto ${i + 1} del ranking de ${anterior.clave}`))) continue;
    paid++;
    await notifyUser(row.userId, { tipo: "PEDIDO", titulo: `Quedaste ${i + 1}.º en el ranking: +${premio} ${rules.nombreMoneda}`, mensaje: "Gracias por tu temporada. Ya empezó una nueva.", href: "/recompensas" });
  }
  closedSeason = anterior.clave;
  return paid;
}

// ==================== Insignias y antigüedad ====================

export const BADGE_NAMES: Record<string, string> = {
  primera: "Primera compra",
  cinefilo: "Cinéfilo",
  racha7: "Semana perfecta",
  critico: "Crítico",
  embajador: "Embajador",
  fiel: "Fiel 1 año",
  coleccionista: "Coleccionista",
  cima: "Cima de la temporada",
};

/** Qué insignias cumple hoy la cuenta, según lo guardado. */
async function earnedBadges(userId: string, rules: LoyaltyRules, firstOrder: Date | null, now: number) {
  const prisma = getPrisma();
  const top = rules.niveles[rules.niveles.length - 1]?.clave ?? "";
  const [streaming, rachaPagada, racha, resenas, amigos, premios, cima] = await Promise.all([
    prisma.credential.findMany({
      where: { venceEn: { gt: new Date(now) }, orderItem: { order: { userId, status: { not: "CANCELADO" } }, plan: { product: { category: { slug: { contains: "stream" } } } } } },
      select: { orderItem: { select: { plan: { select: { productId: true } } } } },
      take: 50,
    }),
    prisma.pointMovement.count({ where: { userId, clave: { startsWith: `racha:${userId}:` } } }),
    streak(userId, now),
    prisma.review.count({ where: { userId, isApproved: true } }),
    prisma.pointMovement.count({ where: { userId, clave: { startsWith: "referidor:" } } }),
    prisma.pointMovement.count({ where: { userId, tipo: "BONO", descripcion: { startsWith: "Premio · " } } }),
    top ? prisma.pointMovement.count({ where: { userId, clave: { startsWith: `rango:${userId}:`, endsWith: `:${top}` } } }) : 0,
  ]);
  const checks: Record<string, boolean> = {
    primera: firstOrder !== null,
    cinefilo: new Set(streaming.map((c) => c.orderItem.plan.productId)).size >= 3,
    racha7: rachaPagada > 0 || racha.racha >= 7,
    critico: resenas >= 3,
    embajador: amigos >= 5,
    fiel: firstOrder !== null && now - firstOrder.getTime() >= 365 * DAY_MS,
    coleccionista: premios >= 5,
    cima: cima > 0,
  };
  return Object.keys(BADGE_NAMES).filter((id) => checks[id]);
}

/**
 * Insignias y antigüedad de la cuenta. Al leerlas se pagan las que acaba de conseguir:
 * cada premio tiene su clave única, así que nunca se paga dos veces.
 */
export async function progress(userId: string, now = Date.now()) {
  const rules = await getRules();
  const prisma = getPrisma();
  const first = await prisma.order.findFirst({ where: { userId, status: { in: PAID } }, orderBy: { creadoEn: "asc" }, select: { creadoEn: true } });
  const firstOrder = first?.creadoEn ?? null;
  const meses = firstOrder ? Math.floor((now - firstOrder.getTime()) / MONTH_MS) : 0;
  const insignias = rules.activo ? await earnedBadges(userId, rules, firstOrder, now) : [];

  let ganado = 0;
  if (rules.activo) {
    for (const id of insignias) {
      const premio = rules.insignias[id] ?? 0;
      if (await addBonusOnce(userId, `insignia:${userId}:${id}`, premio, `Insignia: ${BADGE_NAMES[id]}`)) ganado += premio;
    }
    // Solo se paga el hito más alto alcanzado: quien ya lleva años no cobra de golpe todos los anteriores
    const alcanzado = rules.antiguedad.filter((h) => meses >= h.meses).sort((a, b) => a.meses - b.meses).at(-1);
    for (const hito of alcanzado ? [alcanzado] : []) {
      const label = hito.meses >= 12 ? `${hito.meses / 12} ${hito.meses === 12 ? "año" : "años"}` : `${hito.meses} ${hito.meses === 1 ? "mes" : "meses"}`;
      if (await addBonusOnce(userId, `antiguedad:${userId}:${hito.meses}`, hito.premio, `Regalo por ${label} con nosotros`)) ganado += hito.premio;
    }
  }
  return { insignias, premiosInsignias: rules.insignias, meses, antiguedad: rules.antiguedad, ganado };
}

// ==================== Misiones de la semana ====================

const MISSIONS: { id: string; titulo: (meta: number) => string; href: string }[] = [
  { id: "checkin", titulo: (n) => `Reclama tu check-in ${n} ${n === 1 ? "día" : "días"} esta semana`, href: "/recompensas#misiones-title" },
  { id: "compra", titulo: (n) => (n === 1 ? "Recibe una compra esta semana" : `Recibe ${n} compras esta semana`), href: "/products" },
  { id: "categorias", titulo: (n) => `Compra en ${n} categorías distintas`, href: "/products" },
  { id: "resena", titulo: (n) => (n === 1 ? "Publica una reseña de algo que compraste" : `Publica ${n} reseñas de lo que compraste`), href: "/account?tab=pedidos" },
  { id: "invita", titulo: (n) => (n === 1 ? "Invita a un amigo que haga su primera compra" : `Invita a ${n} amigos que hagan su primera compra`), href: "/referidos" },
];

/** Misiones activas (las de premio 0 no existen), sin avance: lo que ve un visitante. */
export async function missionList() {
  const rules = await getRules();
  if (!rules.activo) return [];
  return MISSIONS.filter((m) => (rules.misiones[m.id]?.premio ?? 0) > 0).map((m) => {
    const rule = rules.misiones[m.id]!;
    return { id: m.id, titulo: m.titulo(rule.meta), meta: rule.meta, premio: rule.premio, href: m.href, progreso: 0, cobrada: false };
  });
}

/** Avance de la cuenta en las misiones de esta semana. Paga las recién cumplidas, una vez por semana. */
export async function missions(userId: string, now = Date.now()) {
  const list = await missionList();
  if (list.length === 0) return { misiones: list, ganado: 0 };
  const prisma = getPrisma();
  const semana = week(now);
  const desde = { gte: semana.inicio };
  const [checkins, pedidos, resenas, amigos] = await Promise.all([
    prisma.pointMovement.count({ where: { userId, clave: { startsWith: `checkin:${userId}:` }, creadoEn: desde } }),
    // Pedidos hechos esta semana y ya entregados
    prisma.order.findMany({ where: { userId, status: { in: PAID }, creadoEn: desde }, select: { items: { select: { plan: { select: { product: { select: { categoryId: true } } } } } } }, take: 50 }),
    prisma.review.count({ where: { userId, isApproved: true, creadoEn: desde } }),
    prisma.pointMovement.count({ where: { userId, clave: { startsWith: "referidor:" }, creadoEn: desde } }),
  ]);
  const categorias = new Set(pedidos.flatMap((o) => o.items.map((i) => i.plan.product.categoryId)));
  const done: Record<string, number> = { checkin: checkins, compra: pedidos.length, categorias: categorias.size, resena: resenas, invita: amigos };

  let ganado = 0;
  const misiones = [];
  for (const m of list) {
    const progreso = Math.min(done[m.id] ?? 0, m.meta);
    if (progreso >= m.meta && (await addBonusOnce(userId, `mision:${userId}:${semana.clave}:${m.id}`, m.premio, `Misión de la semana: ${m.titulo}`))) ganado += m.premio;
    misiones.push({ ...m, progreso, cobrada: progreso >= m.meta });
  }
  return { misiones, ganado };
}
