import { cn } from "@/lib/utils";

export function AvailabilityBadge({
  available,
  total,
  className,
}: {
  available: number;
  total: number;
  className?: string;
}) {
  const out = available <= 0;
  return (
    <span
      data-testid="availability-badge"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
        out
          ? "border-red-400/30 bg-red-400/10 text-red-300"
          : "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn("h-1.5 w-1.5 rounded-full", out ? "bg-red-400" : "bg-emerald-400 animate-pulse")}
      />
      {out ? "All copies borrowed" : `${available} of ${total} available`}
    </span>
  );
}