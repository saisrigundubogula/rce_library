import { useQuery } from "@tanstack/react-query";
import { Award, BookMarked, BookOpen, Clock3, Compass, Flame, GraduationCap, Trophy } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { Achievements } from "@/lib/types";
import { cn } from "@/lib/utils";

const BADGE_ICONS: Record<string, typeof Award> = {
  "first-chapter": BookOpen,
  bookworm: BookMarked,
  scholar: GraduationCap,
  explorer: Compass,
  "on-time": Clock3,
  "hat-trick": Trophy,
};

export function ReadingStreak() {
  const { data } = useQuery({
    queryKey: ["my-achievements"],
    queryFn: () => apiGet<Achievements>("/my/achievements"),
  });
  if (!data) return <div className="mt-6 h-56 animate-pulse rounded-2xl border border-border bg-card" />;

  const max = Math.max(...data.months.map((m) => m.count), 1);
  const earned = data.badges.filter((b) => b.earned).length;
  const lit = data.current_streak > 0;

  return (
    <section className="mt-6 grid gap-4 lg:grid-cols-5" data-testid="reading-streak-section">
      {/* Streak */}
      <div className="rounded-2xl border border-primary/20 bg-card p-5 lg:col-span-2" data-testid="streak-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Reading streak</p>
            <p className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-4xl font-semibold text-foreground" data-testid="streak-current">{data.current_streak}</span>
              <span className="text-sm text-muted-foreground">month{data.current_streak === 1 ? "" : "s"} in a row</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground" data-testid="streak-hint">
              {data.streak_active_this_month
                ? "You've borrowed this month — streak secured!"
                : lit
                  ? "Borrow a book this month to keep your streak alive."
                  : "Borrow a book this month to start a streak."}
              {" "}Best: <span className="font-mono text-foreground">{data.best_streak}</span>
            </p>
          </div>
          <span
            className={cn(
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-colors",
              lit ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground",
            )}
            aria-hidden
          >
            <Flame className={cn("h-6 w-6", lit && "animate-pulse")} />
          </span>
        </div>
        <div className="mt-5 flex h-24 items-end gap-2" data-testid="streak-months">
          {data.months.map((m) => (
            <div key={m.month} className="flex flex-1 flex-col items-center gap-1.5" title={`${m.count} book${m.count === 1 ? "" : "s"} in ${m.label}`}>
              <span className="font-mono text-[10px] text-muted-foreground">{m.count || ""}</span>
              <div
                className={cn("w-full rounded-md transition-[height] duration-500", m.count ? "bg-primary" : "bg-secondary")}
                style={{ height: `${m.count ? Math.max((m.count / max) * 56, 8) : 6}px` }}
              />
              <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{m.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Badges */}
      <div className="rounded-2xl border border-border bg-card p-5 lg:col-span-3" data-testid="badges-card">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Badges</p>
          <p className="font-mono text-xs text-muted-foreground" data-testid="badges-earned-count">{earned}/{data.badges.length} earned</p>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {data.badges.map((b) => {
            const Icon = BADGE_ICONS[b.id] ?? Award;
            return (
              <li
                key={b.id}
                data-testid={`badge-${b.id}`}
                data-earned={b.earned}
                className={cn(
                  "rounded-xl border p-3 transition-[transform,border-color] duration-300 hover:-translate-y-0.5",
                  b.earned ? "border-primary/30 bg-primary/[0.06]" : "border-dashed border-border bg-background",
                )}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-full",
                    b.earned ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground",
                  )}
                  aria-hidden
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <p className={cn("mt-2 text-sm font-semibold", b.earned ? "text-foreground" : "text-muted-foreground")}>{b.name}</p>
                <p className="text-[11px] leading-snug text-muted-foreground">{b.description}</p>
                {!b.earned && (
                  <div className="mt-2">
                    <div className="h-1 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full bg-[#1B8BC7]" style={{ width: `${(b.progress / b.target) * 100}%` }} />
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-muted-foreground">{b.progress}/{b.target}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}