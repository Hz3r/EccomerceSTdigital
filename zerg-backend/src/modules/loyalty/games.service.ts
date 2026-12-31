import { randomBytes, randomInt } from "crypto";
import { getPrisma } from "../../config/database.js";
import { BadRequestError, NotFoundError } from "../../errors/appError.js";
import { notifyUser } from "../notifications/notification.service.js";
import { addMovement, getBalance, seasonSpend } from "./loyalty.service.js";
import { getRules, levelFor, limaDate, type GamePrize, type GameRule, type LoyaltyRules, type RaffleRule } from "./loyalty.rules.js";

// Juegos y sorteos que se pagan con Zcoins. El resultado lo decide siempre el servidor:
// la tienda solo anima lo que este módulo ya cobró y entregó.

const DAY_MS = 86_400_000;
const LIMA_OFFSET = 5 * 3_600_000;
const isDuplicate = (err: unknown) => (err as { code?: string })?.code === "P2002";

/** Cobra Zcoins. Dos cobros a la vez no pueden gastar el mismo saldo. */
async function spend(rules: LoyaltyRules, userId: string, costo: number, descripcion: string) {
  const saldo = await getBalance(userId);
  if (saldo < costo) throw new BadRequestError(`Te faltan ${costo - saldo} ${rules.nombreMoneda}`);
  const movement = await addMovement({ userId, tipo: "CANJE", puntos: -costo, descripcion });
  if ((await getBalance(userId)) < 0) {
    if (movement) await getPrisma().pointMovement.delete({ where: { id: movement.id } });
    throw new BadRequestError("Tu saldo de puntos cambió. Inténtalo de nuevo.");
  }
  return movement;
}

function activeRules(rules: LoyaltyRules) {
  if (!rules.activo) throw new BadRequestError("El programa de puntos no está disponible por ahora");
}

// ==================== Juegos ====================

/** Elige un premio según su peso. `roll` (0 a 1) solo se pasa en las pruebas. */
export function pickPrize(premios: GamePrize[], roll = randomInt(1_000_000) / 1_000_000): GamePrize {
  const total = premios.reduce((sum, p) => sum + p.peso, 0);
  let left = roll * total;
  for (const prize of premios) {
    left -= prize.peso;
    if (left < 0) return prize;
  }
  return premios[premios.length - 1]!;
}

/** Cupón personal de un solo uso ganado en un juego. */
async function prizeCoupon(userId: string, valor: number, origen: string) {
  return getPrisma().coupon.create({
    data: {
      codigo: `ZG-${randomBytes(4).toString("hex").toUpperCase()}`,
      titulo: `S/ ${valor} de descuento`,
      tipo: "MONTO",
      valor,
      minimo: Math.max(15, valor * 3),
      venceEn: new Date(Date.now() + 30 * DAY_MS),
      maxUsos: 1,
      origen,
      userId,
    },
    select: { codigo: true },
  });
}

/** Las tres casillas del raspa y gana cuando no hay premio: dos iguales y una distinta. */
function losingCells(game: GameRule) {
  const a = pickPrize(game.premios);
  const others = game.premios.filter((p) => p.id !== a.id);
  const b = others[randomInt(others.length)] ?? a;
  const cells = [a.id, a.id, a.id];
  cells[randomInt(3)] = b.id;
  return cells;
}

/**
 * Juega una partida: cobra, sortea el premio y lo entrega (Zcoins al saldo o un cupón en "Mis cupones").
 * `roll` y `winRoll` (0 a 1) solo se pasan en las pruebas.
 */
