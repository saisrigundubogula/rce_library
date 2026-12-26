import { useQuery } from "@tanstack/react-query";
import { Crown, Flame, Lock, Medal, Users } from "lucide-react";
import { apiGet } from "@/lib/api";
import type { Leaderboard } from "@/lib/types";
import { cn } from "@/lib/utils";

const PODIUM = ["#D47F1E", "#8A8F98", "#A0643A"]; // gold-orange, silver, bronze

export function DepartmentLeaderboard() {
  const { data } = useQuery({
    queryKey: ["leaderboard"],
    queryFn: () => apiGet<Leaderboard>("/leaderboard"),
  });
  if (!data) return <div className="mt-6 h-72 animate-pulse rounded-2xl border border-border bg-card" />;

  const mine = data.departments.find((d) => d.is_mine);
  const maxStreak = Math.max(...data.departments.map((d) => d.avg_streak), 1);

  return (
    <section className="mt-6 rounded-2xl border border-border bg-card p-5 sm:p-6" data-testid="leaderboard-section">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Department leaderboard · {data.month_label}</p>
          <h2 className="mt-1 font-heading text-xl font-semibold text-foreground">Which department reads the most?</h2>
          <p className="mt-1 text-xs text-muted-foreground">Ranked by average reading streak, then books borrowed this month.</p>
        </div>
        {data.my_rank_in_department && (
          <div className="rounded-xl border border-primary/25 bg-primary/[0.06] px-4 py-2.5 text-right" data-testid="leaderboard-my-rank">
            <p className="font-mono text-lg font-semibold text-foreground">
              #{data.my_rank_in_department}
              <span className="text-xs font-normal text-muted-foreground"> of {data.department_size}</span>
            </p>
            <p className="text-[11px] text-muted-foreground">your rank in your department</p>
          </div>
        )}
      </div>

      <ol className="mt-5 space-y-2.5" data-testid="leaderboard-list">
        {data.departments.map((d) => (
          <li
            key={d.department}
            data-testid={`leaderboard-row-${d.rank}`}
            data-mine={d.is_mine}
            className={cn(
              "grid grid-cols-[2.25rem_1fr_auto] items-center gap-3 rounded-xl border px-3 py-3 transition-[transform,border-color] duration-300 hover:-translate-y-0.5 sm:grid-cols-[2.25rem_1fr_9rem_auto]",
              d.is_mine ? "border-primary/40 bg-primary/[0.07]" : "border-border bg-background",
            )}
          >
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full font-mono text-sm font-bold"
              style={d.rank <= 3 ? { backgroundColor: `${PODIUM[d.rank - 1]}22`, color: PODIUM[d.rank - 1] } : undefined}
              aria-label={`Rank ${d.rank}`}
            >
              {d.rank === 1 ? <Crown className="h-4.5 w-4.5" aria-hidden /> : d.rank <= 3 ? <Medal className="h-4.5 w-4.5" aria-hidden /> : d.rank}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {d.department}
                {d.is_mine && <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">You</span>}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1"><Users className="h-3 w-3" aria-hidden />{d.active_readers}/{d.students} reading this month</span>
                <span>{d.books_this_month} book{d.books_this_month === 1 ? "" : "s"} this month</span>
                <span>best streak {d.top_streak} mo</span>
              </p>
            </div>
            <div className="hidden h-2 overflow-hidden rounded-full bg-secondary sm:block" aria-hidden>
              <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${(d.avg_streak / maxStreak) * 100}%` }} />
            </div>
            <p className="flex items-center gap-1 font-mono text-sm font-semibold text-foreground" title="Average current streak (months)">
              <Flame className="h-4 w-4 text-primary" aria-hidden />
              {d.avg_streak.toFixed(1)}
            </p>
          </li>
        ))}
      </ol>

      <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted-foreground" data-testid="leaderboard-privacy-note">
        <Lock className="h-3 w-3" aria-hidden />
        Only department totals are shown — no student's name or borrowing history is ever visible to others.
        {mine && mine.rank > 1 && ` Borrow a book this month to help ${mine.department} climb!`}
      </p>
    </section>
  );
}