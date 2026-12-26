import { cn } from "@/lib/utils";
import type { Book } from "@/lib/types";
import { useEffect, useState } from "react";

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
        "relative flex aspect-[2/3] w-full flex-col justify-between overflow-hidden rounded-md border border-black/10 bg-[#33302C] shadow-[inset_-6px_0_10px_-6px_rgba(0,0,0,0.5)] p-4 text-left",
        className,
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1.5"
        style={{ backgroundColor: CATEGORY_COLORS[book.category] ?? "#D47F1E" }}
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
          style={{ color: CATEGORY_COLORS[book.category] ?? "#D47F1E" }}
        >
          {book.category_name || "RCE Library"}
        </p>
        <p className="mt-2 line-clamp-4 font-heading text-lg font-semibold leading-snug text-[#FBF5EC]">
          {book.title}
        </p>
        <p className="mt-2 line-clamp-2 text-xs text-[#D8CFC3]">{book.author}</p>
      </div>
      <div className="pl-2">
        <p className="font-mono text-[10px] uppercase tracking-widest text-[#FBF5EC]0">
          {book.book_code || "RCE Library"}
        </p>
      </div>
    </div>
  );
}

export const CATEGORY_COLORS: Record<string, string> = {
  "computer-science": "#1B8BC7",
  mathematics: "#2F855A",
  electronics: "#D47F1E",
  mechanical: "#C8102E",
  civil: "#0D9488",
  general: "#7C5CB8",
};

export function BookCoverImage({ book, className }: { book: Book; className?: string }) {
  const [failed, setFailed] = useState(false);
  const isbn = normalizeIsbn(book.isbn);
  const openLibraryUrl =
    isbn && book.cover_lookup_status !== "unavailable"
      ? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`
      : null;
  const coverUrl = book.cover_path
    ? book.cover_path.startsWith("https://")
      ? book.cover_path
      : `/api/files/covers/${book.cover_path}`
    : openLibraryUrl;

  useEffect(() => {
    setFailed(false);
  }, [book.id, book.cover_path, isbn]);

  if (coverUrl && !failed) {
    return (
      <img
        src={coverUrl}
        alt={`Cover of ${book.title}`}
        className={cn("aspect-[2/3] w-full rounded-md bg-[#FBF5EC] object-contain", className)}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  return <TypographicCover book={book} className={className} />;
}

function normalizeIsbn(value: string): string | null {
  const isbn = value.replace(/[-\s]/g, "").toUpperCase();
  if (/^\d{13}$/.test(isbn)) {
    const checksum = [...isbn.slice(0, 12)].reduce(
      (sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0,
    );
    return (10 - (checksum % 10)) % 10 === Number(isbn[12]) ? isbn : null;
  }
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const checksum = [...isbn.slice(0, 9)].reduce(
      (sum, digit, index) => sum + Number(digit) * (10 - index),
      0,
    );
    const checkDigit = (11 - (checksum % 11)) % 11;
    return (checkDigit === 10 ? "X" : String(checkDigit)) === isbn[9] ? isbn : null;
  }
  return null;
}