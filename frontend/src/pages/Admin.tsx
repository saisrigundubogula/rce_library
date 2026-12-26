import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Check,
  ClipboardList,
  GraduationCap,
  Library,
  LogOut,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { apiDelete, apiErrorMessage, apiGet, apiPost, apiPut } from "@/lib/api";
import type {
  AdminStats,
  Book,
  BorrowRequest,
  BorrowTransaction,
  CategoryInfo,
  FeedbackList,
  RecentActivity,
  StudentHistory,
  StudentRow,
} from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { StarRating } from "@/components/common/StarRating";
import { RemindersPanel } from "@/components/admin/RemindersPanel";
import { PageLoader } from "@/components/common/PageLoader";
import { BookCoverImage } from "@/components/books/TypographicCover";
import { endSession } from "@/lib/session";

const AXIS = { stroke: "#7A6F63", fontSize: 11, fontFamily: "monospace" } as const;
const SIDEBAR_SECTIONS = [
  { id: "dashboard", label: "Dashboard", icon: BarChart3 },
  { id: "manage-books", label: "Manage Books", icon: BookOpen, tab: "inventory" },
  { id: "add-book", label: "Add New Book", icon: Plus, action: "add-book" },
  { id: "inventory", label: "Book Inventory", icon: Library, tab: "inventory" },
  { id: "issue", label: "Issue Books", icon: ClipboardList, tab: "issue" },
  { id: "returns", label: "Return Books", icon: PackageCheck, tab: "returns" },
  { id: "students", label: "Student Records", icon: Users, tab: "students" },
  { id: "requests", label: "Book Requests", icon: ClipboardList, tab: "requests" },
  { id: "overdue", label: "Overdue Books", icon: AlertTriangle, tab: "overdue" },
  { id: "reports", label: "Reports & Analytics", icon: Activity, tab: "reports" },
  { id: "reminders", label: "Due-date Reminders", icon: Activity, tab: "reminders" },
  { id: "settings", label: "Settings", icon: Settings2, tab: "settings" },
];

