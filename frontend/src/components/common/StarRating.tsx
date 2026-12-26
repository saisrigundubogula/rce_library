import { cn } from "@/lib/utils";

const SIZES = { sm: "h-4 w-3.5", md: "h-5 w-4.5", lg: "h-8 w-7" } as const;

export function StarRating({
  value,
  size = "md",
  className,
}: {
  value: number;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`Rated ${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <svg
          key={star}
          viewBox="0 0 24 24"
          className={cn(SIZES[size], star <= Math.round(value) ? "fill-amber-400 text-amber-400" : "fill-transparent text-muted-foreground/40")}
          strokeWidth="1.6"
          aria-hidden
        >
          <path d="M12 2.5l2.9 5.9 6.5.94-4.7 4.58 1.1 6.48L12 17.35 6.2 20.4l1.1-6.48L2.6 9.34l6.5-.94L12 2.5z" />
        </svg>
      ))}
    </span>
  );
}

export function StarRatingInput({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center gap-1.5" data-testid="feedback-rating-input">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          data-testid={`feedback-rating-star-${star}`}
          aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
          onClick={() => onChange(star)}
          className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <svg
            viewBox="0 0 24 24"
            className={cn(
              "h-8 w-8 transition-transform duration-200 hover:scale-110",
              star <= value ? "fill-amber-400 text-amber-400" : "fill-transparent text-muted-foreground/40",
            )}
            strokeWidth="1.6"
          >
            <path d="M12 2.5l2.9 5.9 6.5.94-4.7 4.58 1.1 6.48L12 17.35 6.2 20.4l1.1-6.48L2.6 9.34l6.5-.94L12 2.5z" />
          </svg>
        </button>
      ))}
    </div>
  );
}