export async function play(userId: string, clave: unknown, roll?: number, winRoll = randomInt(1_000_000) / 1_000_000) {
  const rules = await getRules();
  activeRules(rules);
  const game = rules.juegos.find((g) => g.clave === clave);
  if (!game) throw new NotFoundError("Ese juego ya no está disponible");
  if (game.rangoMinimo) {
    const needed = rules.niveles.findIndex((n) => n.clave === game.rangoMinimo);
    const { nivel } = levelFor(rules, await seasonSpend(userId));
    if (needed > rules.niveles.indexOf(nivel)) throw new BadRequestError(`Este juego se desbloquea desde el rango ${rules.niveles[needed]!.nombre}`);
  }

  const charge = await spend(rules, userId, game.costo, `Juego · ${game.nombre}`);
  try {
    const wins = game.tipo !== "raspa" || winRoll < (game.probabilidad ?? 0) / 100;
    const premio = wins ? pickPrize(game.premios, roll) : null;
    const consuelo = premio ? 0 : (game.consuelo ?? 0);
    let cupon: string | null = null;
    if (premio && premio.cupon > 0) cupon = (await prizeCoupon(userId, premio.cupon, game.nombre)).codigo;
    if (premio && premio.zcoins > 0) await addMovement({ userId, tipo: "BONO", puntos: premio.zcoins, descripcion: `Premio · ${game.nombre}` });
    if (consuelo > 0) await addMovement({ userId, tipo: "BONO", puntos: consuelo, descripcion: `Consuelo · ${game.nombre}` });
    return {
      juego: game.clave,
      premio: premio ? { id: premio.id, nombre: premio.nombre, zcoins: premio.zcoins, cupon: premio.cupon } : null,
      ...(game.tipo === "raspa" ? { casillas: premio ? [premio.id, premio.id, premio.id] : losingCells(game), consuelo } : {}),
      codigoCupon: cupon,
      saldo: await getBalance(userId),
    };
  } catch (err) {
    // Sin premio entregado no hay cobro
    if (charge) await getPrisma().pointMovement.delete({ where: { id: charge.id } }).catch(() => {});
    throw err;
  }
}

// ==================== Sorteos ====================

const dayStart = (day: string) => Date.parse(`${day}T00:00:00.000Z`) + LIMA_OFFSET;

/** Periodo abierto de un sorteo: la fecha (Perú) en que cierra, y el instante exacto. */
export function rafflePeriod(raffle: RaffleRule, now = Date.now()) {
  // Diario: cierra a las 9:00 p. m. · Semanal: los domingos a las 8:00 p. m. (hora de Perú)
  const hour = raffle.frecuencia === "diario" ? 21 : 20;
  let day = limaDate(now);
  for (let i = 0; i < 8; i++) {
    const cierra = dayStart(day) + hour * 3_600_000;
    const isDrawDay = raffle.frecuencia === "diario" || new Date(`${day}T12:00:00.000Z`).getUTCDay() === 0;
    if (isDrawDay && now < cierra) return { periodo: day, cierra: new Date(cierra) };
    day = limaDate(dayStart(day) + DAY_MS + 3_600_000);
  }
  throw new Error("No se pudo calcular el periodo del sorteo");
}

const closeOf = (raffle: RaffleRule, periodo: string) => dayStart(periodo) + (raffle.frecuencia === "diario" ? 21 : 20) * 3_600_000;
const pot = (raffle: RaffleRule, pagado: number) => raffle.pozoBase + Math.floor((pagado * raffle.pozoPorcentaje) / 100);
const shortName = (nombre: string) => {
  const [first = "Cliente", last] = nombre.trim().split(/\s+/);
  return last ? `${first} ${last[0]!.toUpperCase()}.` : first;
};

/** Estado de los sorteos para un cliente: pozo, cierre, participantes y sus tickets. */
export async function raffles(userId: string, now = Date.now()) {
  const rules = await getRules();
  const prisma = getPrisma();
  return Promise.all(
    rules.sorteos.map(async (raffle) => {
      const { periodo, cierra } = rafflePeriod(raffle, now);
      const where = { sorteo: raffle.clave, periodo };
      const [total, mine, players, last] = await Promise.all([
        prisma.raffleTicket.aggregate({ where, _sum: { costo: true }, _count: true }),
        prisma.raffleTicket.findMany({ where: { ...where, userId }, orderBy: { creadoEn: "asc" }, select: { numero: true } }),
        prisma.raffleTicket.groupBy({ by: ["userId"], where }),
        prisma.raffleDraw.findFirst({ where: { sorteo: raffle.clave }, orderBy: { creadoEn: "desc" } }),
      ]);
      return {
        clave: raffle.clave,
        nombre: raffle.nombre,
        frecuencia: raffle.frecuencia,
        costo: raffle.costo,
        periodo,
        cierra,
        pozo: pot(raffle, total._sum.costo ?? 0),
        ticketsVendidos: total._count,
        participantes: players.length,
        misTickets: mine.map((t) => t.numero),
        ultimoGanador: last ? { nombre: last.ganadorNombre, pozo: last.pozo, periodo: last.periodo, soyYo: last.ganadorId === userId } : null,
      };
    })
  );
}

