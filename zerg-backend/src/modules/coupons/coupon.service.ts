import { getPrisma } from "../../config/database.js";
import { BadRequestError, ConflictError, NotFoundError } from "../../errors/appError.js";

// Cupones de descuento. Un cupón se usa una vez por cliente; los pedidos cancelados no cuentan
// (el uso se calcula a partir de los pedidos, así que cancelar o borrar un pedido lo libera solo).

type CouponRow = {
  id: string;
  codigo: string;
  titulo: string;
  tipo: "MONTO" | "PORCENTAJE";
  valor: unknown;
  tope: unknown;
  minimo: unknown;
  venceEn: Date | null;
  maxUsos: number | null;
  origen: string;
  isActivo: boolean;
  userId: string | null;
  creadoEn: Date;
};

const DAY = 86_400_000;
const round = (n: number) => Math.round(n * 100) / 100;
export const normalizeCode = (input: unknown) => (typeof input === "string" ? input.trim().toUpperCase().slice(0, 40) : "");
const usedWhere = (couponId: string) => ({ couponId, status: { not: "CANCELADO" as const } });

/** Descuento en soles de un cupón sobre un subtotal (0 si no llega al mínimo). */
export function discountFor(coupon: Pick<CouponRow, "tipo" | "valor" | "tope" | "minimo">, subtotal: number) {
  if (subtotal < Number(coupon.minimo)) return 0;
  const valor = Number(coupon.valor);
  const raw = coupon.tipo === "MONTO" ? valor : Math.min((subtotal * valor) / 100, coupon.tope == null ? Infinity : Number(coupon.tope));
  return round(Math.max(0, Math.min(raw, subtotal)));
}

const present = (c: CouponRow, estado: "disponible" | "usado" = "disponible") => ({
  id: c.id,
  codigo: c.codigo,
  titulo: c.titulo,
  tipo: c.tipo === "MONTO" ? ("monto" as const) : ("porcentaje" as const),
  valor: Number(c.valor),
  ...(c.tope != null ? { tope: Number(c.tope) } : {}),
  minimo: Number(c.minimo),
  // Días que faltan para que venza (negativo = vencido); sin fecha, un número grande
  dias: c.venceEn ? Math.floor((c.venceEn.getTime() - Date.now()) / DAY) : 9999,
  venceEn: c.venceEn,
  origen: c.origen,
  estado,
});

/** Comprueba que el cliente puede usar el código ahora. Lanza el motivo si no. */
async function usable(codigo: unknown, userId: string) {
  const code = normalizeCode(codigo);
  if (!code) throw new BadRequestError("Escribe un código.");
  const prisma = getPrisma();
  const coupon = (await prisma.coupon.findUnique({ where: { codigo: code } })) as CouponRow | null;
  if (!coupon || !coupon.isActivo || (coupon.userId && coupon.userId !== userId)) {
    throw new BadRequestError("Ese código no existe. Revisa que esté bien escrito.");
  }
  if (coupon.venceEn && coupon.venceEn.getTime() < Date.now()) throw new BadRequestError("Ese cupón ya venció.");
  if ((await prisma.order.count({ where: { ...usedWhere(coupon.id), userId } })) > 0) throw new BadRequestError("Ya usaste ese cupón.");
  if (coupon.maxUsos != null && (await prisma.order.count({ where: usedWhere(coupon.id) })) >= coupon.maxUsos) {
    throw new BadRequestError("Ese cupón ya se agotó.");
  }
  return coupon;
}

function assertMinimum(coupon: CouponRow, subtotal: number) {
  const minimo = Number(coupon.minimo);
  if (subtotal < minimo) {
    throw new BadRequestError(`Este cupón pide una compra mínima de S/ ${minimo}. Te faltan S/ ${(minimo - subtotal).toFixed(2)}.`);
  }
}

/** Para el carrito: dice cuánto descuenta el código sobre ese subtotal, sin gastar nada. */
export async function quote(userId: string, codigo: unknown, subtotal: unknown) {
  const amount = typeof subtotal === "number" && Number.isFinite(subtotal) && subtotal > 0 ? subtotal : 0;
  const coupon = await usable(codigo, userId);
  assertMinimum(coupon, amount);
  return { cupon: present(coupon), descuento: discountFor(coupon, amount) };
}

