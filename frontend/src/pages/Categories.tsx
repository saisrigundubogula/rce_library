import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { CategoryInfo } from "@/lib/types";
import { PageLoader } from "@/components/common/PageLoader";

export default function Categories() {
  const { data: categories, isLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiGet<CategoryInfo[]>("/categories"),
    retry: false,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400/90">The collection</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        Browse Categories
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Six departmental collections, shelved floor by floor. Pick one to see its live titles and
        availability.
      </p>

      {isLoading ? (
        <PageLoader label="Fetching the shelves…" />
      ) : (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {(categories ?? []).map((cat, i) => (
            <Link
              key={cat.slug}
              to={`/discover?category=${cat.slug}`}
              data-testid={`category-card-${cat.slug}`}
              className="group relative overflow-hidden rounded-2xl border border-slate-800/80 bg-card p-6 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-amber-500/30 hover:shadow-[0_18px_45px_-20px_rgba(245,158,11,0.3)]"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: cat.color }} />
              <p className="font-heading text-xl font-semibold text-foreground group-hover:text-amber-300">
                {cat.name}
              </p>
              <p className="mt-2 min-h-10 text-sm leading-relaxed text-muted-foreground">{cat.description}</p>
              <div className="mt-5 flex items-center justify-between">
                <span className="font-mono text-xs text-slate-400">
                  {cat.book_count} titles · {cat.total_copies.toLocaleString("en-IN")} copies
                </span>
                <ArrowRight className="h-4 w-4 text-amber-400 transition-transform group-hover:translate-x-1" aria-hidden />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}