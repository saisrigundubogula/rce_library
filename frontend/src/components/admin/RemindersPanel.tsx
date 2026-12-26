import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { CalendarClock, MailCheck, Send } from "lucide-react";
import { toast } from "sonner";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import type { ReminderRun } from "@/lib/types";
import { Button } from "@/components/ui/button";

export function RemindersPanel() {
  const queryClient = useQueryClient();
  const { data: runs } = useQuery({
    queryKey: ["admin-reminders"],
    queryFn: () => apiGet<ReminderRun[]>("/admin/reminders"),
  });

  const runNow = useMutation({
    mutationFn: () => apiPost<ReminderRun>("/admin/reminders/run"),
    onSuccess: (run) => {
      if (run.emails_sent > 0) {
        toast.success(`Sent ${run.emails_sent} reminder email${run.emails_sent === 1 ? "" : "s"}`, {
          description: `Covering ${run.items} loan${run.items === 1 ? "" : "s"} — ${run.recipients.join(", ")}`,
        });
      } else if (run.failures > 0) {
        toast.error(run.last_error ?? "Reminder emails could not be sent");
      } else {
        toast.info("Everyone is up to date — no new reminders were due");
      }
      void queryClient.invalidateQueries({ queryKey: ["admin-reminders"] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  return (
    <div className="grid gap-6 lg:grid-cols-5" data-testid="admin-reminders-panel">
      <section className="rounded-2xl border border-primary/20 bg-card p-6 lg:col-span-2">
        <MailCheck className="h-6 w-6 text-primary" aria-hidden />
        <h3 className="mt-3 font-heading text-lg font-semibold text-foreground">Due-date reminder emails</h3>
        <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground">
          <li>• <span className="text-foreground">2 days before</span> a book is due, the borrower gets a friendly reminder.</li>
          <li>• Once a book is <span className="text-foreground">overdue</span>, they get a return notice with the fine so far (₹5/day).</li>
          <li>• Each stage is emailed <span className="text-foreground">once per loan</span>, and a matching notification appears in the student's dashboard.</li>
        </ul>
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-xs text-foreground/80">
          <CalendarClock className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          Runs automatically every hour, 9:00 AM – 8:00 PM IST.
        </p>
        <Button className="mt-5 w-full font-semibold" onClick={() => runNow.mutate()} disabled={runNow.isPending} data-testid="admin-reminders-run-button">
          <Send className="mr-1.5 h-4 w-4" aria-hidden />
          {runNow.isPending ? "Sending…" : "Send due reminders now"}
        </Button>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Demo accounts use made-up addresses, so their emails go to a test inbox.
        </p>
      </section>

      <section className="rounded-2xl border border-border bg-card p-6 lg:col-span-3">
        <h3 className="font-heading text-lg font-semibold text-foreground">Recent runs</h3>
        {(runs ?? []).length === 0 ? (
          <p className="mt-6 rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground" data-testid="admin-reminders-empty">
            No reminder runs yet. The first scheduled run happens at the next hour between 9 AM and 8 PM IST.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border" data-testid="admin-reminders-runs">
            {(runs ?? []).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid={`admin-reminder-run-${r.id}`}>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {r.emails_sent} email{r.emails_sent === 1 ? "" : "s"} · {r.items} loan{r.items === 1 ? "" : "s"}
                    {r.deferred > 0 && <span className="font-normal text-muted-foreground"> · {r.deferred} queued for next run</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {r.recipients.length ? r.recipients.join(", ") : "No reminders were due"}
                    {r.failures > 0 && <span className="text-red-700"> · {r.failures} failed{r.last_error ? ` (${r.last_error})` : ""}</span>}
                  </p>
                </div>
                <div className="text-right">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${r.trigger === "manual" ? "bg-primary/10 text-primary" : "bg-[#1B8BC7]/10 text-[#1B8BC7]"}`}>
                    {r.trigger === "manual" ? "Manual" : "Scheduled"}
                  </span>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">{format(parseISO(r.started_at), "dd MMM, HH:mm")}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}