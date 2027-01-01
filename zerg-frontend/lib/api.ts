import api from "./axios";
import { mockCategories, mockProducts, mockTestimonials, mockProofs } from "./mock-data";
import type { Product, Category, Review, Order, User, ApiResponse, MetodoPago, PaymentMethodOption } from "@/types";

// Modo diseño: sin NEXT_PUBLIC_API_URL (o con NEXT_PUBLIC_USE_MOCKS=true) el catálogo
// se sirve desde lib/mock-data.ts para poder trabajar el frontend sin backend.
export const USE_MOCKS =
  process.env.NEXT_PUBLIC_USE_MOCKS === "true" || !process.env.NEXT_PUBLIC_API_URL;

// Prisma serializa los Decimal como texto ("24.90"): se convierten a número para poder operar.
export function normalizeProduct(product: Product): Product {
  return {
    ...product,
    plans: product.plans?.map((plan) => ({
      ...plan,
      precio: Number(plan.precio),
      precioOriginal: plan.precioOriginal == null ? undefined : Number(plan.precioOriginal),
    })),
  };
}

export async function getProducts(): Promise<Product[]> {
  if (USE_MOCKS) return mockProducts;
  const res = await api.get<ApiResponse<Product[]>>("/products");
  return res.data.data.map(normalizeProduct);
}

export async function getProductBySlug(slug: string): Promise<Product> {
  if (USE_MOCKS) {
    const product = mockProducts.find((p) => p.slug === slug);
    if (!product) throw new Error("Producto no encontrado");
    return product;
  }
  const res = await api.get<ApiResponse<Product>>(`/products/${slug}`);
  return normalizeProduct(res.data.data);
}

export async function getCategories(): Promise<Category[]> {
  if (USE_MOCKS) return mockCategories;
  const res = await api.get<ApiResponse<Category[]>>("/categories");
  return res.data.data;
}

// Mientras no haya reseñas reales se muestran opiniones de ejemplo para ver el diseño.
// Antes de lanzar la tienda, define NEXT_PUBLIC_SAMPLE_REVIEWS=false para ocultarlas.
const SAMPLE_REVIEWS = process.env.NEXT_PUBLIC_SAMPLE_REVIEWS !== "false";

// Últimas opiniones aprobadas de clientes (portada).
export async function getLatestReviews(limit = 12): Promise<Review[]> {
  const samples = SAMPLE_REVIEWS ? mockTestimonials.slice(0, limit) : [];
  if (USE_MOCKS) return samples;
  try {
    const res = await api.get<ApiResponse<Review[]>>("/reviews/latest", { params: { limit } });
    return res.data.data.length > 0 ? res.data.data : samples;
  } catch {
    return samples;
  }
}

// Pagos de clientes: capturas de comprobantes que el equipo sube desde el panel (portada).
export interface PaymentProof { id: string; imagen: string; titulo: string; slug: string | null; fecha: string }

export async function getPaymentProofs(): Promise<PaymentProof[]> {
  if (USE_MOCKS) return mockProofs;
  try {
    const res = await api.get<ApiResponse<PaymentProof[]>>("/proofs");
    return res.data.data;
  } catch {
    return [];
  }
}

export async function getReviewsByProduct(productId: string): Promise<Review[]> {
  const res = await api.get<ApiResponse<Review[]>>(`/reviews/product/${productId}`);
  return res.data.data;
}

export async function login(email: string, password: string) {
  const res = await api.post<ApiResponse<{ user: User; token: string }>>("/auth/login", {
    email,
    password,
  });
  return res.data.data;
}

export async function register(nombre: string, email: string, password: string) {
  const res = await api.post<ApiResponse<{ user: User; token: string }>>("/auth/register", {
    nombre,
    email,
    password,
  });
  return res.data.data;
}

export async function getProfile(): Promise<User> {
  const res = await api.get<ApiResponse<User>>("/auth/profile");
  return res.data.data;
}

