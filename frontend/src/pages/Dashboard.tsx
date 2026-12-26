import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { AlertTriangle, BellOff, CheckCircle2, Info, MailOpen } from "lucide-react";
import { toast } from "sonner";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { useMe } from "@/lib/session";
import type { BorrowRequest, BorrowTransaction, Notification } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageLoader } from "@/components/common/PageLoader";
import { cn } from "@/lib/utils";

function dueStatus(dueDate: string): { label: string; tone: string } {
  const days = differenceInCalendarDays(parseISO(dueDate), new Date());
  if (days < 0) return { label: `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} · fine ₹${Math.abs(days) * 5}`, tone: "border-red-400/30 bg-red-400/10 text-red-300" };
  if (days <= 3) return { label: `Due ${days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`}`, tone: "border-amber-400/30 bg-amber-400/10 text-amber-300" };
  return { label: `Due in ${days} days`, tone: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" };
}

export default function Dashboard() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();

  const { data: transactions, isLoading } = useQuery({
    queryKey: ["my-transactions"],
    queryFn: () => apiGet<BorrowTransaction[]>("/my/transactions"),
  });
  const { data: requests } = useQuery({
    queryKey: ["my-requests"],
    queryFn: () => apiGet<BorrowRequest[]>("/my/requests"),
  });
  const { data: notifications } = useQuery({
    queryKey: ["my-notifications"],
    queryFn: () => apiGet<Notification[]>("/my/notifications"),
  });

  const markRead = useMutation({
    mutationFn: () => apiPost("/my/notifications/read-all"),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-notifications"] });
      toast.success("All notifications marked as read");
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  if (!me) return <PageLoader />;

  const active = (transactions ?? []).filter((t) => t.status === "active");
  const returned = (transactions ?? []).filter((t) => t.status === "returned");
  const pending = (requests ?? []).filter((r) => r.status === "pending");
  const unread = (notifications ?? []).filter((n) => !n.is_read).length;

  const tiles = [
    { label: "Books with me", value: active.length, testid: "dashboard-stat-active" },
    { label: "Books returned", value: returned.length, testid: "dashboard-stat-returned" },
    { label: "Pending requests", value: pending.length, testid: "dashboard-stat-pending" },
    { label: "Unread alerts", value: unread, testid: "dashboard-stat-notifications" },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400/90">My Library</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl" data-testid="dashboard-welcome">
        Welcome back, {me.full_name.split(" ")[0]}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {me.department} · {me.year_of_study} — your borrowing world at a glance.
      </p>

      {/* Profile + tiles */}
      <div className="mt-8 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-amber-500/20 bg-card p-5 sm:col-span-2 lg:col-span-1" data-testid="dashboard-profile-card">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 font-heading text-xl font-bold text-amber-300">
            {me.full_name.slice(0, 1)}
          </span>
          <p className="mt-3 font-heading text-lg font-semibold text-foreground">{me.full_name}</p>
          <p className="font-mono text-xs text-amber-300">{me.student_id}</p>
          <dl className="mt-4 space-y-1.5 text-xs text-muted-foreground">
            <div className="flex justify-between gap-2"><dt>Department</dt><dd className="text-right text-slate-300">{me.department}</dd></div>
            <div className="flex justify-between gap-2"><dt>Year</dt><dd className="text-slate-300">{me.year_of_study}</dd></div>
            <div className="flex justify-between gap-2"><dt>Email</dt><dd className="truncate text-slate-300">{me.email}</dd></div>
            <div className="flex justify-between gap-2"><dt>Member since</dt><dd className="font-mono text-slate-300">{format(parseISO(me.created_at), "MMM yyyy")}</dd></div>
          </dl>
        </div>
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-2xl border border-slate-800/80 bg-card p-5" data-testid={tile.testid}>
            <p className="font-mono text-3xl font-semibold text-amber-300">{tile.value}</p>
            <p className="mt-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">{tile.label}</p>
          </div>
        ))}
      </div>

      <Tabs defaultValue="active" className="mt-8">
        <TabsList className="bg-[#111C35]" data-testid="dashboard-tabs">
          <TabsTrigger value="active" data-testid="dashboard-tab-active">Books with me ({active.length})</TabsTrigger>
          <TabsTrigger value="requests" data-testid="dashboard-tab-requests">My requests ({pending.length})</TabsTrigger>
          <TabsTrigger value="history" data-testid="dashboard-tab-history">History ({returned.length})</TabsTrigger>
          <TabsTrigger value="alerts" data-testid="dashboard-tab-alerts">Notifications{unread ? ` (${unread})` : ""}</TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="mt-4">
          {isLoading ? <PageLoader /> : active.length === 0 ? (
            <EmptyState testid="dashboard-empty-active" text="No books with you right now. Discover the catalogue and request your first read." />
          ) : (
            <Table data-testid="dashboard-active-loans-table">
              <TableHeader>
                <TableRow className="border-slate-800">
                  <TableHead>Book</TableHead>
                  <TableHead>Borrowed</TableHead>
                  <TableHead>Due date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {active.map((t) => {
                  const status = dueStatus(t.due_date);
                  return (
                    <TableRow key={t.id} data-testid={`dashboard-loan-row-${t.id}`} className="border-slate-800/70">
                      <TableCell>
                        <p className="font-semibold text-foreground">{t.book_title}</p>
                        <p className="font-mono text-xs text-muted-foreground">{t.book_code}</p>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{format(parseISO(t.borrow_date), "dd MMM yyyy")}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{format(parseISO(t.due_date), "dd MMM yyyy")}</TableCell>
                      <TableCell><span className={`inline-block rounded-full border px-2.5 py-1 text-[11px] font-semibold ${status.tone}`}>{status.label}</span></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </TabsContent>

        <TabsContent value="requests" className="mt-4" data-testid="dashboard-requests-list">
          {(requests ?? []).length === 0 ? (
            <EmptyState testid="dashboard-empty-requests" text="No borrowing requests yet — open any book and tap Request to Borrow." />
          ) : (
            <ul className="space-y-3">
              {(requests ?? []).map((r) => (
                <li key={r.id} data-testid={`dashboard-request-row-${r.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-card p-4">
                  <div>
                    <p className="font-semibold text-foreground">{r.book_title}</p>
                    <p className="text-xs text-muted-foreground">Requested on {format(parseISO(r.created_at), "dd MMM yyyy")}</p>
                    {r.rejection_reason && <p className="mt-1 text-xs text-red-300">Reason: {r.rejection_reason}</p>}
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      r.status === "pending" && "border-amber-400/30 bg-amber-400/10 text-amber-300",
                      r.status === "approved" && "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
                      r.status === "rejected" && "border-red-400/30 bg-red-400/10 text-red-300",
                    )}
                    data-testid={`dashboard-request-status-${r.id}`}
                  >
                    {r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          {returned.length === 0 ? (
            <EmptyState testid="dashboard-empty-history" text="Your returned books will appear here." />
          ) : (
            <Table data-testid="dashboard-history-table">
              <TableHeader>
                <TableRow className="border-slate-800">
                  <TableHead>Book</TableHead>
                  <TableHead>Borrowed</TableHead>
                  <TableHead>Returned</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {returned.map((t) => (
                  <TableRow key={t.id} data-testid={`dashboard-history-row-${t.id}`} className="border-slate-800/70">
                    <TableCell className="font-semibold text-foreground">{t.book_title}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{format(parseISO(t.borrow_date), "dd MMM yyyy")}</TableCell>
                    <TableCell className="text-sm text-emerald-300">{t.return_date ? format(parseISO(t.return_date), "dd MMM yyyy") : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TabsContent>

        <TabsContent value="alerts" className="mt-4" data-testid="dashboard-notifications-list">
          <div className="mb-3 flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => markRead.mutate()}
              disabled={unread === 0 || markRead.isPending}
              data-testid="dashboard-mark-read-button"
            >
              <MailOpen className="mr-1.5 h-4 w-4" aria-hidden /> Mark all read
            </Button>
          </div>
          {(notifications ?? []).length === 0 ? (
            <EmptyState testid="dashboard-empty-notifications" text="No notifications yet." />
          ) : (
            <ul className="space-y-3">
              {(notifications ?? []).map((n) => (
                <li
                  key={n.id}
                  data-testid={`dashboard-notification-${n.id}`}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-4",
                    n.is_read ? "border-slate-800/80 bg-card" : "border-amber-500/25 bg-amber-500/[0.06]",
                  )}
                >
                  {n.kind === "warning" ? (
                    <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-400" aria-hidden />
                  ) : n.kind === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-400" aria-hidden />
                  ) : (
                    <Info className="mt-0.5 h-4.5 w-4.5 shrink-0 text-sky-400" aria-hidden />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-foreground">{n.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{n.body}</p>
                    <p className="mt-1 font-mono text-[10px] text-slate-500">{format(parseISO(n.created_at), "dd MMM, HH:mm")}</p>
                  </div>
                  {!n.is_read && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-amber-400" aria-label="Unread" />}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function EmptyState({ text, testid }: { text: string; testid: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-700/70 py-14 text-center" data-testid={testid}>
      <BellOff className="h-7 w-7 text-muted-foreground" aria-hidden />
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
    </div>
  );
}