"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/hooks/useCart";
import { useAuth } from "@/hooks/useAuth";
import { USE_MOCKS, createOrder, getPaymentMethods, pendingOrderFromError } from "@/lib/api";
import { useReturnToCart } from "@/hooks/useReturnToCart";
import { MethodPicker } from "@/components/payments/method-picker";
import { apiErrorMessage, loginHref } from "@/lib/auth-redirect";
import { formatPrice } from "@/lib/catalog";
import { CURRENCY, itemsValue, toItem, track } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OrderSummary } from "@/components/cart/order-summary";
import { AlertTriangle, ArrowLeft, CheckCircle2, Coins, Loader2, Lock, MessageCircle } from "lucide-react";
import { CheckoutSteps } from "@/components/checkout/checkout-steps";
import type { MetodoPago, PaymentMethodOption, User } from "@/types";
import { useCaptcha } from "@/components/security/captcha";
import { PhoneVerify } from "@/components/security/phone-verify";
import { apiErrorCode, useSecurityConfig, verifyHref } from "@/lib/security";
import { formatPoints, maxRedeem, useLoyalty, useLoyaltyRules } from "@/lib/loyalty";
import { useCouponDiscount } from "@/lib/demo/rewards-store";


// Comprar requiere cuenta: sin sesión se envía al login y, al ingresar, se vuelve aquí con el carrito intacto.
export default function CheckoutPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const needsLogin = !isLoading && !user;

  useEffect(() => {
    if (needsLogin) router.replace(loginHref("/checkout"));
  }, [needsLogin, router]);

  if (!user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  return <Checkout user={user} />;
}