/** Al crear el pedido: valida el código contra el subtotal real y devuelve lo que se guarda en la orden. */
export async function applyToOrder(userId: string | undefined, codigo: unknown, subtotal: number) {
  if (!normalizeCode(codigo)) return { couponId: null, cuponCodigo: null, descuento: 0 };
  if (!userId) throw new BadRequestError("Inicia sesión para usar un cupón.");
  const coupon = await usable(codigo, userId);
  assertMinimum(coupon, subtotal);
  return { couponId: coupon.id, cuponCodigo: coupon.codigo, descuento: discountFor(coupon, subtotal) };
}

/** Dos pedidos a la vez no pueden gastar el mismo cupón: se comprueba otra vez con la orden ya creada. */
export async function overused(couponId: string, userId: string) {
  const prisma = getPrisma();
  if ((await prisma.order.count({ where: { ...usedWhere(couponId), userId } })) > 1) return true;
  const coupon = await prisma.coupon.findUnique({ where: { id: couponId }, select: { maxUsos: true } });
  return coupon?.maxUsos != null && (await prisma.order.count({ where: usedWhere(couponId) })) > coupon.maxUsos;
}

/** "Mis cupones": los guardados por el cliente y los personales, con su estado. */
export async function mine(userId: string) {
  const prisma = getPrisma();
  const [held, personal, used] = await Promise.all([
    prisma.userCoupon.findMany({ where: { userId, coupon: { isActivo: true } }, include: { coupon: true }, orderBy: { creadoEn: "desc" } }),
    prisma.coupon.findMany({ where: { userId, isActivo: true }, orderBy: { creadoEn: "desc" } }),
    // Los usados aparecen aunque el cliente escribiera el código sin guardarlo antes
    prisma.order.findMany({ where: { userId, couponId: { not: null }, status: { not: "CANCELADO" } }, select: { couponId: true, coupon: true }, orderBy: { creadoEn: "desc" } }),
  ]);
  const usedIds = new Set(used.map((o: { couponId: string | null }) => o.couponId));
  const seen = new Set<string>();
  const typed = used.map((o: { coupon: unknown }) => o.coupon as CouponRow | null).filter((c: CouponRow | null): c is CouponRow => Boolean(c));
  const rows = [...(personal as CouponRow[]), ...held.map((h: { coupon: unknown }) => h.coupon as CouponRow), ...typed].filter((c) => !seen.has(c.id) && seen.add(c.id));
  return rows.map((c) => present(c, usedIds.has(c.id) ? "usado" : "disponible"));
}

/** Guarda un código en "Mis cupones". */
export async function claim(userId: string, codigo: unknown) {
  const coupon = await usable(codigo, userId);
  const prisma = getPrisma();
  if (coupon.userId === userId || (await prisma.userCoupon.findUnique({ where: { userId_couponId: { userId, couponId: coupon.id } } }))) {
    throw new ConflictError("Ya tienes ese cupón.");
  }
  await prisma.userCoupon.create({ data: { userId, couponId: coupon.id } });
  return present(coupon);
}

// ==================== Admin ====================

