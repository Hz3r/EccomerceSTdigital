"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Clapperboard, ExternalLink, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { USE_MOCKS, searchWatch, type WatchResult } from "@/lib/api";
import { apiErrorMessage } from "@/lib/auth-redirect";
import { cheapestPlan, formatPrice } from "@/lib/catalog";
import { WATCH } from "@/lib/demo/content-data";
import { useDemoRewards } from "@/lib/demo/rewards-store";

const EXAMPLES = ["Dune", "The Last of Us", "One Piece", "Intensamente"];

// Buscador "¿Dónde verlo?": el cliente escribe un título y ve en qué plataforma está en Perú.
// Solo existe con la conexión a TMDB activa; sin ella, esta página lleva a Novedades.
export default function WhereToWatchPage() {
  // useSearchParams pide un límite de Suspense al compilar
  return (
    <Suspense>
      <WhereToWatch />
    </Suspense>
  );
}

function WhereToWatch() {
  const { liveVersion } = useDemoRewards();
  const router = useRouter();
  const params = useSearchParams();
  const initial = params.get("q") ?? "";
  const [text, setText] = useState(initial);
  const [query, setQuery] = useState(initial);
  const [results, setResults] = useState<WatchResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const contentLoaded = liveVersion.split(":")[3] !== "0";
  const unavailable = USE_MOCKS || (contentLoaded && !WATCH.active);

  useEffect(() => {
    if (unavailable) router.replace("/novedades");
  }, [unavailable, router]);

  // Busca al dejar de escribir; la respuesta de una búsqueda vieja se descarta
  const latest = useRef(0);
  useEffect(() => {
    const q = query.trim();
    if (unavailable || q.length < 2) return;
    const id = ++latest.current;
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      searchWatch(q)
        .then((list) => id === latest.current && setResults(list))
        .catch((err) => id === latest.current && (setResults(null), setError(apiErrorMessage(err, "No pudimos buscar en este momento. Inténtalo de nuevo."))))
        .finally(() => id === latest.current && setLoading(false));
    }, 450);
    return () => clearTimeout(timer);
  }, [query, unavailable]);

  if (unavailable) return null;
  const typed = query.trim().length >= 2;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <header className="relative overflow-hidden rounded-3xl bg-surface-ink px-5 py-8 text-white md:px-10 md:py-12">
        <span aria-hidden className="absolute inset-0 bg-grid-soft opacity-40" />
        <div className="relative max-w-2xl">
          <p className="flex items-center gap-2 text-sm font-semibold text-brand">
            <Clapperboard className="size-4" />
            ¿Dónde verlo?
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-balance md:text-4xl">Busca una película o serie y te decimos dónde está</h1>
          <p className="mt-2 text-sm text-white/70">Disponibilidad en Perú. Si vendemos la plataforma, te mostramos el plan para verla hoy.</p>
          <form
            role="search"
            className="mt-5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(text);
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Título de la película o serie"
                placeholder="Ej.: Dune, The Last of Us…"
                autoComplete="off"
                maxLength={60}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setQuery(e.target.value);
                }}
                className="h-12 rounded-xl border-0 bg-white pl-10 text-base text-[#16221f] placeholder:text-[#5a6a65]"
              />
            </div>
            <Button type="submit" className="h-12 rounded-xl bg-brand px-5 font-semibold text-brand-ink hover:bg-brand/90">
              Buscar
            </Button>
          </form>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-white/60">
            Prueba con
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  setText(example);
                  setQuery(example);
                }}
                className="rounded-full border border-white/15 px-2.5 py-1 font-medium text-white/85 transition-colors hover:border-white/40 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
              >
                {example}
              </button>
            ))}
          </p>
        </div>
      </header>

      <section aria-live="polite" aria-busy={loading} className="mt-8">
        {error ? (
          <p role="alert" className="rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
            {error}
          </p>
        ) : !typed ? (
          <p className="rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">Escribe al menos 2 letras del título.</p>
        ) : results === null ? (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Buscando…
          </p>
        ) : results.length === 0 ? (
          <p className="rounded-2xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
            No encontramos “{query.trim()}”. Revisa cómo está escrito o prueba con el título original.
          </p>
        ) : (
          <ul className={`grid grid-cols-1 gap-4 lg:grid-cols-2 ${loading ? "opacity-60" : ""}`}>
            {results.map((title) => (
              <ResultCard key={title.id} title={title} />
            ))}
          </ul>
        )}
      </section>

      <p className="mt-8 text-xs text-muted-foreground">
        Este producto usa la API de TMDB, pero no está avalado ni certificado por TMDB. La disponibilidad en plataformas proviene de JustWatch y puede variar.
      </p>
    </div>
  );
}

function ResultCard({ title }: { title: WatchResult }) {
  const sold = title.plataformas.filter((p) => p.producto);
  const others = title.plataformas.filter((p) => !p.producto);
  return (
    <li className="flex min-w-0 gap-4 rounded-2xl border bg-card p-3 sm:p-4">
      <div className="relative aspect-[2/3] w-24 shrink-0 overflow-hidden rounded-xl bg-muted sm:w-28">
        {title.poster ? (
          // eslint-disable-next-line @next/next/no-img-element -- póster de TMDB, ya viene al tamaño justo
          <img src={title.poster} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="size-full object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center text-muted-foreground">
            <Clapperboard className="size-6" />
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-xs text-muted-foreground">
          {title.tipo}
          {title.anio && ` · ${title.anio}`}
        </p>
        <h2 className="leading-snug font-bold">{title.titulo}</h2>
        {title.sinopsis && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{title.sinopsis}</p>}

        <div className="mt-3 space-y-2">
          {sold.map((p) => {
            const plan = cheapestPlan(p.producto!);
            return (
              <Link
                key={p.nombre}
                href={`/product/${p.producto!.slug}`}
                className="flex items-center justify-between gap-3 rounded-xl bg-brand px-3 py-2 text-sm font-semibold text-brand-ink transition-colors hover:bg-brand/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="min-w-0 truncate">
                  Verlo con {p.producto!.nombre}
                  {plan && <span className="font-normal"> · desde {formatPrice(plan.precio)}</span>}
                </span>
                <ArrowRight className="size-4 shrink-0" />
              </Link>
            );
          })}
          {others.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {sold.length > 0 ? "También en " : "Disponible en "}
              <span className="font-semibold text-foreground">{others.map((p) => p.nombre).join(", ")}</span>
              {sold.length === 0 && ". Todavía no vendemos esta plataforma."}
            </p>
          )}
          {title.plataformas.length === 0 && (
            <p className="text-xs text-muted-foreground">
              {title.alquiler.length > 0 ? (
                <>
                  No está incluido en ninguna suscripción en Perú. Alquiler o compra en <span className="font-semibold text-foreground">{title.alquiler.join(", ")}</span>.
                </>
              ) : (
                "Por ahora no figura en ninguna plataforma en Perú."
              )}
            </p>
          )}
        </div>

        {title.enlace && (
          <a href={title.enlace} target="_blank" rel="noopener noreferrer nofollow" className="mt-auto inline-flex w-fit items-center gap-1 pt-2 text-[11px] font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
            Ver todas las opciones
            <ExternalLink className="size-3" />
          </a>
        )}
      </div>
    </li>
  );
}
