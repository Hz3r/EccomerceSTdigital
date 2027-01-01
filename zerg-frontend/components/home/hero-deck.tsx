"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCover } from "@/components/product/product-cover";
import { cheapestPlan, formatPrice } from "@/lib/catalog";
import { useQuality } from "@/lib/perf";
import { cn } from "@/lib/utils";
import type { Product } from "@/types";

// Posición de cada lugar del abanico: al frente, atrás a la izquierda y atrás a la derecha.
// Solo cambian transform y z-index, así que el navegador anima sin recalcular la página.
const SLOTS = [
  { transform: "translate3d(96px,192px,0) rotate(0deg) scale(1)", z: 3 },
  { transform: "translate3d(24px,36px,0) rotate(-8deg) scale(0.85)", z: 1 },
  { transform: "translate3d(196px,44px,0) rotate(7deg) scale(0.85)", z: 2 },
];
const STACKED = "translate3d(96px,150px,0) rotate(0deg) scale(0.85)";
const AUTO_MS = 5000;
// Llegada con un rebote leve: la tarjeta se pasa un poco de su sitio y vuelve
const SPRING = "cubic-bezier(0.34,1.45,0.64,1)";
// Flotado en reposo: cada lugar va a su ritmo para que no suban y bajen a la vez
const FLOAT = [
  { duration: "6s", delay: "0s" },
  { duration: "7.5s", delay: "-2.5s" },
  { duration: "6.8s", delay: "-4s" },
];

/**
 * Abanico de productos del hero. En escritorio las tarjetas de atrás pasan al frente
 * al tocarlas y rotan solas; en móvil solo se muestra la destacada, sin animación.
 */