export async function createOrder(order: {
  nombreCliente: string;
  email: string;
  telefono?: string;
  notas?: string;
  userId?: string;
  metodoPago?: MetodoPago;
  captchaToken?: string;
  /** Puntos a canjear como descuento */
  puntos?: number;
  /** Código de cupón */
  cupon?: string;
  items: { planId: string; cantidad: number }[];
}): Promise<Order> {
  if (USE_MOCKS) {
    const now = new Date().toISOString();
    return {
      id: `mock-${Date.now()}`,
      numeroOrden: `ZRG-${Date.now().toString().slice(-6)}`,
      nombreCliente: order.nombreCliente,
      email: order.email,
      telefono: order.telefono,
      notas: order.notas,
      status: "PENDIENTE",
      total: 0,
      userId: order.userId,
      creadoEn: now,
      actualizado: now,
    };
  }
  const res = await api.post<ApiResponse<Order>>("/orders", order);
  return res.data.data;
}

export async function getOrderById(id: string): Promise<Order> {
  const res = await api.get<ApiResponse<Order>>(`/orders/${id}`);
  return res.data.data;
}

export async function createReview(data: {
  puntuacion: number;
  comentario?: string;
  productId: string;
}): Promise<Review> {
  const res = await api.post<ApiResponse<Review>>("/reviews", data);
  return res.data.data;
}

// ==================== Pagos ====================

const MOCK_METHODS: PaymentMethodOption[] = [
  { metodo: "DIRECTO", label: "Yape, Plin o transferencia", disponible: true },
  { metodo: "IZIPAY", label: "Tarjeta (Izipay)", disponible: false },
  { metodo: "BINANCE_PAY", label: "Binance Pay", disponible: false },
];

export async function getPaymentMethods(): Promise<PaymentMethodOption[]> {
  if (USE_MOCKS) return MOCK_METHODS;
  const res = await api.get<ApiResponse<PaymentMethodOption[]>>("/payments/methods");
  return res.data.data;
}

// ==================== Una orden sin pagar por cuenta ====================

/** La orden sin pagar del cliente (pendiente, sin comprobante en revisión ni pago confirmado), o null. */
export async function getUnpaidOrder(): Promise<Order | null> {
  if (USE_MOCKS) return null;
  const res = await api.get<ApiResponse<Order | null>>("/orders/mine/unpaid");
  return res.data.data;
}

/** Cancela (elimina) la orden sin pagar y devuelve sus productos para regresarlos al carrito. */
export async function cancelMyOrder(numeroOrden: string): Promise<{ planId: string; cantidad: number }[]> {
  const res = await api.post<ApiResponse<{ items: { planId: string; cantidad: number }[] }>>(
    `/orders/mine/${encodeURIComponent(numeroOrden)}/cancel`
  );
  return res.data.data.items;
}

/** Si la API rechazó crear la orden porque ya hay una sin pagar, devuelve su número. */
export function pendingOrderFromError(err: unknown): { numeroOrden: string; total: number } | null {
  const data = (err as { response?: { data?: { data?: { code?: string; numeroOrden?: string; total?: number } } } })?.response?.data?.data;
  return data?.code === "PENDING_ORDER" && data.numeroOrden ? { numeroOrden: data.numeroOrden, total: Number(data.total ?? 0) } : null;
}

// ==================== Cupones ====================
// Mismo formato que los cupones de ejemplo (lib/demo/offers-data), así las pantallas no cambian.
import type { Coupon } from "@/lib/demo/offers-data";

export async function getMyCoupons(): Promise<Coupon[]> {
  return (await api.get("/coupons/mine")).data.data;
}

/** Cuánto descuenta un código sobre un subtotal. Rechaza con el motivo si no se puede usar. */
export async function quoteCoupon(codigo: string, subtotal: number): Promise<{ cupon: Coupon; descuento: number }> {
  return (await api.post("/coupons/quote", { codigo, subtotal })).data.data;
}

/** Guarda un código en "Mis cupones". */
export async function claimCoupon(codigo: string): Promise<Coupon> {
  return (await api.post("/coupons/claim", { codigo })).data.data;
}

