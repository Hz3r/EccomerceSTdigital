"use client";

import { useEffect, useRef } from "react";
import { detectQuality } from "@/lib/perf";

/**
 * Hace que el bloque que lo contiene aparezca con un fundido al llegar a él con el scroll.
 * Se pone como primer hijo: <section><RevealMark />…</section>.
 *
 * - El contenido sale visible del servidor; solo se oculta lo que al cargar queda por debajo
 *   de la pantalla, así que no afecta a lo primero que se ve ni a los buscadores.
 * - Aparece una sola vez: al volver a subir ya está ahí, sin repetir la animación.
 * - Solo en computadora o en celulares potentes, y nunca con "reducir movimiento".
 */
export function RevealMark() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    const quality = detectQuality();
    const desktop = window.matchMedia("(min-width: 1024px)").matches;
    if (quality === "baja" || (!desktop && quality !== "alta")) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;

    el.dataset.reveal = "hidden";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        el.dataset.reveal = "shown";
        observer.disconnect();
      },
      { rootMargin: "0px 0px -8% 0px" }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      delete el.dataset.reveal;
    };
  }, []);

  return <span ref={ref} hidden />;
}
