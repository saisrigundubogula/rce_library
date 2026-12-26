import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { AlertTriangle, BellOff, CheckCircle2, Info, MailOpen, RefreshCw } from "lucide-react";
import { ReadingStreak } from "@/components/dashboard/ReadingStreak";
import { DepartmentLeaderboard } from "@/components/dashboard/DepartmentLeaderboard";
import { toast } from "sonner";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { useMe } from "@/lib/session";
import type { Book, BookListResponse, BorrowRequest, BorrowTransaction, Notification } from "@/lib/types";
import { BookCoverImage, TypographicCover } from "@/components/books/TypographicCover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageLoader } from "@/components/common/PageLoader";
import { cn } from "@/lib/utils";

function dueStatus(dueDate: string): { label: string; tone: string } {
  const days = differenceInCalendarDays(parseISO(dueDate), new Date());
  if (days < 0) return { label: `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} · fine ₹${Math.abs(days) * 5}`, tone: "border-red-600/30 bg-red-600/10 text-red-700" };
  if (days <= 3) return { label: `Due ${days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`}`, tone: "border-primary/30 bg-primary/10 text-primary" };
  return { label: `Due in ${days} days`, tone: "border-emerald-600/30 bg-emerald-600/10 text-emerald-700" };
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
  const { data: catalogue } = useQuery({
    queryKey: ["books", "student-dashboard-covers"],
    queryFn: () => apiGet<BookListResponse>("/books?limit=48&sort=title"),
    enabled: Boolean(me),
    retry: false,
  });

  const markRead = useMutation({
    mutationFn: () => apiPost("/my/notifications/read-all"),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-notifications"] });
      toast.success("All notifications marked as read");
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const renew = useMutation({
    mutationFn: (txnId: string) => apiPost<BorrowTransaction>(`/my/transactions/${txnId}/renew`),
    onSuccess: (t) => {
      toast.success("Renewal requested", { description: `The librarian will review “${t.book_title}” shortly.` });
      void queryClient.invalidateQueries({ queryKey: ["my-transactions"] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  if (!me) return <PageLoader />;

  const active = (transactions ?? []).filter((t) => t.status === "active");
  const returned = (transactions ?? []).filter((t) => t.status === "returned");
  const pending = (requests ?? []).filter((r) => r.status === "pending");
  const unread = (notifications ?? []).filter((n) => !n.is_read).length;
  const booksById = new Map((catalogue?.items ?? []).map((book) => [book.id, book]));

  const tiles = [
    { label: "Books with me", value: active.length, testid: "dashboard-stat-active" },
    { label: "Books returned", value: returned.length, testid: "dashboard-stat-returned" },
    { label: "Pending requests", value: pending.length, testid: "dashboard-stat-pending" },
    { label: "Unread alerts", value: unread, testid: "dashboard-stat-notifications" },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">My Library</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl" data-testid="dashboard-welcome">
        Welcome back, {me.full_name.split(" ")[0]}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {me.department} · {me.year_of_study} — your borrowing world at a glance.
      </p>

      {/* Profile + tiles */}
      <div className="mt-8 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-primary/20 bg-card p-5 sm:col-span-2 lg:col-span-1" data-testid="dashboard-profile-card">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 font-heading text-xl font-bold text-primary">
            {me.full_name.slice(0, 1)}
          </span>
          <p className="mt-3 font-heading text-lg font-semibold text-foreground">{me.full_name}</p>
          <p className="font-mono text-xs text-primary">{me.student_id}</p>
          <dl className="mt-4 space-y-1.5 text-xs text-muted-foreground">
            <div className="flex justify-between gap-2"><dt>Department</dt><dd className="text-right text-foreground/80">{me.department}</dd></div>
            <div className="flex justify-between gap-2"><dt>Year</dt><dd className="text-foreground/80">{me.year_of_study}</dd></div>
            <div className="flex justify-between gap-2"><dt>Email</dt><dd className="truncate text-foreground/80">{me.email}</dd></div>
            <div className="flex justify-between gap-2"><dt>Member since</dt><dd className="font-mono text-foreground/80">{format(parseISO(me.created_at), "MMM yyyy")}</dd></div>
          </dl>
        </div>
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-2xl border border-border bg-card p-5" data-testid={tile.testid}>
            <p className="font-mono text-3xl font-semibold text-primary">{tile.value}</p>
            <p className="mt-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">{tile.label}</p>
          </div>
        ))}
      </div>

      <ReadingStreak />
      <DepartmentLeaderboard />

      <Tabs defaultValue="active" className="mt-8">
        <TabsList className="bg-card" data-testid="dashboard-tabs">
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
                <TableRow className="border-border">
                  <TableHead>Book</TableHead>
                  <TableHead>Borrowed</TableHead>
                  <TableHead>Due date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Renewal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {active.map((t) => {
                  const status = dueStatus(t.due_date);
                  const overdue = new Date(t.due_date) < new Date();
                  return (
                    <TableRow key={t.id} data-testid={`dashboard-loan-row-${t.id}`} className="border-border">
                      <TableCell>
                        <div className="flex min-w-[220px] items-center gap-3">
                          <DashboardBookCover book={booksById.get(t.book_id)} title={t.book_title} bookCode={t.book_code} />
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground">{t.book_title}</p>
                            <p className="font-mono text-xs text-muted-foreground">{t.book_code}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{format(parseISO(t.borrow_date), "dd MMM yyyy")}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{format(parseISO(t.due_date), "dd MMM yyyy")}</TableCell>
                      <TableCell><span className={`inline-block rounded-full border px-2.5 py-1 text-[11px] font-semibold ${status.tone}`}>{status.label}</span></TableCell>
                      <TableCell data-testid={`dashboard-renewal-cell-${t.id}`}>
                        {t.renewal_status === "pending" ? (
                          <span className="text-xs font-semibold text-primary">Awaiting librarian</span>
                        ) : t.renewal_status === "approved" ? (
                          <span className="text-xs font-semibold text-emerald-700">Renewed +14 days</span>
                        ) : t.renewal_status === "rejected" ? (
                          <span className="text-xs text-red-700" title={t.renewal_reason ?? ""}>Declined</span>
                        ) : overdue ? (
                          <span className="text-xs text-muted-foreground">Return to desk</span>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => renew.mutate(t.id)}
                            disabled={renew.isPending}
                            data-testid={`dashboard-renew-button-${t.id}`}
                          >
                            <RefreshCw className="mr-1 h-3.5 w-3.5" aria-hidden /> Renew
                          </Button>
                        )}
                      </TableCell>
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
                <li key={r.id} data-testid={`dashboard-request-row-${r.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <DashboardBookCover book={booksById.get(r.book_id)} title={r.book_title} bookCode={r.book_code} />
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{r.book_title}</p>
                      <p className="text-xs text-muted-foreground">Requested on {format(parseISO(r.created_at), "dd MMM yyyy")}</p>
                      {r.rejection_reason && <p className="mt-1 text-xs text-red-700">Reason: {r.rejection_reason}</p>}
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      r.status === "pending" && "border-primary/30 bg-primary/10 text-primary",
                      r.status === "approved" && "border-emerald-600/30 bg-emerald-600/10 text-emerald-700",
                      r.status === "rejected" && "border-red-600/30 bg-red-600/10 text-red-700",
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
                <TableRow className="border-border">
                  <TableHead>Book</TableHead>
                  <TableHead>Borrowed</TableHead>
                  <TableHead>Returned</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {returned.map((t) => (
                  <TableRow key={t.id} data-testid={`dashboard-history-row-${t.id}`} className="border-border">
                    <TableCell>
                      <div className="flex min-w-[220px] items-center gap-3">
                        <DashboardBookCover book={booksById.get(t.book_id)} title={t.book_title} bookCode={t.book_code} />
                        <span className="font-semibold text-foreground">{t.book_title}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{format(parseISO(t.borrow_date), "dd MMM yyyy")}</TableCell>
                    <TableCell className="text-sm text-emerald-700">{t.return_date ? format(parseISO(t.return_date), "dd MMM yyyy") : "—"}</TableCell>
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
                    n.is_read ? "border-border bg-card" : "border-primary/25 bg-primary/[0.06]",
                  )}
                >
                  {n.kind === "warning" ? (
                    <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-primary" aria-hidden />
                  ) : n.kind === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" aria-hidden />
                  ) : (
                    <Info className="mt-0.5 h-4.5 w-4.5 shrink-0 text-sky-600" aria-hidden />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-foreground">{n.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{n.body}</p>
                    <p className="mt-1 font-mono text-[10px] text-foreground0">{format(parseISO(n.created_at), "dd MMM, HH:mm")}</p>
                  </div>
                  {!n.is_read && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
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
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-14 text-center" data-testid={testid}>
      <BellOff className="h-7 w-7 text-muted-foreground" aria-hidden />
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

function DashboardBookCover({
  book,
  title,
  bookCode,
}: {
  book?: Book;
  title: string;
  bookCode: string;
}) {
  return (
    <div className="h-16 w-11 shrink-0 overflow-hidden rounded-sm border border-border bg-[#FBF5EC]">
      {book ? (
        <BookCoverImage book={book} className="h-full w-full rounded-none shadow-none" />
      ) : (
        <TypographicCover
          book={{ title, author: "RCE Digital Library", category: "general", category_name: "RCE Library", book_code: bookCode }}
          className="h-full w-full rounded-none p-1 shadow-none"
        />
      )}
    </div>
  );
}