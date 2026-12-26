import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookMarked, BookOpen, Building2, LibraryBig, ScanSearch, Send, UserCheck } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { BookListResponse, Book, CategoryInfo, LibraryStats } from "@/lib/types";
import { BookCard } from "@/components/books/BookCard";
import { BookCoverImage } from "@/components/books/TypographicCover";
import { AvailabilityBadge } from "@/components/books/AvailabilityBadge";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/session";

function useLibraryStats() {
  return useQuery({
    queryKey: ["stats"],
    queryFn: () => apiGet<LibraryStats>("/stats"),
    retry: false,
  });
}

const STEPS = [
  { icon: ScanSearch, title: "Discover", text: "Search the catalogue by title, author, ISBN, subject or even shelf number." },
  { icon: Send, title: "Request", text: "Found an available copy? Place a borrowing request in one click." },
  { icon: UserCheck, title: "Librarian approves", text: "The library desk verifies your request and issues the book." },
  { icon: BookMarked, title: "Borrow & return", text: "Keep it for 14 days. Returns update the catalogue instantly." },
];

export default function Home() {
  const { data: stats } = useLibraryStats();
  const { data: me } = useMe();

  const { data: featured } = useQuery({
    queryKey: ["books", "featured"],
    queryFn: () => apiGet<Book[]>("/books/featured?limit=3"),
    retry: false,
  });
  const { data: recent } = useQuery({
    queryKey: ["books", "recent"],
    queryFn: () => apiGet<BookListResponse>("/books?limit=8&sort=recent"),
    retry: false,
  });
  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiGet<CategoryInfo[]>("/categories"),
    retry: false,
  });

  const spotlight = featured?.[0];
  const statTiles = [
    { label: "Total Books", value: stats?.total_titles, testid: "stats-total-books" },
    { label: "Available Now", value: stats?.available_copies, testid: "stats-available-books" },
    { label: "Currently Borrowed", value: stats?.borrowed_copies, testid: "stats-borrowed-books" },
    { label: "Registered Students", value: stats?.registered_students, testid: "stats-registered-students" },
  ];

  return (
    <div className="relative">
      {/* ---------- HERO ---------- */}
      <section className="relative overflow-hidden border-b border-slate-800/60">
        <div className="absolute inset-0" aria-hidden>
          <img src="/library.jpg" alt="" className="h-full w-full object-cover" loading="eager" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,17,32,0.92)_0%,rgba(11,17,32,0.85)_60%,rgba(11,17,32,0.98)_100%)]" />
        </div>

        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-12 lg:pb-24 lg:pt-20">
          <div className="lg:col-span-7">
            <p className="inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">
              <Building2 className="h-3.5 w-3.5" aria-hidden />
              Ramachandra College of Engineering · Central Library
            </p>
            <h1 className="mt-5 max-w-2xl font-heading text-4xl font-semibold leading-[1.15] tracking-tight text-foreground sm:text-5xl">
              Every Great Idea Begins With Knowledge.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
              Explore an extensive academic collection, discover valuable resources and manage your
              learning journey through the RCE Digital Library.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button
                render={<Link to="/discover" />}
                data-testid="hero-explore-button"
                className="font-semibold shadow-[0_10px_30px_-10px_rgba(245,158,11,0.7)]"
              >
                Explore Collection
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
              <Button
                render={<Link to={me ? (me.role === "admin" ? "/admin" : "/dashboard") : "/login"} />}
                variant="outline"
                data-testid="hero-portal-button"
                className="border-slate-600/70 bg-slate-900/40 font-semibold text-foreground backdrop-blur hover:border-amber-500/50 hover:text-amber-300"
              >
                {me ? (me.role === "admin" ? "Librarian Console" : "Student Portal") : "Student Portal"}
              </Button>
            </div>

            <dl className="mt-10 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4">
              {statTiles.map((tile) => (
                <div
                  key={tile.label}
                  data-testid={tile.testid}
                  className="rounded-lg border border-slate-700/60 bg-slate-900/60 px-3 py-3 backdrop-blur"
                >
                  <dd className="font-mono text-xl font-semibold text-amber-300">
                    {tile.value === undefined ? "—" : tile.value.toLocaleString("en-IN")}
                  </dd>
                  <dt className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    {tile.label}
                  </dt>
                </div>
              ))}
            </dl>
          </div>

          {/* Featured spotlight */}
          <div className="lg:col-span-5">
            {spotlight ? (
              <article
                data-testid="featured-spotlight-card"
                className="group relative rounded-2xl border border-amber-500/20 bg-slate-900/70 p-6 backdrop-blur transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400/90">
                  Featured this week
                </p>
                <div className="mt-4 flex gap-5">
                  <Link to={`/books/${spotlight.id}`} className="w-28 shrink-0 transition-transform duration-300 group-hover:rotate-1 group-hover:scale-[1.03]">
                    <BookCoverImage book={spotlight} className="shadow-xl" />
                  </Link>
                  <div className="min-w-0">
                    <Link to={`/books/${spotlight.id}`}>
                      <h2 className="font-heading text-lg font-semibold leading-snug text-foreground hover:text-amber-300">
                        {spotlight.title}
                      </h2>
                    </Link>
                    <p className="mt-1 text-sm text-muted-foreground">{spotlight.author}</p>
                    <div className="mt-3">
                      <AvailabilityBadge available={spotlight.available_copies} total={spotlight.total_copies} />
                    </div>
                    <p className="mt-3 inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-400">
                      {spotlight.floor} · Rack {spotlight.rack_number} · Shelf {spotlight.shelf_number}
                    </p>
                  </div>
                </div>
                <Link
                  to={`/books/${spotlight.id}`}
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300 hover:text-amber-200"
                  data-testid="spotlight-view-button"
                >
                  View details <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </article>
            ) : (
              <div className="h-64 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50" />
            )}
          </div>
        </div>
      </section>

      {/* ---------- FEATURED GRID ---------- */}
      <Section title="Featured Books" href="/discover" testid="home-featured-section" eyebrow="Hand-picked for every department">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {(featured ?? []).slice(0, 3).map((book, i) => (
            <BookCard key={book.id} book={book} index={i} />
          ))}
        </div>
      </Section>

      {/* ---------- RECENTLY ADDED ---------- */}
      <Section title="Recently Added" href="/discover" testid="home-recent-section" eyebrow="Fresh on the shelves">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(recent?.items ?? []).slice(0, 4).map((book, i) => (
            <BookCard key={book.id} book={book} index={i} />
          ))}
        </div>
      </Section>

      {/* ---------- POPULAR CATEGORIES ---------- */}
      <Section title="Popular Categories" href="/categories" testid="home-categories-section" eyebrow="Browse by department">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(categories ?? []).slice(0, 4).map((cat) => (
            <Link
              key={cat.slug}
              to={`/discover?category=${cat.slug}`}
              data-testid={`home-category-card-${cat.slug}`}
              className="group rounded-xl border border-slate-800/80 bg-card p-5 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-amber-500/30"
            >
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cat.color }} aria-hidden />
                <span className="font-heading text-base font-semibold text-foreground group-hover:text-amber-300">
                  {cat.name}
                </span>
              </span>
              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{cat.description}</p>
              <p className="mt-3 font-mono text-xs text-slate-400">{cat.book_count} titles</p>
            </Link>
          ))}
        </div>
      </Section>

      {/* ---------- HOW IT WORKS ---------- */}
      <section className="border-y border-slate-800/60 bg-[#0D1527]/60">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400/90">How the digital library works</p>
          <h2 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground">
            From search to shelf in four steps
          </h2>
          <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="relative rounded-xl border border-slate-800/80 bg-card p-5">
                <span className="absolute right-4 top-4 font-mono text-3xl font-semibold text-slate-700/70">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <step.icon className="h-6 w-6 text-amber-400" aria-hidden />
                <p className="mt-3 font-heading text-base font-semibold text-foreground">{step.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- ABOUT TEASER ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400/90">Inside the library</p>
            <h2 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground">
              A knowledge sanctuary for every engineer at RCE
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              The central library of Ramachandra College of Engineering holds thousands of volumes across
              six departments — from the newest machine-learning monographs to the classic Indian
              engineering texts — now with a smart digital catalogue, live availability and an AI
              assistant that knows exactly which shelf your book lives on.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button render={<Link to="/about" />} variant="outline" className="font-semibold" data-testid="home-about-button">
                About the Library
              </Button>
              <Button render={<Link to="/register" />} variant="ghost" className="font-semibold text-amber-300 hover:text-amber-200" data-testid="home-register-button">
                Create your student account <ArrowRight className="ml-1 h-4 w-4" aria-hidden />
              </Button>
            </div>
          </div>
          <div className="relative overflow-hidden rounded-2xl border border-slate-800/80">
            <img
              src="https://images.unsplash.com/photo-1521587760476-6c12a4b040da?q=80&w=1200&auto=format&fit=crop"
              alt="Students reading in a university library"
              className="h-72 w-full object-cover opacity-80 lg:h-80"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-[#0B1120]/40" aria-hidden />
            <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg border border-slate-700/60 bg-[#0B1120]/85 px-3 py-2 backdrop-blur">
              <LibraryBig className="h-4 w-4 text-amber-400" aria-hidden />
              <span className="font-mono text-xs text-slate-200">
                {stats ? `${stats.total_copies.toLocaleString("en-IN")} copies on the shelves` : "Loading collection…"}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function Section({
  title,
  eyebrow,
  href,
  testid,
  children,
}: {
  title: string;
  eyebrow: string;
  href: string;
  testid: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6" data-testid={testid}>
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400/90">{eyebrow}</p>
          <h2 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground">{title}</h2>
        </div>
        <Link to={href} className="group hidden items-center gap-1.5 text-sm font-semibold text-amber-300 hover:text-amber-200 sm:inline-flex">
          Browse all <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </div>
      {children}
    </section>
  );
}