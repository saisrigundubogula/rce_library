import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { apiDelete, apiErrorMessage, apiGet, apiPost, apiPut } from "@/lib/api";
import type { AdminStats, Book, BorrowRequest, BorrowTransaction, CategoryInfo, FeedbackList, StudentRow } from "@/lib/types";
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

const AXIS = { stroke: "#7A6F63", fontSize: 11, fontFamily: "monospace" } as const;

export default function Admin() {
  const queryClient = useQueryClient();
  const [rejectTarget, setRejectTarget] = useState<BorrowRequest | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [formBook, setFormBook] = useState<Book | "new" | null>(null);

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => apiGet<AdminStats>("/admin/stats"),
    retry: false,
  });
  const { data: requests } = useQuery({
    queryKey: ["admin-requests", "pending"],
    queryFn: () => apiGet<BorrowRequest[]>("/borrow-requests?status=pending"),
  });
  const { data: renewals } = useQuery({
    queryKey: ["admin-renewals"],
    queryFn: () => apiGet<BorrowTransaction[]>("/renewals"),
  });
  const { data: activeLoans } = useQuery({
    queryKey: ["admin-transactions", "active"],
    queryFn: () => apiGet<BorrowTransaction[]>("/transactions?status=active&limit=100"),
  });
  const { data: students } = useQuery({
    queryKey: ["admin-students"],
    queryFn: () => apiGet<StudentRow[]>("/students"),
  });
  const { data: feedback } = useQuery({
    queryKey: ["admin-feedback"],
    queryFn: () => apiGet<FeedbackList>("/feedback?limit=50"),
  });
  const { data: books } = useQuery({
    queryKey: ["admin-books"],
    queryFn: () => apiGet<{ items: Book[] }>("/books?limit=48&sort=title"),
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

  if (statsLoading || !stats) return <PageLoader label="Loading librarian console…" />;

  const kpis = [
    { label: "Catalogue titles", value: stats.total_titles, testid: "admin-kpi-titles" },
    { label: "Copies in circulation", value: stats.borrowed_copies, testid: "admin-kpi-circulating" },
    { label: "Pending requests", value: stats.pending_requests, testid: "admin-kpi-pending" },
    { label: "Overdue books", value: stats.overdue_count, testid: "admin-kpi-overdue" },
  ];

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

      {/* KPI cards */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

      {/* Management tabs */}
      <Tabs defaultValue="requests" className="mt-10">
        <TabsList className="bg-card" data-testid="admin-tabs">
          <TabsTrigger value="requests" data-testid="admin-tab-requests">Approval queue ({(requests ?? []).length + (renewals ?? []).length})</TabsTrigger>
          <TabsTrigger value="returns" data-testid="admin-tab-returns">Returns ({(activeLoans ?? []).length})</TabsTrigger>
          <TabsTrigger value="inventory" data-testid="admin-tab-inventory">Inventory</TabsTrigger>
          <TabsTrigger value="students" data-testid="admin-tab-students">Students</TabsTrigger>
          <TabsTrigger value="feedback" data-testid="admin-tab-feedback">Feedback</TabsTrigger>
          <TabsTrigger value="reminders" data-testid="admin-tab-reminders">Reminders</TabsTrigger>
        </TabsList>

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
        </TabsContent>

        {/* Returns */}
        <TabsContent value="returns" className="mt-4" data-testid="admin-returns-list">
          {(activeLoans ?? []).length === 0 ? (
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
                {(activeLoans ?? []).map((t) => {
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
          <div className="mb-4 flex justify-end">
            <Button className="font-semibold" onClick={() => setFormBook("new")} data-testid="admin-add-book-button">
              <Plus className="mr-1.5 h-4 w-4" aria-hidden /> Add Book
            </Button>
          </div>
          <Table data-testid="admin-inventory-table">
            <TableHeader>
              <TableRow className="border-border">
                <TableHead>Title</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Copies</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(books?.items ?? []).map((b) => (
                <TableRow key={b.id} data-testid={`admin-book-row-${b.id}`} className="border-border">
                  <TableCell>
                    <p className="max-w-64 truncate font-semibold text-foreground">{b.title}</p>
                    <p className="text-xs text-muted-foreground">{b.author}</p>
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
          <Table data-testid="admin-students-table">
            <TableHeader>
              <TableRow className="border-border">
                <TableHead>Student</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Year</TableHead>
                <TableHead>Books out</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(students ?? []).map((s) => (
                <TableRow key={s.id} data-testid={`admin-student-row-${s.id}`} className="border-border">
                  <TableCell>
                    <p className="font-semibold text-foreground">{s.full_name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{s.student_id} · {s.email}</p>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{s.department}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{s.year_of_study}</TableCell>
                  <TableCell><span className="font-mono text-sm text-primary">{s.active_borrows}/3</span></TableCell>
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
      </Tabs>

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

const EMPTY_FORM = {
  title: "",
  author: "",
  isbn: "",
  publisher: "",
  edition: "",
  publication_year: "",
  category: "",
  total_copies: "1",
  available_copies: "1",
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
            total_copies: String(book.total_copies),
            available_copies: String(book.available_copies),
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
        description: form.description.trim(),
        total_copies: Number(form.total_copies),
        shelf_number: form.shelf_number.trim(),
        rack_number: form.rack_number.trim(),
        floor: form.floor.trim(),
        featured: form.featured,
      };
      let saved: Book;
      if (book) {
        saved = await apiPut<Book>(`/books/${book.id}`, { ...payload, available_copies: Number(form.available_copies) });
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
            {book && (
              <FieldWrap label="Available copies">
                <Input type="number" min={0} value={form.available_copies} onChange={(e) => set("available_copies", e.target.value)} data-testid="admin-book-form-available-copies" className="border-border bg-background" />
              </FieldWrap>
            )}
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