/** Compra tickets del sorteo abierto. */
export async function buyTickets(userId: string, clave: unknown, cantidad: unknown, now = Date.now()) {
  const rules = await getRules();
  activeRules(rules);
  const raffle = rules.sorteos.find((r) => r.clave === clave);
  if (!raffle) throw new NotFoundError("Ese sorteo ya no está disponible");
  if (typeof cantidad !== "number" || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > 10) throw new BadRequestError("Puedes comprar de 1 a 10 tickets por vez");
  const { periodo } = rafflePeriod(raffle, now);
  const prisma = getPrisma();
  if ((await prisma.raffleTicket.count({ where: { userId, sorteo: raffle.clave, periodo } })) + cantidad > 100) {
    throw new BadRequestError("El máximo es 100 tickets por sorteo");
  }

  const charge = await spend(rules, userId, raffle.costo * cantidad, `${cantidad} ${cantidad === 1 ? "ticket" : "tickets"} · ${raffle.nombre}`);
  const numeros: number[] = [];
  try {
    for (let i = 0; i < cantidad; i++) {
      for (let attempt = 0; ; attempt++) {
        const numero = randomInt(10_000, 100_000);
        try {
          await prisma.raffleTicket.create({ data: { userId, sorteo: raffle.clave, periodo, numero, costo: raffle.costo } });
          numeros.push(numero);
          break;
        } catch (err) {
          if (!isDuplicate(err) || attempt >= 8) throw err;
        }
      }
    }
  } catch (err) {
    // Compra a medias: se devuelve todo
    await prisma.raffleTicket.deleteMany({ where: { userId, sorteo: raffle.clave, periodo, numero: { in: numeros } } }).catch(() => {});
    if (charge) await prisma.pointMovement.delete({ where: { id: charge.id } }).catch(() => {});
    throw err;
  }
  return { numeros, saldo: await getBalance(userId) };
}

/** Sortea los periodos ya cerrados que tengan tickets y aún no tengan ganador. Devuelve cuántos sorteó. */
export async function drawRaffles(now = Date.now()) {
  const rules = await getRules();
  const prisma = getPrisma();
  let drawn = 0;
  for (const raffle of rules.sorteos) {
    const open = rafflePeriod(raffle, now).periodo;
    const periods = await prisma.raffleTicket.groupBy({ by: ["periodo"], where: { sorteo: raffle.clave, periodo: { lt: open } }, _sum: { costo: true }, _count: true });
    for (const period of periods) {
      if (closeOf(raffle, period.periodo) > now) continue;
      if (await prisma.raffleDraw.findUnique({ where: { sorteo_periodo: { sorteo: raffle.clave, periodo: period.periodo } } })) continue;
      const tickets = await prisma.raffleTicket.findMany({
        where: { sorteo: raffle.clave, periodo: period.periodo },
        orderBy: { numero: "asc" },
        select: { numero: true, userId: true, user: { select: { nombre: true } } },
      });
      if (tickets.length === 0) continue;
      const winner = tickets[randomInt(tickets.length)]!;
      const pozo = pot(raffle, period._sum.costo ?? 0);
      try {
        // El resultado se guarda primero: si otro proceso ya sorteó este periodo, aquí se corta
        await prisma.raffleDraw.create({
          data: { sorteo: raffle.clave, periodo: period.periodo, ganadorId: winner.userId, ganadorNombre: shortName(winner.user.nombre), numero: winner.numero, pozo, tickets: tickets.length },
        });
      } catch (err) {
        if (isDuplicate(err)) continue;
        throw err;
      }
      await addMovement({ userId: winner.userId, tipo: "BONO", puntos: pozo, descripcion: `Ganaste el ${raffle.nombre.toLowerCase()}`, clave: `sorteo:${raffle.clave}:${period.periodo}` }).catch((err) => {
        if (!isDuplicate(err)) throw err;
      });
      void notifyUser(winner.userId, {
        tipo: "PEDIDO",
        titulo: `¡Ganaste el ${raffle.nombre.toLowerCase()}!`,
        mensaje: `Tu ticket #${winner.numero} salió ganador: sumaste ${pozo} ${rules.nombreMoneda}.`,
        href: "/recompensas",
      });
      drawn++;
    }
  }
  return drawn;
}
