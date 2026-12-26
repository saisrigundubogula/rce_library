import { Link } from "react-router-dom";
import { MapPin } from "lucide-react";
import { AvailabilityBadge } from "./AvailabilityBadge";
import { BookCoverImage } from "./TypographicCover";
import { CATEGORY_COLORS } from "./TypographicCover";
import type { Book } from "@/lib/types";

export function BookCard({ book, index = 0 }: { book: Book; index?: number }) {
  const color = CATEGORY_COLORS[book.category] ?? "#F59E0B";
  return (
    <article
      data-testid={`book-card-${book.id}`}
      className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_18px_45px_-20px_rgba(181,98,15,0.35)]"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <Link to={`/books/${book.id}`} className="block p-4 pb-0" aria-label={`View details of ${book.title}`}>
        <div className="relative">
          <BookCoverImage book={book} className="aspect-[2/3] shadow-lg" />
          {book.featured && (
            <span className="absolute left-2 top-2 rounded-sm bg-primary/90 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
              Featured
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <span
          className="w-fit rounded-sm px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em]"
          style={{ color, backgroundColor: `${color}1f` }}
        >
          {book.category_name}
        </span>
        <Link to={`/books/${book.id}`} className="font-heading text-base font-semibold leading-snug text-foreground hover:text-primary/80 transition-colors line-clamp-2">
          {book.title}
        </Link>
        <p className="text-sm text-muted-foreground line-clamp-1">{book.author}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          <AvailabilityBadge available={book.available_copies} total={book.total_copies} />
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
            <MapPin className="h-3 w-3" aria-hidden />
            {book.rack_number} · {book.shelf_number}
          </span>
        </div>
        <Link
          to={`/books/${book.id}`}
          data-testid={`book-card-view-${book.id}`}
          className="mt-1 inline-flex items-center justify-center rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary/80"
        >
          View Details
        </Link>
      </div>
    </article>
  );
}