function Checkout({ user }: { user: User }) {
  const { items, totalPrice, clearCart } = useCart();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState("");
  // Ya hay un pedido sin pagar (por ejemplo, abierto en otra pestaña): se paga o se cancela antes de hacer otro
  const [pending, setPending] = useState<{ numeroOrden: string; total: number } | null>(null);
  const [cancellingPending, setCancellingPending] = useState(false);
  const returnToCart = useReturnToCart();
  const [orderNumber, setOrderNumber] = useState("");
  const router = useRouter();
  const [methods, setMethods] = useState<PaymentMethodOption[] | null>(null);
  const [payment, setPayment] = useState<MetodoPago | null>(null);
  const captcha = useCaptcha();
  const security = useSecurityConfig();
  // Canje de puntos: todo lo que el saldo y el tope del pedido permitan, si el cliente lo activa
  const rules = useLoyaltyRules();
  const { summary: loyalty, refresh: refreshLoyalty } = useLoyalty();
  const [usePoints, setUsePoints] = useState(false);
  const redeem = rules && loyalty ? maxRedeem(rules, loyalty.saldo, totalPrice) : { puntos: 0, descuento: 0 };
  const applied = usePoints && redeem.puntos > 0 ? redeem : { puntos: 0, descuento: 0 };
  // Cupón puesto en el carrito (etapa visual: aún no se envía al backend)
  const couponOff = useCouponDiscount(totalPrice);
  // El backend pidió confirmar el WhatsApp del pedido con un código
  const [verifyPhone, setVerifyPhone] = useState(false);
  const [phoneConfirmed, setPhoneConfirmed] = useState(false);

  // Analytics: inicio del pago, una vez por visita al checkout y solo con productos en el carrito
  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (checkoutTracked.current || items.length === 0) return;
    checkoutTracked.current = true;
    const list = items.map((i) => toItem(i.producto, i.plan, i.cantidad));
    track("begin_checkout", { currency: CURRENCY, value: itemsValue(list), items: list });
  }, [items]);

  useEffect(() => {
    getPaymentMethods()
      .then((list) => {
        setMethods(list);
        setPayment((current) => current ?? list.find((m) => m.disponible)?.metodo ?? null);
      })
      .catch(() => setMethods([]));
  }, []);
  const [form, setForm] = useState(() => ({
    nombreCliente: user.nombre,
    // Opcional: vacío = se usa el correo de la cuenta
    email: "",
    // El último WhatsApp usado se recuerda en este navegador para no escribirlo en cada compra
    telefono: readSavedPhone(),
    notas: "",
  }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    if (!payment) {
      setError("Elige un método de pago.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    try {
      const order = await createOrder({
        ...form,
        captchaToken: captcha.token,
        puntos: applied.puntos || undefined,
        metodoPago: payment,
        items: items.map((i) => ({
          planId: i.planId,
          cantidad: i.cantidad,
        })),
      });
      savePhone(form.telefono);
      // Analytics: pedido realizado (antes de vaciar el carrito). El pago se confirma después.
      const purchased = items.map((i) => toItem(i.producto, i.plan, i.cantidad));
      track("purchase", {
        transaction_id: order.numeroOrden,
        currency: CURRENCY,
        value: itemsValue(purchased),
        payment_type: payment,
        items: purchased,
      });
      clearCart();
      // Con el pedido creado se pasa a pagarlo (instrucciones, comprobante, tarjeta o Binance)
      if (USE_MOCKS) {
        setOrderNumber(order.numeroOrden);
        setIsSuccess(true);
      } else {
        router.push(`/pago/${order.numeroOrden}`);
      }
    } catch (err) {
      // El token del captcha ya se usó: se pide otro para el siguiente intento
      captcha.reset();
      // Y el saldo de puntos pudo cambiar (otro pedido, un vencimiento)
      refreshLoyalty();
      const code = apiErrorCode(err);
      const existing = pendingOrderFromError(err);
      if (code === "EMAIL_NOT_VERIFIED") {
        router.push(verifyHref("/checkout"));
      } else if (code === "PHONE_NOT_VERIFIED") {
        setPhoneConfirmed(false);
        setVerifyPhone(true);
        requestAnimationFrame(() => document.getElementById("phone-verify")?.scrollIntoView({ behavior: "smooth", block: "center" }));
      } else if (existing) {
        setPending(existing);
        // El aviso está en el formulario: se lleva a la vista (el botón de confirmar queda a la derecha)
        requestAnimationFrame(() => document.getElementById("pending-order")?.scrollIntoView({ behavior: "smooth", block: "center" }));
      }
      else setError(apiErrorMessage(err, "No pudimos procesar tu pedido. Inténtalo de nuevo en unos segundos."));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center md:px-6">
        <div className="flex justify-center">
          <CheckoutSteps current={3} className="max-w-xs" />
        </div>
        <span className="mx-auto mt-10 flex size-20 items-center justify-center rounded-full bg-brand/15">
          <CheckCircle2 className="size-10 text-brand-strong" />
        </span>
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight">¡Pedido recibido!</h1>
        <p className="mt-2 text-muted-foreground">
          Tu número de orden es{" "}
          <span className="rounded-md bg-muted px-2 py-0.5 font-mono font-semibold text-foreground">{orderNumber}</span>
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Te enviaremos las instrucciones de pago y tus accesos a tu correo y WhatsApp.
        </p>
        <Button className="mt-8 h-11 rounded-xl px-6" render={<Link href="/products" />} nativeButton={false}>
          Seguir comprando
        </Button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center md:px-6">
        <p className="text-lg font-bold">No hay artículos en tu carrito</p>
        <Button variant="outline" className="mt-5 rounded-lg" render={<Link href="/products" />} nativeButton={false}>
          <ArrowLeft className="size-4" />
          Ver productos
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">Finalizar compra</h1>
        <CheckoutSteps current={1} className="md:w-auto" />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
        <form id="checkout-form" onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-3xl border bg-card p-6">
            <h2 className="font-bold">Tus datos</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">Te enviamos tus accesos por WhatsApp y también los ves en Mi cuenta → Mis accesos.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field id="nombreCliente" label="Nombre completo">
                <Input
                  id="nombreCliente"
                  className="h-11 rounded-xl"
                  value={form.nombreCliente}
                  onChange={(e) => setForm({ ...form, nombreCliente: e.target.value })}
                  required
                />
              </Field>
              <Field id="telefono" label="WhatsApp *">
                <Input
                  id="telefono"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  className="h-11 rounded-xl"
                  placeholder="987 654 321"
                  value={form.telefono}
                  onChange={(e) => {
                    setForm({ ...form, telefono: e.target.value });
                    // Otro número: la confirmación anterior ya no aplica
                    setVerifyPhone(false);
                    setPhoneConfirmed(false);
                  }}
                  required
                  pattern="\+?[0-9 \-]{9,20}"
                  title="Escribe tu número de WhatsApp, ej. 987 654 321"
                />
                <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <MessageCircle className="size-3.5 text-[#25D366]" /> Te llegan tus accesos al instante por WhatsApp.
                </p>
                {security?.phoneVerification && !phoneConfirmed && !verifyPhone && (
                  <p className="text-xs text-muted-foreground">La primera vez te pediremos confirmarlo con un código.</p>
                )}
              </Field>
              <Field id="email" label="Correo (opcional)">
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  className="h-11 rounded-xl"
                  placeholder={user.email}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">Si lo dejas vacío usamos el de tu cuenta.</p>
              </Field>
              <Field id="notas" label="Notas (opcional)">
                <Input
                  id="notas"
                  className="h-11 rounded-xl"
                  value={form.notas}
                  onChange={(e) => setForm({ ...form, notas: e.target.value })}
                />
              </Field>
            </div>
          </section>

          <section className="rounded-3xl border bg-card p-6">
            <h2 className="font-bold">Método de pago</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">En el siguiente paso verás cómo pagar.</p>
            {methods === null ? (
              <div className="mt-5 space-y-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />
                ))}
              </div>
            ) : (
              <MethodPicker methods={methods} value={payment} onChange={setPayment} className="mt-5" />
            )}
          </section>

          {rules && loyalty && loyalty.saldo > 0 && (
            <section className="rounded-3xl border bg-card p-6">
              <h2 className="flex items-center gap-2 font-bold">
                <Coins className="size-4 text-brand-yellow" />
                Tus {rules.nombreMoneda}
              </h2>
              {redeem.puntos > 0 ? (
                <label className="mt-3 flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 size-4 accent-brand"
                    checked={usePoints}
                    onChange={(e) => setUsePoints(e.target.checked)}
                  />
                  <span className="text-sm">
                    <span className="font-semibold">
                      Usar {formatPoints(redeem.puntos)} {rules.nombreMoneda} y ahorrar {formatPrice(redeem.descuento)}
                    </span>
                    <span className="block text-muted-foreground">
                      Tienes {formatPoints(loyalty.saldo)}. Puedes pagar con puntos hasta el {rules.canjeMaxPorcentaje}% del pedido.
                    </span>
                  </span>
                </label>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  Tienes {formatPoints(loyalty.saldo)} {rules.nombreMoneda}. Podrás canjearlos desde {formatPoints(rules.canjeMinimo)}.
                </p>
              )}
            </section>
          )}

          {verifyPhone && (
            <PhoneVerify
              telefono={form.telefono}
              onVerified={() => {
                setVerifyPhone(false);
                setPhoneConfirmed(true);
              }}
            />
          )}
          {phoneConfirmed && (
            <p role="status" className="flex items-center gap-2 rounded-xl bg-brand/10 p-3 text-sm font-medium">
              <CheckCircle2 className="size-4 shrink-0 text-brand-strong" />
              WhatsApp confirmado. Ya puedes confirmar tu pedido.
            </p>
          )}
          {captcha.element}
          {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          {pending && (
            <div id="pending-order" role="alert" className="scroll-mt-32 rounded-2xl border border-brand-yellow/50 bg-brand-yellow/10 p-4">
              <p className="flex items-center gap-2 font-bold">
                <AlertTriangle className="size-4 shrink-0" />
                Tienes un pedido sin pagar
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                El pedido <b className="font-mono text-foreground">{pending.numeroOrden}</b> por {formatPrice(pending.total)} sigue pendiente. Solo puedes
                tener uno a la vez: págalo, o cancélalo y sus productos se suman a este carrito.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button type="button" className="h-10 rounded-xl" render={<Link href={`/pago/${pending.numeroOrden}`} />} nativeButton={false}>
                  Ir a pagarlo
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-xl"
                  disabled={cancellingPending}
                  onClick={async () => {
                    setCancellingPending(true);
                    try {
                      await returnToCart(pending.numeroOrden);
                      setPending(null);
                    } catch (err) {
                      setError(apiErrorMessage(err, "No pudimos cancelar ese pedido."));
                    } finally {
                      setCancellingPending(false);
                    }
                  }}
                >
                  {cancellingPending && <Loader2 className="size-4 animate-spin" />}
                  Cancelarlo y usar este carrito
                </Button>
              </div>
            </div>
          )}
        </form>

        <OrderSummary items={items} totalPrice={totalPrice} showItems pointsDiscount={applied.descuento}>
          <Button
            type="submit"
            form="checkout-form"
            className="h-12 w-full rounded-xl text-base font-semibold"
            disabled={isSubmitting || !captcha.ready || verifyPhone}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Procesando...
              </>
            ) : (
              <>
                <Lock className="size-4" />
                Confirmar pedido · {formatPrice(Math.max(0, totalPrice - applied.descuento - couponOff))}
              </>
            )}
          </Button>
        </OrderSummary>
      </div>
    </div>
  );
}

const PHONE_KEY = "zerg:telefono";

function readSavedPhone() {
  try {
    return typeof window === "undefined" ? "" : (localStorage.getItem(PHONE_KEY) ?? "");
  } catch {
    return "";
  }
}

function savePhone(value: string) {
  try {
    if (value.trim()) localStorage.setItem(PHONE_KEY, value.trim());
  } catch {
    // Sin almacenamiento (modo privado): no pasa nada
  }
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
