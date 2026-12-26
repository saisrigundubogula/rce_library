import { BookOpen } from "lucide-react";

export function PageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-muted-foreground">
      <BookOpen className="h-6 w-6 animate-pulse text-primary" aria-hidden />
      <p className="text-sm">{label}</p>
    </div>
  );
}