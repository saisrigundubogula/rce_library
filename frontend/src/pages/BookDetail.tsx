import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Building2, CalendarDays, FileText, Landmark, Layers, LogIn, MapPin, Tag } from "lucide-react";
import { toast } from "sonner";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import type { Book } from "@/lib/types";
import { BookCoverImage, CATEGORY_COLORS } from "@/components/books/TypographicCover";
import { AvailabilityBadge } from "@/components/books/AvailabilityBadge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { PageLoader } from "@/components/common/PageLoader";
import { isLibrarianRole, useMe } from "@/lib/session";

export default function BookDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [note, setNote] = useState("");
  const [requestOpen, setRequestOpen] = useState(false);

  const { data: book, isLoading, isError } = useQuery({
    queryKey: ["book", id],
    queryFn: () => apiGet<Book>(`/books/${id}`),
    retry: false,
    enabled: Boolean(id),
  });

  const { data: related } = useQuery({
    queryKey: ["books", "related", book?.category, id],
    queryFn: () => apiGet<{ items: Book[] }>(`/books?category=${book!.category}&limit=5&sort=popular`),
    enabled: Boolean(book),
    retry: false,
  });

  const requestMutation = useMutation({
    mutationFn: () => apiPost("/borrow-requests", { book_id: book!.id, note: note || null }),
    onSuccess: () => {
      toast.success("Borrowing request submitted", {
        description: "The librarian will review it shortly. Track it in My Library.",
      });
      setRequestOpen(false);
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["my-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["book", id] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  if (isLoading) return <PageLoader label="Opening the catalogue record…" />;
  if (isError || !book) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-4 py-24 text-center">
        <FileText className="h-10 w-10 text-muted-foreground" aria-hidden />
        <h1 className="font-heading text-2xl text-foreground">Book not found</h1>
        <p className="text-sm text-muted-foreground">This record may have been removed from the catalogue.</p>
        <Button render={<Link to="/discover" />} variant="outline">Back to Discover</Button>
      </div>
    );
  }

  const color = CATEGORY_COLORS[book.category] ?? "#F59E0B";
  const gauge = Math.round((book.available_copies / Math.max(book.total_copies, 1)) * 100);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        data-testid="book-detail-back-button"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary/80"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back
      </button>

      <div className="mt-6 grid gap-10 lg:grid-cols-12">
        {/* Left: cover + location */}
        <div className="lg:col-span-4">
          <div className="mx-auto max-w-64">
            <BookCoverImage book={book} className="shadow-2xl" />
          </div>
          <div className="mt-6 rounded-xl border border-primary/20 bg-card p-5" data-testid="book-detail-location-card">
            <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
              <MapPin className="h-3.5 w-3.5" aria-hidden /> Shelf locator
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[
                { icon: Landmark, label: "Floor", value: book.floor || "Main" },
                { icon: Layers, label: "Rack", value: book.rack_number || "—" },
                { icon: BookCoverImageFallback, label: "Shelf", value: book.shelf_number || "—" },
              ].map((tile) => (
                <div key={tile.label} className="rounded-lg bg-background px-2 py-3" data-testid={`book-detail-location-${tile.label.toLowerCase()}`}>
                  <tile.icon className="mx-auto h-4 w-4 text-primary" aria-hidden />
                  <p className="mt-1.5 font-mono text-sm font-semibold text-foreground">{tile.value}</p>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{tile.label}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Go to {book.floor || "the main block"}, find rack <span className="font-mono text-foreground/80">{book.rack_number || "—"}</span> and look
              at shelf <span className="font-mono text-foreground/80">{book.shelf_number || "—"}</span>.
            </p>
          </div>
        </div>

        {/* Right: details */}
        <div className="lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color, backgroundColor: `${color}1f` }}>
              {book.category_name}
            </span>
            {book.featured && (
              <span className="rounded-sm bg-primary/90 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary-foreground">
                Featured
              </span>
            )}
            <span className="font-mono text-xs text-muted-foreground">{book.book_code}</span>
          </div>

          <h1 className="mt-3 font-heading text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl" data-testid="book-detail-title">
            {book.title}
          </h1>
          <p className="mt-2 text-base text-muted-foreground" data-testid="book-detail-author">by {book.author}</p>

          <div className="mt-5 flex flex-wrap items-center gap-4">
            <AvailabilityBadge available={book.available_copies} total={book.total_copies} />
            <div className="min-w-40 flex-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${gauge}%` }} />
              </div>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">{gauge}% of copies on the shelf</p>
            </div>
          </div>

          <p className="mt-6 max-w-3xl text-base leading-relaxed text-foreground/80" data-testid="book-detail-description">
            {book.description}
          </p>

          {/* Publication details */}
          <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-3" data-testid="book-detail-publication-details">
            {[
              { icon: FileText, label: "Book ID", value: book.book_code },
              { icon: Tag, label: "ISBN", value: book.isbn || "—" },
              { icon: Building2, label: "Publisher", value: book.publisher || "—" },
              { icon: CalendarDays, label: "Edition", value: book.edition || "—" },
              { icon: CalendarDays, label: "Publication year", value: book.publication_year ?? "—" },
              { icon: BookCoverImageFallback, label: "Times borrowed", value: String(book.times_borrowed) },
            ].map((row) => (
              <div key={row.label}>
                <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <row.icon className="h-3.5 w-3.5 text-primary" aria-hidden /> {row.label}
                </dt>
                <dd className="mt-1 font-mono text-sm text-foreground">{row.value}</dd>
              </div>
            ))}
          </dl>

          {/* Actions */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {isLibrarianRole(me?.role) ? (
              <Button render={<Link to="/librarian" />} variant="outline" className="font-semibold" data-testid="book-detail-admin-link">
                Manage in Librarian Console
              </Button>
            ) : me ? (
              <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
                <DialogTrigger
                  render={
                    <Button disabled={book.available_copies <= 0} className="font-semibold" data-testid="book-detail-request-button">
                      {book.available_copies <= 0 ? "No copies available" : "Request to Borrow"}
                    </Button>
                  }
                />
                <DialogContent className="border-border bg-card">
                  <DialogHeader>
                    <DialogTitle className="font-heading">Request to borrow</DialogTitle>
                  </DialogHeader>
                  <p className="text-sm text-muted-foreground">
                    <span className="text-foreground">{book.title}</span> — {book.available_copies} of{" "}
                    {book.total_copies} copies available. The librarian reviews requests during working
                    hours; the loan period is 14 days.
                  </p>
                  <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional note for the librarian (e.g. needed before internals)…"
                    data-testid="request-dialog-note"
                    className="border-border bg-background text-sm"
                    maxLength={500}
                  />
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setRequestOpen(false)} data-testid="request-dialog-cancel">Cancel</Button>
                    <Button
                      onClick={() => requestMutation.mutate()}
                      disabled={requestMutation.isPending}
                      className="font-semibold"
                      data-testid="request-dialog-submit"
                    >
                      {requestMutation.isPending ? "Submitting…" : "Submit request"}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            ) : (
              <Button render={<Link to={`/login?next=${encodeURIComponent(`/books/${book.id}`)}`} />} className="font-semibold" data-testid="book-detail-login-link">
                <LogIn className="mr-1.5 h-4 w-4" aria-hidden /> Login to request this book
              </Button>
            )}
          </div>

          {/* Related */}
          {related && related.items.filter((b) => b.id !== book.id).length > 0 && (
            <section className="mt-12" data-testid="related-books">
              <h2 className="font-heading text-xl font-semibold text-foreground">Readers also borrowed</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {related.items.filter((b) => b.id !== book.id).slice(0, 4).map((b) => (
                  <Link
                    key={b.id}
                    to={`/books/${b.id}`}
                    data-testid={`related-book-card-${b.id}`}
                    className="flex gap-3 rounded-xl border border-border bg-card p-3 transition-[border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-primary/30"
                  >
                    <div className="w-12 shrink-0">
                      <BookCoverImage book={b} />
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{b.title}</p>
                      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{b.author}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

// Small decorative glyph reused in the tiles above.
function BookCoverImageFallback({ className }: { className?: string }) {
  return <Layers className={className} aria-hidden />;
}