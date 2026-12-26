import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FilterX, Search } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { BookListResponse, CategoryInfo } from "@/lib/types";
import { BookCard } from "@/components/books/BookCard";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageLoader } from "@/components/common/PageLoader";

const AVAILABILITY = [
  { value: "all", label: "All books" },
  { value: "available", label: "Available" },
  { value: "borrowed", label: "Currently borrowed" },
] as const;

const PAGE_SIZE = 12;

export default function Discover() {
  const [params] = useSearchParams();
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(params.get("category") ?? "all");
  const [availability, setAvailability] = useState<string>("all");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setQuery(input);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [input]);

  useEffect(() => {
    setCategory(params.get("category") ?? "all");
    setPage(1);
  }, [params]);

  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiGet<CategoryInfo[]>("/categories"),
    retry: false,
  });

  const queryString = useMemo(() => {
    const sp = new URLSearchParams({
      category,
      availability,
      sort,
      page: String(page),
      limit: String(PAGE_SIZE),
    });
    if (query.trim()) sp.set("q", query.trim());
    return sp.toString();
  }, [query, category, availability, sort, page]);

  const { data, isFetching, isLoading } = useQuery({
    queryKey: ["books", queryString],
    queryFn: () => apiGet<BookListResponse>(`/books?${queryString}`),
    placeholderData: (prev) => prev,
    retry: false,
  });

  const totalPages = data ? Math.max(Math.ceil(data.total / PAGE_SIZE), 1) : 1;

  const resetFilters = () => {
    setInput("");
    setQuery("");
    setCategory("all");
    setAvailability("all");
    setSort("recent");
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400/90">Smart discovery</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        Discover Books
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Search by title, author, ISBN, subject, category or shelf number — then filter by department
        and live availability.
      </p>

      {/* Toolbar */}
      <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-slate-800/80 bg-card p-4 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search the catalogue — try “Python”, “Silberschatz”, “9780078022159”…"
            data-testid="search-catalog-input"
            aria-label="Search library catalogue by title, author, ISBN or subject"
            className="h-11 border-slate-700/80 bg-[#0D1527] pl-9 text-sm"
          />
        </div>
        <div className="flex items-center gap-3">
          <Select
            value={sort}
            onValueChange={(v: string) => {
              setSort(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-11 w-44 border-slate-700/80 bg-[#0D1527] text-sm" data-testid="sort-books-select" aria-label="Sort results">
              <SelectValue>{(v: string) => (v === "recent" ? "Recently added" : v === "title" ? "Title A–Z" : "Most borrowed")}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recent">Recently added</SelectItem>
              <SelectItem value="title">Title A–Z</SelectItem>
              <SelectItem value="popular">Most borrowed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Filter chips */}
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter books by engineering department">
        <FilterChip active={category === "all"} onClick={() => { setCategory("all"); setPage(1); }} testid="filter-category-all">
          All departments
        </FilterChip>
        {(categories ?? []).map((cat) => (
          <FilterChip
            key={cat.slug}
            active={category === cat.slug}
            onClick={() => { setCategory(cat.slug); setPage(1); }}
            testid={`filter-category-${cat.slug}`}
            color={cat.color}
          >
            {cat.name}
          </FilterChip>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2" aria-label="Filter books by availability">
        {AVAILABILITY.map((a) => (
          <FilterChip active={availability === a.value} onClick={() => { setAvailability(a.value); setPage(1); }} testid={`filter-availability-${a.value}`}>
            {a.label}
          </FilterChip>
        ))}
        <button
          type="button"
          onClick={resetFilters}
          data-testid="filters-reset-button"
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-amber-300"
        >
          <FilterX className="h-3.5 w-3.5" aria-hidden /> Reset
        </button>
      </div>

      {/* Results */}
      {isLoading ? (
        <PageLoader label="Searching the shelves…" />
      ) : data && data.items.length === 0 ? (
        <div className="mt-14 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-700/70 py-16 text-center" data-testid="books-empty-state">
          <Search className="h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="font-heading text-lg text-foreground">No books matched your search</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Try a different title, author or ISBN — or ask the RCE Knowledge Assistant for the nearest
            match in the catalogue.
          </p>
          <button type="button" onClick={resetFilters} className="text-sm font-semibold text-amber-300 hover:text-amber-200">
            Clear all filters
          </button>
        </div>
      ) : (
        <>
          <p className="mt-8 font-mono text-xs text-muted-foreground" data-testid="results-count">
            {isFetching ? "…" : ""}{data ? `${data.total.toLocaleString("en-IN")} titles found` : "Loading…"}
          </p>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="books-grid">
            {(data?.items ?? []).map((book, i) => (
              <BookCard key={book.id} book={book} index={i % PAGE_SIZE} />
            ))}
          </div>

          {totalPages > 1 && (
            <nav className="mt-10 flex items-center justify-center gap-3" aria-label="Pagination">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                data-testid="pagination-prev-button"
                className="rounded-md border border-slate-700/80 px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-amber-500/50 disabled:opacity-30"
              >
                Previous
              </button>
              <span className="font-mono text-xs text-muted-foreground">
                Page {data?.page ?? page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                data-testid="pagination-next-button"
                className="rounded-md border border-slate-700/80 px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-amber-500/50 disabled:opacity-30"
              >
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  testid,
  color,
  children,
}: {
  active: boolean;
  onClick: () => void;
  testid: string;
  color?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testid}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
        active
          ? "border-amber-500/60 bg-amber-500/15 text-amber-300"
          : "border-slate-700/80 text-slate-300 hover:border-amber-500/40 hover:text-amber-200"
      }`}
    >
      {color && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />}
      {children}
    </button>
  );
}