export function HeroDeck({ products, label }: { products: Product[]; label?: string }) {
  const cards = products.slice(0, SLOTS.length);
  // order[lugar] = índice del producto que lo ocupa
  const [order, setOrder] = useState(() => cards.map((_, i) => i));
  const [ready, setReady] = useState(false);
  const quality = useQuality();
  const animated = quality !== "baja";
  const rootRef = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const visible = useRef(true);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const bringToFront = useCallback((product: number) => {
    setOrder((prev) => {
      const slot = prev.indexOf(product);
      if (slot <= 0) return prev;
      const next = [...prev];
      [next[0], next[slot]] = [next[slot], next[0]];
      return next;
    });
  }, []);

  // Rotación automática: se detiene con el mouse encima, fuera de pantalla o con la pestaña oculta
  useEffect(() => {
    if (!animated || cards.length < 2) return;
    const root = rootRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible.current = entry.isIntersecting;
        // Fuera de pantalla el flotado se pausa: no gasta nada mientras no se ve
        root.dataset.idle = entry.isIntersecting ? "on" : "off";
      },
      { threshold: 0.4 }
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [animated, cards.length]);

  // El turno se reinicia con cada cambio, también los hechos a mano
  useEffect(() => {
    if (!animated || cards.length < 2) return;
    const timer = setInterval(() => {
      if (paused.current || !visible.current || document.hidden) return;
      setOrder((prev) => [...prev.slice(1), prev[0]]);
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [animated, cards.length, order]);

  // Inclinación 3D hacia el mouse: solo se escriben dos variables CSS, una vez por cuadro
  const frame = useRef(0);
  const tilt = useCallback((x: number, y: number) => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      rootRef.current?.style.setProperty("--tilt-x", x.toFixed(3));
      rootRef.current?.style.setProperty("--tilt-y", y.toFixed(3));
    });
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  if (cards.length === 0) return null;

  return (
    <>
      <div className="mx-auto w-full max-w-sm lg:hidden">
        <DeckCard product={cards[0]} label={label} front priority />
      </div>

      <div
        ref={rootRef}
        className="relative hidden h-full lg:block"
        onPointerEnter={() => (paused.current = true)}
        onPointerMove={(e) => {
          if (!animated || e.pointerType !== "mouse") return;
          const box = e.currentTarget.getBoundingClientRect();
          tilt(((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1);
        }}
        onPointerLeave={() => {
          paused.current = false;
          tilt(0, 0);
        }}
        onFocus={() => (paused.current = true)}
        onBlur={() => (paused.current = false)}
      >
        {cards.map((product, i) => {
          const slot = order.indexOf(i);
          const front = slot === 0;
          return (
            <div
              key={product.id}
              className="group absolute top-0 left-0 w-80 origin-top-left will-change-transform"
              style={{
                transform: ready ? SLOTS[slot].transform : front ? SLOTS[0].transform : STACKED,
                zIndex: SLOTS[slot].z,
                transition: animated ? `transform 750ms ${SPRING} ${ready ? 0 : slot * 90}ms` : "none",
              }}
            >
              {/* Tres capas: el lugar en el abanico (arriba), el flotado en reposo y la inclinación hacia el mouse */}
              <div className={cn(animated && "deck-float")} style={animated ? ({ "--deck-duration": FLOAT[slot].duration, "--deck-delay": FLOAT[slot].delay } as React.CSSProperties) : undefined}>
                <div className={cn(animated && "deck-tilt", animated && !front && "group-hover:-translate-y-2")} style={animated ? ({ "--tilt-amount": front ? 1 : 0.5 } as React.CSSProperties) : undefined}>
                  <DeckCard product={product} label={i === 0 ? label : undefined} front={front} priority={i === 0} />
                </div>
              </div>
              {!front && (
                <button
                  type="button"
                  onClick={() => bringToFront(i)}
                  aria-label={`Ver ${product.nombre}`}
                  className="absolute inset-0 z-10 cursor-pointer rounded-[1.25rem] focus-visible:ring-2 focus-visible:ring-brand focus-visible:outline-none"
                />
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Tarjeta de producto: solo el botón lleva a la ficha. */
function DeckCard({ product, label, front, priority = false }: { product: Product; label?: string; front: boolean; priority?: boolean }) {
  const plan = cheapestPlan(product);
  return (
    <div
      className={cn(
        "rounded-[1.25rem] border bg-[#0c1917] p-2 shadow-[0_30px_50px_-20px_rgb(0_0_0/0.75)] transition-colors duration-500",
        front ? "border-brand/50" : "border-white/12"
      )}
    >
      <div className="relative overflow-hidden rounded-[0.875rem]">
        <ProductCover product={product} size="md" priority={priority} showCategory={false} sizes="320px" className="aspect-[16/9] w-full" />
        {label && <span className="absolute top-2.5 left-2.5 rounded-lg bg-black/70 px-2.5 py-1 text-xs font-semibold text-white">{label}</span>}
      </div>
      <div className="flex items-end justify-between gap-3 px-2 pt-3 pb-1.5">
        <div className="min-w-0">
          <p className="text-xs text-white/55">{product.category?.nombre ?? "Digital"}</p>
          <p className="truncate text-[15px] font-semibold text-white">{product.nombre}</p>
        </div>
        {plan && (
          <div className="shrink-0 text-right">
            <p className="text-xs text-white/55">Desde</p>
            <p className="text-lg leading-tight font-extrabold tracking-tight text-white tabular-nums">{formatPrice(plan.precio)}</p>
          </div>
        )}
      </div>
      <Link
        href={`/product/${product.slug}`}
        tabIndex={front ? undefined : -1}
        aria-hidden={front ? undefined : true}
        className={cn(
          "mx-2 mt-1.5 mb-2 flex h-10 items-center justify-center gap-2 rounded-xl bg-brand text-sm font-semibold text-brand-ink transition-[opacity,background-color] duration-300 hover:bg-brand-bright focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none",
          !front && "opacity-0"
        )}
      >
        Comprar ahora
        <ArrowRight className="size-4" />
      </Link>
    </div>
  );
}