function parse(input: unknown, partial = false) {
  const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  const money = (key: string, label: string, { nullable = false, min = 0 } = {}) => {
    if (!(key in body)) return;
    if (nullable && (body[key] == null || body[key] === "")) return void (data[key] = null);
    const n = Number(body[key]);
    if (!Number.isFinite(n) || n < min || n > 100_000) throw new BadRequestError(`${label} no es válido`);
    data[key] = round(n);
  };
  if ("codigo" in body || !partial) {
    const codigo = normalizeCode(body.codigo);
    if (!/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(codigo)) throw new BadRequestError("El código lleva de 3 a 40 letras, números o guiones");
    data.codigo = codigo;
  }
  if ("titulo" in body || !partial) {
    const titulo = typeof body.titulo === "string" ? body.titulo.trim().slice(0, 80) : "";
    if (titulo.length < 3) throw new BadRequestError("Escribe un título para el cupón");
    data.titulo = titulo;
  }
  if ("tipo" in body || !partial) {
    if (body.tipo !== "MONTO" && body.tipo !== "PORCENTAJE") throw new BadRequestError("Elige si descuenta un monto o un porcentaje");
    data.tipo = body.tipo;
  }
  if (!partial && !("valor" in body)) throw new BadRequestError("Falta el valor del descuento");
  money("valor", "El valor", { min: 0.01 });
  money("tope", "El tope", { nullable: true, min: 0.01 });
  money("minimo", "La compra mínima");
  if ((data.tipo ?? body.tipo) === "PORCENTAJE" && typeof data.valor === "number" && data.valor > 100) throw new BadRequestError("El porcentaje no puede pasar de 100");
  if ("venceEn" in body) {
    if (body.venceEn == null || body.venceEn === "") data.venceEn = null;
    else {
      const date = new Date(String(body.venceEn));
      if (Number.isNaN(date.getTime())) throw new BadRequestError("La fecha de vencimiento no es válida");
      data.venceEn = date;
    }
  }
  if ("maxUsos" in body) {
    if (body.maxUsos == null || body.maxUsos === "") data.maxUsos = null;
    else {
      const n = Number(body.maxUsos);
      if (!Number.isInteger(n) || n < 1) throw new BadRequestError("El máximo de usos debe ser un número entero mayor que 0");
      data.maxUsos = n;
    }
  }
  if ("origen" in body && typeof body.origen === "string" && body.origen.trim()) data.origen = body.origen.trim().slice(0, 60);
  if ("isActivo" in body) data.isActivo = Boolean(body.isActivo);
  return data;
}

export async function adminList() {
  const prisma = getPrisma();
  const coupons = await prisma.coupon.findMany({ orderBy: { creadoEn: "desc" }, include: { user: { select: { nombre: true, email: true } }, _count: { select: { holders: true } } } });
  const uses = await prisma.order.groupBy({ by: ["couponId"], where: { couponId: { not: null }, status: { not: "CANCELADO" } }, _count: { _all: true }, _sum: { descuentoCupon: true } });
  const byId = new Map(uses.map((u: { couponId: string | null; _count: { _all: number }; _sum: { descuentoCupon: unknown } }) => [u.couponId, u]));
  return coupons.map((c: CouponRow & { user: { nombre: string; email: string } | null; _count: { holders: number } }) => ({
    ...present(c),
    tipo: c.tipo,
    maxUsos: c.maxUsos,
    isActivo: c.isActivo,
    creadoEn: c.creadoEn,
    cliente: c.user,
    guardados: c._count.holders,
    usos: byId.get(c.id)?._count._all ?? 0,
    descontado: Number(byId.get(c.id)?._sum.descuentoCupon ?? 0),
  }));
}

const duplicate = (err: unknown) => (err as { code?: string }).code === "P2002";

export async function adminCreate(input: unknown) {
  try {
    return present((await getPrisma().coupon.create({ data: parse(input) as never })) as CouponRow);
  } catch (err) {
    if (duplicate(err)) throw new ConflictError("Ya existe un cupón con ese código");
    throw err;
  }
}

export async function adminUpdate(id: string, input: unknown) {
  const prisma = getPrisma();
  if (!(await prisma.coupon.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError("Cupón no encontrado");
  try {
    return present((await prisma.coupon.update({ where: { id }, data: parse(input, true) as never })) as CouponRow);
  } catch (err) {
    if (duplicate(err)) throw new ConflictError("Ya existe un cupón con ese código");
    throw err;
  }
}

/** Borra el cupón. Los pedidos que lo usaron conservan el código y el descuento. */
export async function adminDelete(id: string) {
  const prisma = getPrisma();
  if (!(await prisma.coupon.findUnique({ where: { id }, select: { id: true } }))) throw new NotFoundError("Cupón no encontrado");
  await prisma.coupon.delete({ where: { id } });
}
