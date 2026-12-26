import { cn } from "@/lib/utils";
import type { Book } from "@/lib/types";

// Category-tinted typographic cover used whenever a book has no uploaded cover image.
export function TypographicCover({
  book,
  className,
}: {
  book: Pick<Book, "title" | "author" | "category_name" | "category" | "book_code">;
  className?: string;
}) {
  const initial = book.title.replace(/^(the|a|an)\s+/i, "").charAt(0).toUpperCase();
  return (
    <div
      data-testid="typographic-book-cover"
      className={cn(
        "relative flex aspect-[2/3] w-full flex-col justify-between overflow-hidden rounded-md border border-slate-700/60 bg-[#0E1830] p-4 text-left",
        className,
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1.5"
        style={{ backgroundColor: CATEGORY_COLORS[book.category] ?? "#F59E0B" }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -right-6 -top-8 select-none font-heading text-[7rem] font-semibold leading-none text-white/[0.05]"
      >
        {initial}
      </span>
      <div className="pl-2">
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.18em]"
          style={{ color: CATEGORY_COLORS[book.category] ?? "#F59E0B" }}
        >
          {book.category_name || "RCE Library"}
        </p>
        <p className="mt-2 line-clamp-4 font-heading text-lg font-semibold leading-snug text-slate-50">
          {book.title}
        </p>
        <p className="mt-2 line-clamp-2 text-xs text-slate-400">{book.author}</p>
      </div>
      <div className="pl-2">
        <p className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
          {book.book_code || "RCE Library"}
        </p>
      </div>
    </div>
  );
}

export const CATEGORY_COLORS: Record<string, string> = {
  "computer-science": "#38BDF8",
  mathematics: "#34D399",
  electronics: "#F59E0B",
  mechanical: "#FB923C",
  civil: "#0D9488",
  general: "#A78BFA",
};

export function BookCoverImage({ book, className }: { book: Book; className?: string }) {
  if (book.cover_path) {
    return (
      <img
        src={`/api/files/covers/${book.cover_path}`}
        alt={`Cover of ${book.title}`}
        className={cn("aspect-[2/3] w-full rounded-md object-cover", className)}
        loading="lazy"
      />
    );
  }
  return <TypographicCover book={book} className={className} />;
}