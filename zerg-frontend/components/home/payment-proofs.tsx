"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PaymentProof } from "@/lib/api";
import { detectQuality } from "@/lib/perf";
import { assetUrl } from "@/lib/site-settings";
import { cn } from "@/lib/utils";

// La fecha es un día sin hora: se formatea en UTC para que no cambie según la zona del visitante
const shortDate = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const day = (fecha: string, long = false) => (long ? longDate : shortDate).format(new Date(`${fecha}T00:00:00Z`)).replace(".", "");

function Verified() {
  return (
    <span className="inline-flex w-fit items-center gap-1 rounded-full bg-brand/15 px-2 py-0.5 text-[11px] font-bold text-brand-strong">
      <Check className="size-3" />
      Pago verificado
    </span>
  );
}

function ProofCard({ proof, onOpen, hidden }: { proof: PaymentProof; onOpen: () => void; hidden?: boolean }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      // La copia que cierra el bucle no se anuncia ni recibe el foco
      tabIndex={hidden ? -1 : undefined}
      aria-hidden={hidden || undefined}
      aria-label={hidden ? undefined : `Ver el comprobante de ${proof.titulo}, ${day(proof.fecha, true)}`}
      className="group w-40 shrink-0 rounded-2xl text-left outline-none focus-visible:ring-2 focus-visible:ring-brand sm:w-44"
    >
      <span className="block aspect-[9/13] overflow-hidden rounded-2xl border bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={assetUrl(proof.imagen)}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </span>
      <span className="mt-2 block truncate text-sm font-bold">{proof.titulo}</span>
      <span className="block text-xs text-muted-foreground">{day(proof.fecha)}</span>
      <span className="mt-1 block">
        <Verified />
      </span>
    </button>
  );
}

/**
 * Comprobantes de pago en una fila que gira en bucle. El bucle solo se activa si la fila no cabe
 * entera y el equipo lo aguanta; si no, la fila queda quieta y se desliza con el dedo.
 */
export function PaymentProofs({ proofs }: { proofs: PaymentProof[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const setRef = useRef<HTMLDivElement>(null);
  const [loop, setLoop] = useState(false);
  const [visible, setVisible] = useState(true);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    const set = setRef.current;
    if (!box || !set) return;
    const quality = detectQuality();
    // Solo computadoras y celulares potentes; nunca con "reducir movimiento" o ahorro de datos
    const capable = quality === "alta" || (quality === "media" && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
    const measure = () => setLoop(capable && set.scrollWidth > box.clientWidth);
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(box);
    // Fuera de pantalla el carrusel se pausa
    const seen = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), { rootMargin: "100px" });
    seen.observe(box);
    return () => {
      resize.disconnect();
      seen.disconnect();
    };
  }, [proofs.length]);

  if (proofs.length === 0) return null;
  const current = open === null ? null : proofs[open];
  const step = (dir: 1 | -1) => setOpen((i) => (i === null ? i : (i + dir + proofs.length) % proofs.length));

  return (
    <>
      <div
        ref={boxRef}
        className={cn(
          "group/track relative -mx-4 px-4 md:-mx-6 md:px-6 lg:mx-0 lg:px-0",
          loop
            ? "overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]"
            : "scrollbar-none overflow-x-auto"
        )}
      >
        <div
          className={cn("flex w-max", loop && "proofs-loop")}
          style={loop ? { animationDuration: `${proofs.length * 5}s`, animationPlayState: visible && open === null ? undefined : "paused" } : undefined}
        >
          <div ref={setRef} className="flex shrink-0 gap-4 pr-4">
            {proofs.map((p, i) => (
              <ProofCard key={p.id} proof={p} onOpen={() => setOpen(i)} />
            ))}
          </div>
          {loop && (
            <div className="flex shrink-0 gap-4 pr-4">
              {proofs.map((p, i) => (
                <ProofCard key={p.id} proof={p} onOpen={() => setOpen(i)} hidden />
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog open={current !== null} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent
          className="sm:max-w-sm"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") step(1);
            if (e.key === "ArrowLeft") step(-1);
          }}
        >
          {current && (
            <>
              <DialogHeader>
                <DialogTitle>Pago de cliente</DialogTitle>
                <DialogDescription>
                  {open! + 1} de {proofs.length} · {current.titulo} · {day(current.fecha, true)}
                </DialogDescription>
              </DialogHeader>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={assetUrl(current.imagen)} alt={`Comprobante de pago de ${current.titulo}`} className="mx-auto max-h-[60vh] w-auto rounded-xl border object-contain" />
              <div className="flex items-center gap-2">
                <Verified />
                {current.slug && (
                  <Link href={`/product/${current.slug}`} className="text-xs font-semibold text-brand-strong underline-offset-2 hover:underline">
                    Ver {current.titulo}
                  </Link>
                )}
                {proofs.length > 1 && (
                  <span className="ml-auto flex gap-1.5">
                    <button type="button" onClick={() => step(-1)} aria-label="Comprobante anterior" className="flex size-9 items-center justify-center rounded-full border transition-colors hover:bg-muted">
                      <ArrowLeft className="size-4" />
                    </button>
                    <button type="button" onClick={() => step(1)} aria-label="Comprobante siguiente" className="flex size-9 items-center justify-center rounded-full border transition-colors hover:bg-muted">
                      <ArrowRight className="size-4" />
                    </button>
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">Los datos personales del cliente están ocultos.</p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