// ==================== Suscripciones ====================
import type { DemoSubscription } from "@/lib/demo/subscriptions-data";

/** Suscripciones de la cuenta, con el mismo formato que las de ejemplo. */
/** "Invita y gana" de la cuenta: código, invitados y lo ganado. */
export async function getReferrals() {
  return (await api.get("/loyalty/referrals")).data.data;
}

/** Ranking del mes y, con sesión, insignias y antigüedad de la cuenta. */
export async function getCommunity(signedIn: boolean) {
  return (await api.get(signedIn ? "/loyalty/community" : "/loyalty/ranking")).data.data;
}

/** Novedades publicadas y estrenos de la semana. */
export async function getContent() {
  const data = (await api.get("/articles")).data.data;
  return {
    novedades: data.novedades.map((a: { producto: Product | null }) => ({ ...a, producto: a.producto ? normalizeProduct(a.producto) : null })),
    estrenos: data.estrenos.map((r: { product: Product }) => ({ ...r, product: normalizeProduct(r.product) })),
    /** El buscador "¿Dónde verlo?" está disponible (hay conexión con TMDB) */
    dondeVer: Boolean(data.dondeVer),
  };
}

export interface WatchResult {
  id: string;
  tipo: "Película" | "Serie";
  titulo: string;
  anio: string;
  sinopsis: string;
  poster: string | null;
  /** Dónde está incluido; `producto` es el de la tienda que da acceso, si lo vendemos */
  plataformas: { nombre: string; logo: string | null; producto: Product | null }[];
  /** Dónde se alquila o compra */
  alquiler: string[];
  enlace: string | null;
}

/** ¿Dónde se ve este título? Datos de TMDB y JustWatch. */
export async function searchWatch(q: string): Promise<WatchResult[]> {
  const list = (await api.get("/watch/search", { params: { q } })).data.data as WatchResult[];
  return list.map((t) => ({ ...t, plataformas: t.plataformas.map((p) => ({ ...p, producto: p.producto ? normalizeProduct(p.producto) : null })) }));
}

/** Ofertas, packs y código del día que la tienda muestra. */
export async function getOffers() {
  return (await api.get("/offers")).data.data;
}

/** Reclama el check-in de hoy. */
export async function loyaltyCheckIn(): Promise<{ puntos: number; premioRacha: number; racha: number; saldo: number }> {
  return (await api.post("/loyalty/checkin")).data.data;
}

export interface GameResult {
  premio: { id: string; nombre: string; zcoins: number; cupon: number } | null;
  casillas?: string[];
  consuelo?: number;
  saldo: number;
}

/** Juega una partida: el servidor cobra, sortea y entrega el premio. */
export async function playGame(clave: string): Promise<GameResult> {
  return (await api.post(`/loyalty/games/${encodeURIComponent(clave)}/play`)).data.data;
}

export async function getRaffles() {
  return (await api.get("/loyalty/raffles")).data.data;
}

export async function buyRaffleTickets(clave: string, cantidad: number): Promise<{ numeros: number[]; saldo: number }> {
  return (await api.post(`/loyalty/raffles/${encodeURIComponent(clave)}/tickets`, { cantidad })).data.data;
}

/** Cambia Zcoins por un cupón de descuento. */
export async function redeemCouponReward(clave: string): Promise<{ codigo: string; saldo: number }> {
  return (await api.post("/loyalty/redeem-coupon", { clave })).data.data;
}

export async function getMySubscriptions(): Promise<DemoSubscription[]> {
  const rows: (DemoSubscription & { product: Product })[] = (await api.get("/subscriptions/mine")).data.data;
  return rows.map((row) => ({ ...row, product: normalizeProduct(row.product) }));
}

/** Crea el pedido de renovación. Devuelve su número para ir a pagarlo. */
export async function renewSubscription(itemId: string, planId: string): Promise<{ numeroOrden: string; total: number }> {
  return (await api.post(`/subscriptions/${itemId}/renew`, { planId })).data.data;
}