export default function Admin() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [rejectTarget, setRejectTarget] = useState<BorrowRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [formBook, setFormBook] = useState<Book | "new" | null>(null);
  const [studentSearch, setStudentSearch] = useState("");
  const [inventorySearch, setInventorySearch] = useState("");
  const [inventoryCategory, setInventoryCategory] = useState("all");
  const [inventoryAvailability, setInventoryAvailability] = useState("all");
  const [loanSearch, setLoanSearch] = useState("");
  const [historyStudent, setHistoryStudent] = useState<StudentRow | null>(null);
  const [issueDialogOpen, setIssueDialogOpen] = useState(false);

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => apiGet<AdminStats>("/admin/stats"),
    retry: false,
  });
  const { data: requests } = useQuery({
    queryKey: ["admin-requests", "pending"],
    queryFn: () => apiGet<BorrowRequest[]>("/borrow-requests?status=pending"),
  });
  const { data: requestHistory, isLoading: requestHistoryLoading } = useQuery({
    queryKey: ["admin-requests", "all"],
    queryFn: () => apiGet<BorrowRequest[]>("/borrow-requests?status=all"),
  });
  const { data: renewals } = useQuery({
    queryKey: ["admin-renewals"],
    queryFn: () => apiGet<BorrowTransaction[]>("/renewals"),
  });
  const { data: activeLoans } = useQuery({
    queryKey: ["admin-transactions", "active"],
    queryFn: () => apiGet<BorrowTransaction[]>("/transactions?status=active&limit=300"),
  });
  const { data: recentBooks } = useQuery({
    queryKey: ["admin-recent-books"],
    queryFn: () => apiGet<Book[]>("/books/recent?limit=6"),
  });
  const { data: recentTransactions } = useQuery({
    queryKey: ["admin-recent-transactions"],
    queryFn: () => apiGet<BorrowTransaction[]>("/transactions?limit=8"),
  });
  const { data: students, isLoading: studentsLoading } = useQuery({
    queryKey: ["admin-students", studentSearch],
    queryFn: () => apiGet<StudentRow[]>(`/students?q=${encodeURIComponent(studentSearch)}`),
  });
  const { data: feedback } = useQuery({
    queryKey: ["admin-feedback"],
    queryFn: () => apiGet<FeedbackList>("/feedback?limit=50"),
  });
  const { data: books, isLoading: booksLoading } = useQuery({
    queryKey: ["admin-books", inventorySearch, inventoryCategory, inventoryAvailability],
    queryFn: () =>
      apiGet<{ items: Book[] }>(
        `/books?limit=48&sort=title&q=${encodeURIComponent(inventorySearch)}&category=${encodeURIComponent(inventoryCategory)}&availability=${inventoryAvailability}`,
      ),
  });
  const { data: inventoryCategories } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiGet<CategoryInfo[]>("/categories"),
  });
  const { data: activities, isLoading: activitiesLoading } = useQuery({
    queryKey: ["admin-activities"],
    queryFn: () => apiGet<RecentActivity[]>("/admin/activities"),
  });
  const { data: configuration, isLoading: configurationLoading } = useQuery({
    queryKey: ["admin-configuration"],
    queryFn: () =>
      apiGet<{
        database: string;
        assistant_configured: boolean;
        email_configured: boolean;
        storage_mode: string;
        timezone: string;
        reminders_configured: boolean;
      }>("/admin/configuration"),
  });

  const invalidate = () => void queryClient.invalidateQueries();

  const approve = useMutation({
    mutationFn: (id: string) => apiPost(`/borrow-requests/${id}/approve`),
    onSuccess: () => {
      toast.success("Request approved — inventory updated, student notified");
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });
  const reject = useMutation({
    mutationFn: (input: { id: string; reason: string }) => apiPost(`/borrow-requests/${input.id}/reject`, { reason: input.reason }),
    onSuccess: () => {
      toast.success("Request declined — the student has been notified");
      setRejectTarget(null);
      setRejectReason("");
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });
  const decideRenewal = useMutation({
    mutationFn: (input: { id: string; approve: boolean }) =>
      apiPost<BorrowTransaction>(`/transactions/${input.id}/renewal/${input.approve ? "approve" : "reject"}`, input.approve ? undefined : { reason: "" }),
    onSuccess: (t, input) => {
      toast.success(input.approve ? `Renewed — new due date ${format(parseISO(t.due_date), "dd MMM yyyy")}` : "Renewal declined — the student has been notified");
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });
  const recordReturn = useMutation({
    mutationFn: (id: string) => apiPost(`/transactions/${id}/return`),
    onSuccess: () => {
      toast.success("Return recorded — the copy is back on the shelf");
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });
  const deleteBook = useMutation({
    mutationFn: (id: string) => apiDelete(`/books/${id}`),
    onSuccess: () => {
      toast.success("Book removed from the catalogue");
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  if (statsLoading) return <PageLoader label="Loading librarian console…" />;
  if (!stats) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-heading text-2xl font-semibold">Librarian dashboard unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">The dashboard could not load library statistics. Please retry.</p>
        <Button className="mt-5" onClick={() => void queryClient.invalidateQueries({ queryKey: ["admin-stats"] })}>Retry</Button>
      </div>
    );
  }

  const kpis = [
    { label: "Total Books", value: stats.total_titles, testid: "admin-kpi-titles" },
    { label: "Total Copies", value: stats.total_copies, testid: "admin-kpi-copies" },
    { label: "Available Copies", value: stats.available_copies, testid: "admin-kpi-available" },
    { label: "Available Titles", value: stats.available_titles, testid: "admin-kpi-available-titles" },
    { label: "Issued Books", value: stats.active_loans, testid: "admin-kpi-circulating" },
    { label: "Registered Students", value: stats.registered_students, testid: "admin-kpi-students" },
    { label: "Overdue Books", value: stats.overdue_count, testid: "admin-kpi-overdue" },
    { label: "Pending Requests", value: stats.pending_requests, testid: "admin-kpi-pending" },
  ];
  const visibleLoans = (activeLoans ?? []).filter((loan) => {
    const query = loanSearch.trim().toLowerCase();
    return !query || `${loan.book_title} ${loan.student_name} ${loan.student_ref}`.toLowerCase().includes(query);
  });
  const overdueLoans = visibleLoans.filter((loan) => new Date(loan.due_date) < new Date());

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Librarian console</p>
          <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Library Command Center
          </h1>
        </div>
        <p className="font-mono text-xs text-muted-foreground">
          Avg. reader rating {stats.average_rating || "—"} / 5 · {stats.registered_students} students registered
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        orientation="vertical"
        className="mt-8 flex-col items-stretch gap-5 lg:flex-row"
      >
        <TabsList className="h-fit w-full flex-col items-stretch justify-start gap-1 rounded-2xl border border-border bg-card p-2 lg:sticky lg:top-24 lg:w-56" data-testid="admin-tabs">
          {SIDEBAR_SECTIONS.map(({ id, label, icon: Icon, tab, action }) =>
            action === "add-book" ? (
              <Button
                key={id}
                type="button"
                variant="ghost"
                className="w-full justify-start gap-2 px-3 text-sm font-medium text-foreground/70 hover:text-foreground"
                onClick={() => {
                  setActiveTab("inventory");
                  setFormBook("new");
                }}
                data-testid="admin-nav-add-book"
              >
                <Icon className="size-4" aria-hidden />{label}
              </Button>
            ) : (
              <TabsTrigger
                key={id}
                value={tab ?? "dashboard"}
                onClick={() => {
                  if (id === "dashboard") {
                    document.getElementById("admin-dashboard")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }
                }}
                className="h-10 w-full justify-start gap-2 px-3 text-left text-sm"
                data-testid={`admin-nav-${id}`}
              >
                <Icon className="size-4" aria-hidden />{label}
              </TabsTrigger>
            ),
          )}
          <Button
            type="button"
            variant="ghost"
            className="mt-2 w-full justify-start gap-2 border-t border-border px-3 pt-3 text-sm font-medium text-muted-foreground hover:text-red-700"
            onClick={() => void endSession("/login?as=librarian")}
            data-testid="admin-nav-logout"
          >
            <LogOut className="size-4" aria-hidden />Logout
          </Button>
        </TabsList>

        <div className="min-w-0 flex-1">
          <TabsContent value="dashboard" className="mt-0" id="admin-dashboard">
      {/* KPI cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-border bg-card p-5" data-testid={kpi.testid}>
            <p className="font-mono text-3xl font-semibold text-primary">{kpi.value.toLocaleString("en-IN")}</p>
            <p className="mt-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">{kpi.label}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5" data-testid="admin-chart-trend">
          <h2 className="font-heading text-lg font-semibold text-foreground">Circulation trend</h2>
          <p className="text-xs text-muted-foreground">Books borrowed vs returned, last 6 months</p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats.trend} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE4D4" />
                <XAxis dataKey="month" tick={AXIS} axisLine={{ stroke: "#EADCC8" }} tickLine={false} />
                <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#FFFFFF", border: "1px solid #EADCC8", borderRadius: 8, color: "#2B2B2B", fontSize: 12 }}
                  formatter={(value: number, name: string) => [value, name === "borrowed" ? "Borrowed" : "Returned"]}
                  labelFormatter={(label: string) => String(label)}
                />
                <Line type="monotone" dataKey="borrowed" stroke="#D47F1E" strokeWidth={2.5} dot={{ r: 3, fill: "#D47F1E" }} />
                <Line type="monotone" dataKey="returned" stroke="#1B8BC7" strokeWidth={2} dot={{ r: 3, fill: "#1B8BC7" }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5" data-testid="admin-chart-categories">
          <h2 className="font-heading text-lg font-semibold text-foreground">Inventory by department</h2>
          <p className="text-xs text-muted-foreground">Titles in each collection</p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.category_distribution} margin={{ top: 4, right: 8, bottom: 8, left: 6 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE4D4" />
                <XAxis dataKey="name" tick={{ ...AXIS, fontSize: 10 }} axisLine={{ stroke: "#EADCC8" }} tickLine={false} interval={0} height={62} angle={-20} textAnchor="end" />
                <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#FFFFFF", border: "1px solid #EADCC8", borderRadius: 8, color: "#2B2B2B", fontSize: 12 }}
                  formatter={(value: number, name: string) => [value, name === "titles" ? "Titles" : "Copies"]}
                  labelFormatter={(label: string) => String(label)}
                />
                <Bar dataKey="titles" fill="#D47F1E" radius={[6, 6, 0, 0]} />
                <Bar dataKey="copies" fill="#3A3A3A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-border bg-card p-5" data-testid="admin-recent-activities">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-heading text-lg font-semibold">Recent library activity</h2>
            <p className="text-xs text-muted-foreground">Requests, issues and returns from the database</p>
          </div>
          <Activity className="size-5 text-primary" aria-hidden />
        </div>
        {activitiesLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading recent activity…</p>
        ) : (activities ?? []).length === 0 ? (
          <Blank text="Library activity will appear here as students borrow and request books." testid="admin-empty-activities" />
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {(activities ?? []).slice(0, 6).map((activity) => (
              <li key={activity.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{activity.title}</p>
                  <p className="text-xs text-muted-foreground">{activity.detail}</p>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <Badge variant="outline">{activity.event} · {activity.status}</Badge>
                  <time dateTime={activity.created_at}>{format(parseISO(activity.created_at), "dd MMM, HH:mm")}</time>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-border bg-card p-5" data-testid="admin-recent-books">
          <h2 className="font-heading text-lg font-semibold">Recently added books</h2>
          <ul className="mt-4 divide-y divide-border">
            {(recentBooks ?? []).slice(0, 5).map((book) => (
              <li key={book.id} className="flex items-center gap-3 py-3">
                <div className="w-10 shrink-0 overflow-hidden rounded-sm border border-border">
                  <BookCoverImage book={book} className="w-full shadow-none" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{book.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{book.author}</p>
                </div>
                <Badge variant="outline">{book.available_copies}/{book.total_copies}</Badge>
              </li>
            ))}
            {(recentBooks ?? []).length === 0 && <li className="py-6 text-sm text-muted-foreground">No catalogue books yet.</li>}
          </ul>
        </section>
        <section className="rounded-2xl border border-border bg-card p-5" data-testid="admin-recent-transactions">
          <h2 className="font-heading text-lg font-semibold">Recent borrowing transactions</h2>
          <ul className="mt-4 divide-y divide-border">
            {(recentTransactions ?? []).slice(0, 6).map((transaction) => (
              <li key={transaction.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{transaction.book_title}</p>
                  <p className="text-xs text-muted-foreground">{transaction.student_name} · {transaction.student_ref}</p>
                </div>
                <div className="text-right">
                  <Badge variant="outline">{transaction.status}</Badge>
                  <p className="mt-1 text-[11px] text-muted-foreground">{format(parseISO(transaction.borrow_date), "dd MMM yyyy")}</p>
                </div>
              </li>
            ))}
            {(recentTransactions ?? []).length === 0 && <li className="py-6 text-sm text-muted-foreground">No borrowing transactions recorded.</li>}
          </ul>
        </section>
      </div>
      <section className="mt-6 rounded-2xl border border-red-200 bg-red-50/50 p-5" data-testid="admin-overdue-notifications">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-semibold">Overdue book notifications</h2>
            <p className="text-xs text-muted-foreground">Active loans whose due date has passed</p>
          </div>
          <Badge variant="outline">{overdueLoans.length} overdue</Badge>
        </div>
        {overdueLoans.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">There are no overdue loans at this time.</p>
        ) : (
          <ul className="mt-3 divide-y divide-red-200">
            {overdueLoans.slice(0, 5).map((loan) => (
              <li key={loan.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">{loan.book_title} · {loan.student_name}</p>
                  <p className="text-xs text-muted-foreground">{loan.student_ref} · due {format(parseISO(loan.due_date), "dd MMM yyyy")}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => recordReturn.mutate(loan.id)} disabled={recordReturn.isPending}>
                  Record return
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
          </TabsContent>

        <TabsContent value="reminders" className="mt-4">
          <RemindersPanel />
        </TabsContent>

        {/* Requests */}
        <TabsContent value="requests" className="mt-4" data-testid="admin-requests-list">
          {(renewals ?? []).length > 0 && (
            <div className="mb-6" data-testid="admin-renewals-list">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Renewal requests</p>
              <ul className="space-y-3">
                {(renewals ?? []).map((t) => (
                  <li key={t.id} data-testid={`admin-renewal-row-${t.id}`} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1B8BC7]/30 bg-[#1B8BC7]/[0.05] p-4">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{t.book_title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {t.student_name} · <span className="font-mono">{t.student_ref}</span> · due {format(parseISO(t.due_date), "dd MMM")} → would become{" "}
                        <span className="font-semibold text-foreground">{format(new Date(parseISO(t.due_date).getTime() + 14 * 86400000), "dd MMM yyyy")}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" className="font-semibold" onClick={() => decideRenewal.mutate({ id: t.id, approve: true })} disabled={decideRenewal.isPending} data-testid={`admin-renewal-approve-${t.id}`}>
                        <Check className="mr-1 h-4 w-4" aria-hidden /> Renew
                      </Button>
                      <Button size="sm" variant="outline" className="border-red-600/30 text-red-700 hover:border-red-600/60" onClick={() => decideRenewal.mutate({ id: t.id, approve: false })} disabled={decideRenewal.isPending} data-testid={`admin-renewal-reject-${t.id}`}>
                        <X className="mr-1 h-4 w-4" aria-hidden /> Decline
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mb-3 mt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Borrowing requests</p>
            </div>
          )}
          {(requests ?? []).length === 0 ? (
            <Blank text="The approval queue is empty — every request has been decided." testid="admin-empty-requests" />
          ) : (
            <ul className="space-y-3">
              {(requests ?? []).map((r) => (
                <li key={r.id} data-testid={`admin-request-row-${r.id}`} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{r.book_title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {r.student_name} · <span className="font-mono">{r.student_ref}</span> · requested{" "}
                      {format(parseISO(r.created_at), "dd MMM yyyy")}
                    </p>
                    {r.note && <p className="mt-1 text-sm italic text-muted-foreground">“{r.note}”</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" className="font-semibold" onClick={() => approve.mutate(r.id)} disabled={approve.isPending} data-testid={`admin-approve-button-${r.id}`}>
                      <Check className="mr-1 h-4 w-4" aria-hidden /> Approve
                    </Button>
                    <Button size="sm" variant="outline" className="border-red-600/30 text-red-700 hover:border-red-600/60 hover:text-red-800" onClick={() => { setRejectTarget(r); setRejectReason(""); }} data-testid={`admin-reject-button-${r.id}`}>
                      <X className="mr-1 h-4 w-4" aria-hidden /> Reject
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <section className="mt-8 border-t border-border pt-6" data-testid="admin-request-history">
            <h2 className="font-heading text-lg font-semibold">Request history</h2>
            <p className="mb-3 text-xs text-muted-foreground">Previously approved and rejected student requests</p>
            {requestHistoryLoading ? (
              <p className="py-5 text-center text-sm text-muted-foreground">Loading request history…</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Book</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Requested</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(requestHistory ?? []).filter((r) => r.status !== "pending").slice(0, 30).map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{r.book_title}</TableCell>
                        <TableCell>{r.student_name} · {r.student_ref}</TableCell>
                        <TableCell>{format(parseISO(r.created_at), "dd MMM yyyy")}</TableCell>
                        <TableCell><Badge variant="outline">{r.status}</Badge></TableCell>
                      </TableRow>
                    ))}
                    {(requestHistory ?? []).filter((r) => r.status !== "pending").length === 0 && (
                      <TableRow><TableCell colSpan={4} className="py-6 text-center text-muted-foreground">No decisions recorded yet.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        </TabsContent>

        {/* Returns */}
        <TabsContent value="returns" className="mt-4" data-testid="admin-returns-list">
          <div className="relative mb-4 max-w-lg">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={loanSearch}
              onChange={(e) => setLoanSearch(e.target.value)}
              placeholder="Search issued book, student name or ID"
              aria-label="Search active loans"
              className="border-border bg-background pl-9"
              data-testid="admin-loan-search"
            />
          </div>
          {visibleLoans.length === 0 ? (
            <Blank text="No books are on loan right now." testid="admin-empty-returns" />
          ) : (
            <Table data-testid="admin-returns-table">
              <TableHeader>
                <TableRow className="border-border">
                  <TableHead>Book</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleLoans.map((t) => {
                  const overdue = new Date(t.due_date) < new Date();
                  return (
                    <TableRow key={t.id} data-testid={`admin-return-row-${t.id}`} className="border-border">
                      <TableCell>
                        <p className="font-semibold text-foreground">{t.book_title}</p>
                        <p className="font-mono text-xs text-muted-foreground">{t.book_code}</p>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm text-foreground">{t.student_name}</p>
                        <p className="font-mono text-xs text-muted-foreground">{t.student_ref}</p>
                      </TableCell>
                      <TableCell>
                        <span className={`text-sm ${overdue ? "text-red-700" : "text-muted-foreground"}`}>
                          {format(parseISO(t.due_date), "dd MMM yyyy")}
                          {overdue ? " · overdue" : ""}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Button size="sm" variant="outline" onClick={() => recordReturn.mutate(t.id)} disabled={recordReturn.isPending} data-testid={`admin-return-button-${t.id}`}>
                          Record return
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </TabsContent>

        {/* Inventory */}
        <TabsContent value="inventory" className="mt-4" data-testid="admin-inventory-list">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-64 flex-1 flex-wrap gap-2">
              <div className="relative min-w-52 flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  value={inventorySearch}
                  onChange={(e) => setInventorySearch(e.target.value)}
                  placeholder="Search title, author or ISBN"
                  aria-label="Search book inventory"
                  className="border-border bg-background pl-9"
                  data-testid="admin-inventory-search"
                />
              </div>
              <Select value={inventoryCategory} onValueChange={setInventoryCategory}>
                <SelectTrigger className="w-48 border-border bg-background" aria-label="Filter inventory by category">
                  <SelectValue>{inventoryCategory === "all" ? "All categories" : inventoryCategories?.find((c) => c.slug === inventoryCategory)?.name ?? inventoryCategory}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {(inventoryCategories ?? []).map((category) => <SelectItem key={category.slug} value={category.slug}>{category.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={inventoryAvailability} onValueChange={setInventoryAvailability}>
                <SelectTrigger className="w-44 border-border bg-background" aria-label="Filter inventory by availability">
                  <SelectValue>{inventoryAvailability === "all" ? "All availability" : inventoryAvailability === "available" ? "Available" : "Unavailable"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All availability</SelectItem>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="borrowed">Unavailable</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button className="font-semibold" onClick={() => setFormBook("new")} data-testid="admin-add-book-button">
              <Plus className="mr-1.5 h-4 w-4" aria-hidden /> Add Book
            </Button>
          </div>
          <Table data-testid="admin-inventory-table">
            <TableHeader>
              <TableRow className="border-border">
                <TableHead>Book</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Copies</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {booksLoading && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">Loading inventory…</TableCell></TableRow>}
              {!booksLoading && (books?.items ?? []).length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No books match these filters.</TableCell></TableRow>}
              {(books?.items ?? []).map((b) => (
                <TableRow key={b.id} data-testid={`admin-book-row-${b.id}`} className="border-border">
                  <TableCell>
                    <div className="flex min-w-56 items-center gap-3">
                      <div className="w-10 shrink-0 overflow-hidden rounded-sm border border-border">
                        <BookCoverImage book={b} className="w-full shadow-none" />
                      </div>
                      <div className="min-w-0">
                        <p className="max-w-64 truncate font-semibold text-foreground">{b.title}</p>
                        <p className="truncate text-xs text-muted-foreground">{b.author}</p>
                        <p className="font-mono text-[10px] text-muted-foreground">{b.isbn || "No ISBN"}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{b.category_name}</TableCell>
                  <TableCell>
                    <span className={`font-mono text-sm ${b.available_copies === 0 ? "text-red-700" : "text-emerald-700"}`}>
                      {b.available_copies}/{b.total_copies}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {b.floor} · {b.rack_number} · {b.shelf_number}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="icon-xs" variant="ghost" onClick={() => setFormBook(b)} data-testid={`admin-edit-button-${b.id}`} aria-label={`Edit ${b.title}`}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      className="text-red-700 hover:text-red-800"
                      onClick={() => {
                        if (window.confirm(`Remove "${b.title}" from the catalogue? This cannot be undone.`)) {
                          deleteBook.mutate(b.id);
                        }
                      }}
                      data-testid={`admin-delete-button-${b.id}`}
                      aria-label={`Delete ${b.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TabsContent>

        {/* Students */}
        <TabsContent value="students" className="mt-4" data-testid="admin-students-list">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-56 flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search name, student ID or email"
                aria-label="Search registered students"
                className="border-border bg-background pl-9"
                data-testid="admin-student-search"
              />
            </div>
            <Button onClick={() => setIssueDialogOpen(true)} className="font-semibold" data-testid="admin-student-issue-book">
              <Plus className="mr-1.5 size-4" aria-hidden /> Issue a book
            </Button>
          </div>
          <Table data-testid="admin-students-table">
            <TableHeader>
              <TableRow className="border-border">
                <TableHead>Student</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Year</TableHead>
                <TableHead>Books out</TableHead>
                <TableHead>Records</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {studentsLoading && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">Loading student records…</TableCell></TableRow>}
              {!studentsLoading && (students ?? []).length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No registered students match this search.</TableCell></TableRow>}
              {(students ?? []).map((s) => (
                <TableRow key={s.id} data-testid={`admin-student-row-${s.id}`} className="border-border">
                  <TableCell>
                    <p className="font-semibold text-foreground">{s.full_name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{s.student_id} · {s.email}</p>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{s.department}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{s.year_of_study}</TableCell>
                  <TableCell><span className="font-mono text-sm text-primary">{s.active_borrows}/3</span></TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => setHistoryStudent(s)} data-testid={`admin-student-history-${s.id}`}>
                      View history
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TabsContent>

        {/* Feedback */}
        <TabsContent value="feedback" className="mt-4" data-testid="admin-feedback-list">
          {(feedback?.items ?? []).length === 0 ? (
            <Blank text="No feedback yet — share the feedback page with your students." testid="admin-empty-feedback" />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {(feedback?.items ?? []).map((f) => (
                <li key={f.id} data-testid={`admin-feedback-item-${f.id}`} className="rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <StarRating value={f.rating} />
                    <Badge variant="outline" className="border-border text-muted-foreground">{f.category}</Badge>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-foreground/80">“{f.message}”</p>
                  {f.book_suggestion && <p className="mt-2 text-xs text-primary">Book suggestion: {f.book_suggestion}</p>}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {f.name || "Anonymous"}{f.student_ref ? ` · ${f.student_ref}` : ""} · {format(parseISO(f.created_at), "dd MMM yyyy")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
        <TabsContent value="issue" className="mt-4" data-testid="admin-issue-books">
          <section className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-start gap-4">
              <div className="rounded-xl bg-primary/10 p-3 text-primary"><ClipboardList className="size-5" aria-hidden /></div>
              <div>
                <h2 className="font-heading text-xl font-semibold">Issue a book to a student</h2>
                <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                  Search using a registered student ID or email, then select an available book. The backend checks availability and enforces borrowing limits before recording the transaction.
                </p>
                <Button className="mt-5" onClick={() => setIssueDialogOpen(true)} data-testid="admin-open-issue-dialog">
                  <Plus className="mr-2 size-4" aria-hidden /> Start issue
                </Button>
              </div>
            </div>
          </section>
          <section className="mt-5 rounded-2xl border border-border bg-card p-5">
            <h2 className="font-heading text-lg font-semibold">Current loans</h2>
            <p className="mt-1 text-sm text-muted-foreground">{stats.active_loans} active loans. Use the return desk to record completed returns.</p>
            <Button className="mt-4" variant="outline" onClick={() => setActiveTab("returns")}>Open return desk</Button>
          </section>
        </TabsContent>

        <TabsContent value="overdue" className="mt-4" data-testid="admin-overdue-books">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-heading text-xl font-semibold">Overdue loans</h2>
              <p className="text-sm text-muted-foreground">Active loans past their due date. Reminder delivery can be managed separately.</p>
            </div>
            <Badge variant="outline">{overdueLoans.length} overdue</Badge>
          </div>
          {overdueLoans.length === 0 ? (
            <Blank text="No overdue books. All active loans are within their due dates." testid="admin-empty-overdue" />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <Table>
                <TableHeader><TableRow><TableHead>Book</TableHead><TableHead>Student</TableHead><TableHead>Due date</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
                <TableBody>
                  {overdueLoans.map((loan) => (
                    <TableRow key={loan.id}>
                      <TableCell><p className="font-medium">{loan.book_title}</p><p className="font-mono text-xs text-muted-foreground">{loan.book_code}</p></TableCell>
                      <TableCell>{loan.student_name}<p className="font-mono text-xs text-muted-foreground">{loan.student_ref}</p></TableCell>
                      <TableCell className="font-medium text-red-700">{format(parseISO(loan.due_date), "dd MMM yyyy")}</TableCell>
                      <TableCell><Button size="sm" variant="outline" onClick={() => recordReturn.mutate(loan.id)} disabled={recordReturn.isPending}>Record return</Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="reports" className="mt-4" data-testid="admin-reports">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Available titles</p>
              <p className="mt-2 font-mono text-3xl font-semibold text-emerald-700">{stats.available_titles}</p>
              <p className="mt-1 text-sm text-muted-foreground">{stats.available_copies} available copies</p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Unavailable titles</p>
              <p className="mt-2 font-mono text-3xl font-semibold text-red-700">{stats.unavailable_titles}</p>
              <p className="mt-1 text-sm text-muted-foreground">{stats.borrowed_copies} copies currently issued</p>
            </div>
          </div>
          <section className="mt-5 rounded-2xl border border-border bg-card p-5">
            <h2 className="font-heading text-lg font-semibold">Most borrowed books</h2>
            <p className="text-xs text-muted-foreground">Ranked by actual borrowing transaction totals</p>
            {(stats.most_borrowed_books ?? []).length === 0 ? (
              <Blank text="Borrowing statistics will appear after books are issued." testid="admin-empty-popular-books" />
            ) : (
              <ol className="mt-4 divide-y divide-border">
                {stats.most_borrowed_books.map((book, index) => (
                  <li key={book.id} className="flex items-center gap-4 py-3">
                    <span className="w-7 font-mono text-sm text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{book.title}</p>
                      <p className="truncate text-xs text-muted-foreground">{book.author}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm font-semibold text-primary">{book.times_borrowed} loans</p>
                      <p className="text-[11px] text-muted-foreground">{book.available_copies}/{book.total_copies} copies available</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section className="mt-5 rounded-2xl border border-border bg-card p-5">
            <h2 className="font-heading text-lg font-semibold">Monthly library usage</h2>
            <p className="text-xs text-muted-foreground">Borrowed and returned copies over the last six months</p>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFE4D4" />
                  <XAxis dataKey="month" tick={AXIS} />
                  <YAxis tick={AXIS} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="borrowed" name="Borrowed" fill="#D47F1E" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="returned" name="Returned" fill="#1B8BC7" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="settings" className="mt-4" data-testid="admin-settings">
          <section className="rounded-2xl border border-border bg-card p-5">
            <h2 className="font-heading text-xl font-semibold">Application settings</h2>
            <p className="mt-1 text-sm text-muted-foreground">Status only; service credentials are never returned to the browser.</p>
            {configurationLoading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Checking service configuration…</p>
            ) : !configuration ? (
              <p className="py-8 text-center text-sm text-red-700">Configuration status could not be loaded.</p>
            ) : (
              <dl className="mt-5 divide-y divide-border">
                {[
                  ["MongoDB", configuration.database === "connected" ? "Connected" : "Unavailable", configuration.database === "connected"],
                  ["AI assistant", configuration.assistant_configured ? "Configured" : "API key required", configuration.assistant_configured],
                  ["Email delivery", configuration.email_configured ? "Configured" : "Provider key required", configuration.email_configured],
                  ["Cover storage", configuration.storage_mode, true],
                  ["Due-date reminders", configuration.reminders_configured ? "Configured" : "Cron and email credentials required", configuration.reminders_configured],
                  ["Application timezone", configuration.timezone, true],
                ].map(([label, value, ready]) => (
                  <div key={String(label)} className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-sm font-medium">{label}</dt>
                    <dd className={`text-sm ${ready ? "text-emerald-700" : "text-amber-700"}`}>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="mt-5 rounded-xl bg-muted/60 p-4 text-xs leading-relaxed text-muted-foreground">
              Configure service credentials in the backend environment file and restart the API. No credential is editable or exposed in this browser session.
            </p>
          </section>
        </TabsContent>
        </div>
      </Tabs>

      <IssueBookDialog
        open={issueDialogOpen}
        onClose={() => setIssueDialogOpen(false)}
        onIssued={invalidate}
      />
      <StudentHistoryDialog student={historyStudent} onClose={() => setHistoryStudent(null)} />

      {/* Reject dialog */}
      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent className="border-border bg-card" data-testid="admin-reject-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading">Decline request</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Declining “{rejectTarget?.book_title}” for {rejectTarget?.student_name}. The student will
            see your reason.
          </p>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Reason (e.g. reserved for internals week)…"
            maxLength={300}
            data-testid="admin-reject-reason-input"
            className="border-border bg-background text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRejectTarget(null)} data-testid="admin-reject-cancel">Cancel</Button>
            <Button
              variant="destructive"
              disabled={reject.isPending}
              onClick={() => rejectTarget && reject.mutate({ id: rejectTarget.id, reason: rejectReason })}
              data-testid="admin-reject-confirm"
            >
              {reject.isPending ? "Declining…" : "Decline request"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add / edit book dialog */}
      <BookFormDialog
        book={formBook === "new" ? null : formBook}
        open={formBook !== null}
        onClose={() => setFormBook(null)}
        onSaved={() => {
          setFormBook(null);
          invalidate();
        }}
      />
    </div>
  );
}

function Blank({ text, testid }: { text: string; testid: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border py-14 text-center text-sm text-muted-foreground" data-testid={testid}>
      {text}
    </div>
  );
}

function IssueBookDialog({
  open,
  onClose,
  onIssued,
}: {
  open: boolean;
  onClose: () => void;
  onIssued: () => void;
}) {
  const [studentQuery, setStudentQuery] = useState("");
  const [bookQuery, setBookQuery] = useState("");
  const [student, setStudent] = useState<StudentRow | null>(null);
  const [bookId, setBookId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const { data: students, isLoading: studentsLoading, isError: studentsError } = useQuery({
    queryKey: ["admin-issue-students", studentQuery],
    queryFn: () => apiGet<StudentRow[]>(`/students?q=${encodeURIComponent(studentQuery)}`),
    enabled: open && studentQuery.trim().length >= 2,
  });
  const { data: bookResults, isLoading: booksLoading, isError: booksError } = useQuery({
    queryKey: ["admin-issue-books", bookQuery],
    queryFn: () => apiGet<{ items: Book[] }>(`/books?limit=48&q=${encodeURIComponent(bookQuery)}`),
    enabled: open && bookQuery.trim().length >= 2,
  });
  const issue = useMutation({
    mutationFn: () => {
      if (!student || !bookId) throw new Error("Choose both a student and an available book.");
      return apiPost<BorrowTransaction>("/transactions/issue", {
        book_id: bookId,
        student_identifier: student.student_id,
      });
    },
    onSuccess: (transaction) => {
      toast.success(`Issued to ${transaction.student_name} · due ${format(parseISO(transaction.due_date), "dd MMM yyyy")}`);
      setStudent(null);
      setBookId("");
      setStudentQuery("");
      setBookQuery("");
      setErrorMessage("");
      onIssued();
      onClose();
    },
    onError: (error) => {
      const message = apiErrorMessage(error);
      setErrorMessage(message);
      toast.error(message);
    },
  });
  const close = () => {
    setStudentQuery("");
    setBookQuery("");
    setStudent(null);
    setBookId("");
    setErrorMessage("");
    onClose();
  };
  const availableBooks = (bookResults?.items ?? []).filter((book) => book.available_copies > 0);

  return (
    <Dialog open={open} onOpenChange={(value) => !value && close()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto border-border bg-card" data-testid="admin-issue-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading">Issue a book</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="issue-student-search">Registered student</Label>
            <Input
              id="issue-student-search"
              value={studentQuery}
              onChange={(event) => {
                setStudentQuery(event.target.value);
                setStudent(null);
              }}
              placeholder="Search by name, student ID or email"
              autoComplete="off"
              data-testid="admin-issue-student-search"
            />
            {student && <p className="text-sm text-emerald-700">Selected: {student.full_name} · {student.student_id}</p>}
            {studentQuery.trim().length >= 2 && !student && (
              <div className="max-h-40 overflow-y-auto rounded-lg border border-border">
                {studentsLoading && <p className="p-3 text-sm text-muted-foreground">Searching students…</p>}
                {studentsError && <p className="p-3 text-sm text-red-700">Could not load students. Try again.</p>}
                {!studentsLoading && !studentsError && (students ?? []).length === 0 && <p className="p-3 text-sm text-muted-foreground">No matching students found.</p>}
                {(students ?? []).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStudent(item)}
                    className="block w-full border-b border-border px-3 py-2 text-left last:border-0 hover:bg-muted"
                  >
                    <span className="block text-sm font-medium">{item.full_name}</span>
                    <span className="text-xs text-muted-foreground">{item.student_id} · {item.email} · {item.active_borrows}/3 active</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="issue-book-search">Available book</Label>
            <Input
              id="issue-book-search"
              value={bookQuery}
              onChange={(event) => {
                setBookQuery(event.target.value);
                setBookId("");
              }}
              placeholder="Search title, author or ISBN"
              autoComplete="off"
              data-testid="admin-issue-book-search"
            />
            {bookQuery.trim().length >= 2 && (
              <div className="max-h-48 overflow-y-auto rounded-lg border border-border">
                {booksLoading && <p className="p-3 text-sm text-muted-foreground">Searching catalogue…</p>}
                {booksError && <p className="p-3 text-sm text-red-700">Could not load books. Try again.</p>}
                {!booksLoading && !booksError && availableBooks.length === 0 && <p className="p-3 text-sm text-muted-foreground">No matching books are currently available.</p>}
                {availableBooks.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={bookId === item.id}
                    onClick={() => setBookId(item.id)}
                    className={`flex w-full items-center gap-3 border-b border-border px-3 py-2 text-left last:border-0 hover:bg-muted ${bookId === item.id ? "bg-primary/10" : ""}`}
                  >
                    <div className="w-8 shrink-0 overflow-hidden rounded-sm border border-border"><BookCoverImage book={item} className="w-full shadow-none" /></div>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{item.author} · {item.available_copies} available</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">The backend records today’s issue date and a 14-day due date. Duplicate active loans, borrowing-limit violations and unavailable copies are rejected.</p>
          {errorMessage && <p role="alert" className="text-sm text-red-700">{errorMessage}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="button" onClick={() => issue.mutate()} disabled={!student || !bookId || issue.isPending} data-testid="admin-issue-submit">
              {issue.isPending ? "Issuing…" : "Issue book"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StudentHistoryDialog({
  student,
  onClose,
}: {
  student: StudentRow | null;
  onClose: () => void;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["admin-student-history", student?.id],
    queryFn: () => apiGet<StudentHistory>(`/students/${student?.id}`),
    enabled: Boolean(student),
  });

  return (
    <Dialog open={Boolean(student)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] max-w-3xl overflow-y-auto border-border bg-card" data-testid="admin-student-history-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading">{student?.full_name} · borrowing history</DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading student borrowing history…</p>
        ) : isError || !data ? (
          <p role="alert" className="py-8 text-center text-sm text-red-700">Borrowing history could not be loaded. Please try again.</p>
        ) : (
          <>
            <div className="grid gap-2 rounded-xl bg-muted/50 p-4 text-sm sm:grid-cols-2">
              <p><span className="text-muted-foreground">Student ID: </span>{data.student.student_id}</p>
              <p><span className="text-muted-foreground">Email: </span>{data.student.email}</p>
              <p><span className="text-muted-foreground">Department: </span>{data.student.department}</p>
              <p><span className="text-muted-foreground">Active loans: </span>{data.student.active_borrows}</p>
            </div>
            {data.transactions.length === 0 ? (
              <Blank text="This student has no borrowing history." testid="admin-empty-student-history" />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader><TableRow><TableHead>Book</TableHead><TableHead>Issued</TableHead><TableHead>Due</TableHead><TableHead>Returned</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {data.transactions.map((transaction) => (
                      <TableRow key={transaction.id}>
                        <TableCell className="font-medium">{transaction.book_title}</TableCell>
                        <TableCell>{format(parseISO(transaction.borrow_date), "dd MMM yyyy")}</TableCell>
                        <TableCell>{format(parseISO(transaction.due_date), "dd MMM yyyy")}</TableCell>
                        <TableCell>{transaction.return_date ? format(parseISO(transaction.return_date), "dd MMM yyyy") : "—"}</TableCell>
                        <TableCell><Badge variant="outline">{transaction.status === "active" && new Date(transaction.due_date) < new Date() ? "overdue" : transaction.status}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}
        <div className="flex justify-end"><Button variant="outline" onClick={onClose}>Close</Button></div>
      </DialogContent>
    </Dialog>
  );
}

const EMPTY_FORM = {
  title: "",
  author: "",
  isbn: "",
  publisher: "",
  edition: "",
  publication_year: "",
  category: "",
  subject: "",
  total_copies: "1",
  shelf_number: "",
  rack_number: "",
  floor: "",
  description: "",
  featured: false,
};

function BookFormDialog({
  book,
  open,
  onClose,
  onSaved,
}: {
  book: Book | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<typeof EMPTY_FORM>(EMPTY_FORM);
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [cover, setCover] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lastKey, setLastKey] = useState<string>("");

  // Re-seed the form each time a different book is opened.
  const key = book ? book.id : open ? "new" : "";
  if (key !== lastKey) {
    setLastKey(key);
    setErrors({});
    setCover(null);
    setForm(
      book
        ? {
            title: book.title,
            author: book.author,
            isbn: book.isbn,
            publisher: book.publisher,
            edition: book.edition,
            publication_year: book.publication_year ? String(book.publication_year) : "",
            category: book.category,
            subject: book.subject ?? "",
            total_copies: String(book.total_copies),
            shelf_number: book.shelf_number,
            rack_number: book.rack_number,
            floor: book.floor,
            description: book.description,
            featured: book.featured,
          }
        : EMPTY_FORM,
    );
  }

  useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const data = await apiGet<CategoryInfo[]>("/categories");
      setCategories(data);
      return data;
    },
    enabled: open,
  });

  const set = (k: keyof typeof EMPTY_FORM, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (form.title.trim().length < 2) next.title = "Enter the book title";
    if (form.author.trim().length < 2) next.author = "Enter the author";
    if (!form.category) next.category = "Choose a category";
    const year = Number(form.publication_year);
    if (form.publication_year && (!Number.isInteger(year) || year < 1500 || year > 2100)) next.publication_year = "Enter a valid year";
    if (Number(form.total_copies) < 1) next.total_copies = "At least one copy";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        author: form.author.trim(),
        isbn: form.isbn.trim(),
        publisher: form.publisher.trim(),
        edition: form.edition.trim(),
        publication_year: form.publication_year ? Number(form.publication_year) : null,
        category: form.category,
        subject: form.subject.trim(),
        description: form.description.trim(),
        total_copies: Number(form.total_copies),
        shelf_number: form.shelf_number.trim(),
        rack_number: form.rack_number.trim(),
        floor: form.floor.trim(),
        featured: form.featured,
      };
      let saved: Book;
      if (book) {
        saved = await apiPut<Book>(`/books/${book.id}`, payload);
      } else {
        saved = await apiPost<Book>("/books", payload);
      }
      if (cover) {
        const fd = new FormData();
        fd.append("file", cover);
        const res = await fetch(`/api/books/${saved.id}/cover`, { method: "POST", body: fd });
        if (!res.ok) {
          toast.warning("Book saved, but the cover upload failed — try again from Edit");
        }
      }
      toast.success(book ? "Book updated" : "Book added to the catalogue");
      onSaved();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto border-border bg-card" data-testid="admin-book-form-dialog">
        <DialogHeader>
          <DialogTitle className="font-heading">{book ? `Edit — ${book.title}` : "Add a new book"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Row>
            <FieldWrap label="Title" error={errors.title}>
              <Input value={form.title} onChange={(e) => set("title", e.target.value)} data-testid="admin-book-form-title" className="border-border bg-background" />
            </FieldWrap>
            <FieldWrap label="Author" error={errors.author}>
              <Input value={form.author} onChange={(e) => set("author", e.target.value)} data-testid="admin-book-form-author" className="border-border bg-background" />
            </FieldWrap>
          </Row>
          <Row>
            <FieldWrap label="ISBN">
              <Input value={form.isbn} onChange={(e) => set("isbn", e.target.value)} data-testid="admin-book-form-isbn" className="border-border bg-background font-mono" />
            </FieldWrap>
            <FieldWrap label="Publisher">
              <Input value={form.publisher} onChange={(e) => set("publisher", e.target.value)} data-testid="admin-book-form-publisher" className="border-border bg-background" />
            </FieldWrap>
            <FieldWrap label="Edition">
              <Input value={form.edition} onChange={(e) => set("edition", e.target.value)} data-testid="admin-book-form-edition" className="border-border bg-background" />
            </FieldWrap>
          </Row>
          <Row>
            <FieldWrap label="Category" error={errors.category}>
              <Select value={form.category} onValueChange={(v: string) => set("category", v)}>
                <SelectTrigger className="border-border bg-background" data-testid="admin-book-form-category">
                  <SelectValue>{form.category ? (categories.find((c) => c.slug === form.category)?.name ?? form.category) : "Choose category"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.slug} value={c.slug}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldWrap>
            <FieldWrap label="Publication year" error={errors.publication_year}>
              <Input type="number" value={form.publication_year} onChange={(e) => set("publication_year", e.target.value)} data-testid="admin-book-form-year" className="border-border bg-background" />
            </FieldWrap>
            <FieldWrap label={book ? "Total copies" : "Copies"} error={errors.total_copies}>
              <Input type="number" min={1} value={form.total_copies} onChange={(e) => set("total_copies", e.target.value)} data-testid="admin-book-form-total-copies" className="border-border bg-background" />
            </FieldWrap>
          </Row>
          <FieldWrap label="Subject">
            <Input value={form.subject} onChange={(e) => set("subject", e.target.value)} placeholder="e.g. Data structures and algorithms" data-testid="admin-book-form-subject" className="border-border bg-background" />
          </FieldWrap>
          <Row>
            <FieldWrap label="Floor">
              <Input value={form.floor} onChange={(e) => set("floor", e.target.value)} placeholder="Floor 2" data-testid="admin-book-form-floor" className="border-border bg-background" />
            </FieldWrap>
            <FieldWrap label="Rack number">
              <Input value={form.rack_number} onChange={(e) => set("rack_number", e.target.value)} placeholder="R-04" data-testid="admin-book-form-rack" className="border-border bg-background" />
            </FieldWrap>
            <FieldWrap label="Shelf number">
              <Input value={form.shelf_number} onChange={(e) => set("shelf_number", e.target.value)} placeholder="S-12" data-testid="admin-book-form-shelf" className="border-border bg-background" />
            </FieldWrap>
          </Row>
          <FieldWrap label="Description">
            <Textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} data-testid="admin-book-form-description" className="border-border bg-background text-sm" />
          </FieldWrap>
          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2 text-sm text-foreground" data-testid="admin-book-form-featured-label">
              <Checkbox checked={form.featured} onCheckedChange={(v) => set("featured", v === true)} data-testid="admin-book-form-featured" />
              Feature on the homepage
            </label>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setCover(e.target.files?.[0] ?? null)}
                data-testid="admin-book-form-cover"
                className="text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary"
              />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            {errors && Object.keys(errors).length > 0 ? (
              <p className="flex items-center gap-1.5 text-xs text-red-600"><AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Fix the highlighted fields</p>
            ) : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={onClose} data-testid="admin-book-form-cancel">Cancel</Button>
              <Button type="submit" disabled={saving} className="font-semibold" data-testid="admin-book-form-submit">
                {saving ? "Saving…" : book ? "Save changes" : "Add to catalogue"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

function FieldWrap({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}