import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CategoryIcon } from "@/components/product/category-icon";
import { cheapestPlan, formatPrice } from "@/lib/catalog";
import type { Category, Product } from "@/types";

const SHORT_NAMES: Record<string, string> = { ia: "IA", diseno: "Diseño" };

export function CategorySpotlight({ categories, products, slugs }: { categories: Category[]; products: Product[]; slugs: string[] }) {
  const cards = slugs
    .map((slug) => categories.find((c) => c.slug === slug))
    .filter((c): c is Category => Boolean(c));

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((cat) => {
        const items = products.filter((p) => p.category?.slug === cat.slug);
        return (
          <article key={cat.id} className="card-lift flex flex-col rounded-2xl border bg-card p-5">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-brand-strong dark:text-brand">
                <CategoryIcon slug={cat.slug} className="size-5" />
              </span>
              <div className="min-w-0">
                <h3 className="truncate font-semibold" title={cat.nombre}>
                  {SHORT_NAMES[cat.slug] ?? cat.nombre}
                </h3>
                <p className="text-xs text-muted-foreground">{items.length} servicios</p>
              </div>
            </div>

            <ul className="mt-4 flex-1 divide-y">
              {items.slice(0, 5).map((p) => {
                const plan = cheapestPlan(p);
                return (
                  <li key={p.id}>
                    <Link
                      href={`/product/${p.slug}`}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm transition-colors hover:text-brand-strong dark:hover:text-brand"
                    >
                      <span className="line-clamp-1">{p.nombre}</span>
                      {plan && (
                        <span className="shrink-0 text-[13px] font-semibold tabular-nums">
                          {formatPrice(plan.precio)}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <Link
              href={`/products?categoria=${cat.slug}`}
              className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-muted text-sm font-semibold transition-colors hover:bg-foreground hover:text-background"
            >
              Ver más
              <ArrowRight className="size-4" />
            </Link>
          </article>
        );
      })}
    </div>
  );
}
