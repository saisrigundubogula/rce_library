import { BRAND } from "@/lib/brand";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { BarChart3, BookOpen, CheckCircle2, ClipboardCheck, GraduationCap, Library, ShieldCheck } from "lucide-react";
import { apiErrorMessage } from "@/lib/api";
import { isLibrarianRole, login, type LoginPortal } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PORTALS: Record<
  LoginPortal,
  {
    tab: string;
    icon: typeof BookOpen;
    eyebrow: string;
    headline: string;
    blurb: string;
    points: [typeof BookOpen, string][];
    label: string;
    placeholder: string;
    submit: string;
  }
> = {
  student: {
    tab: "Student Login",
    icon: GraduationCap,
    eyebrow: "Student portal",
    headline: "Your whole library, one login away.",
    blurb: "Request books, follow due dates and keep your entire borrowing history in one calm, organised place.",
    points: [
      [BookOpen, "Live availability across the full catalogue"],
      [CheckCircle2, "Track approvals, due dates and returns"],
      [ShieldCheck, "Your records stay private to your account"],
    ],
    label: "College email or student ID",
    placeholder: "ananya.sharma@rce.edu.in or 22RCE0512",
    submit: "Sign in to My Library",
  },
  librarian: {
    tab: "Librarian Login",
    icon: Library,
    eyebrow: "Librarian console",
    headline: "Run the whole library from one desk.",
    blurb: "Approve requests, record returns, manage inventory and keep an eye on every loan across campus.",
    points: [
      [ClipboardCheck, "Approve borrowing and renewal requests"],
      [BookOpen, "Add, edit and restock the catalogue"],
      [BarChart3, "Live circulation statistics and reminders"],
    ],
    label: "Librarian email",
    placeholder: "librarian@rce.edu.in",
    submit: "Sign in to Librarian Console",
  },
};

export default function Login() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const nextPath = params.get("next")?.split(/[?#]/, 1)[0];
  const portal: LoginPortal =
    params.get("as") === "librarian" ||
    nextPath === "/librarian" ||
    nextPath?.startsWith("/librarian/") ||
    nextPath === "/admin" ||
    nextPath?.startsWith("/admin/")
      ? "librarian"
      : "student";
  const cfg = PORTALS[portal];
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const switchPortal = (next: LoginPortal) => {
    if (next === portal) return;
    const p = new URLSearchParams(params);
    if (next === "librarian") p.set("as", "librarian");
    else p.delete("as");
    setParams(p, { replace: true });
    setIdentifier("");
    setPassword("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error(portal === "student" ? "Enter your email or student ID and your password" : "Enter your librarian email and password");
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(identifier.trim(), password, portal);
      const first = user.full_name.split(" ")[0];
      toast.success(`Welcome back, ${first.replace(".", "").length <= 2 ? user.full_name : first}!`);
      const next = params.get("next");
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      const safeNextPath = safeNext?.split(/[?#]/, 1)[0];
      const nextIsAdmin = safeNextPath === "/admin" || safeNextPath?.startsWith("/admin/");
      const nextIsLibrarian = safeNextPath === "/librarian" || safeNextPath?.startsWith("/librarian/");
      const defaultDestination = isLibrarianRole(user.role) ? "/librarian" : "/dashboard";
      const destination =
        nextIsAdmin && user.role !== "admin"
          ? defaultDestination
          : nextIsLibrarian && !isLibrarianRole(user.role)
            ? "/dashboard"
            : safeNext ?? defaultDestination;
      navigate(destination, { replace: true });
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:py-16">
      {/* Brand panel */}
      <section className="relative hidden overflow-hidden rounded-2xl border border-border lg:block" data-testid="login-brand-panel">
        <img src={BRAND.library} alt="" className="absolute inset-0 h-full w-full object-cover" aria-hidden />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(251,245,236,0.88)_0%,rgba(11,17,32,0.72)_50%,rgba(251,245,236,0.95)_100%)]" aria-hidden />
        <div key={portal} className="relative flex h-full animate-in flex-col justify-between p-10 fade-in duration-300">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">{cfg.eyebrow}</p>
            <h2 className="mt-3 max-w-sm font-heading text-3xl font-semibold leading-tight text-foreground">{cfg.headline}</h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-foreground/80">{cfg.blurb}</p>
          </div>
          <ul className="mt-10 space-y-3 text-sm text-foreground/80">
            {cfg.points.map(([I, text]) => (
              <li key={text} className="flex items-center gap-2.5">
                <I className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                {text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Form */}
      <section className="flex flex-col justify-center">
        <div className="mx-auto w-full max-w-md">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground" data-testid="login-heading">
            {portal === "student" ? "Student sign in" : "Librarian sign in"}
          </h1>

          <div
            role="tablist"
            aria-label="Choose who is signing in"
            className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/60 p-1"
            data-testid="login-portal-tabs"
          >
            {(Object.keys(PORTALS) as LoginPortal[]).map((key) => {
              const T = PORTALS[key];
              const active = key === portal;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchPortal(key)}
                  data-testid={`login-tab-${key}`}
                  className={`flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-[background-color,color,box-shadow] duration-200 ${
                    active ? "bg-background text-primary shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <T.icon className="h-4 w-4" aria-hidden />
                  {T.tab}
                </button>
              );
            })}
          </div>

          <p className="mt-4 text-sm text-muted-foreground" data-testid="login-portal-hint">
            {portal === "student" ? (
              <>
                New here?{" "}
                <Link to="/register" className="font-semibold text-primary hover:text-primary/80" data-testid="login-register-link">
                  Create your student account
                </Link>
              </>
            ) : (
              "Library staff only. Librarian accounts are created by the college; there is no self sign-up."
            )}
          </p>

          <form onSubmit={submit} className="mt-6 space-y-5" noValidate data-testid={`login-form-${portal}`}>
            <div className="space-y-2">
              <Label htmlFor="identifier" className="text-foreground">{cfg.label}</Label>
              <Input
                id="identifier"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={cfg.placeholder}
                autoComplete="username"
                data-testid="login-identifier-input"
                className="h-11 border-border bg-background"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-foreground">Password</Label>
                {portal === "student" && (
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-primary transition-colors duration-200 hover:text-primary/80"
                    data-testid="login-forgot-password-link"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={portal === "student" ? "Your library password" : "Librarian password"}
                autoComplete="current-password"
                data-testid="login-password-input"
                className="h-11 border-border bg-background"
              />
            </div>
            <Button type="submit" disabled={submitting} className="h-11 w-full font-semibold" data-testid="login-submit-button">
              {submitting ? "Signing in…" : cfg.submit}
            </Button>
          </form>

          <div className="mt-8 rounded-xl border border-dashed border-border p-4" data-testid="login-access-note">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              <cfg.icon className="h-4 w-4" aria-hidden /> {cfg.tab} access
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Sign in using the credentials issued by your library administrator, or choose a demo account from the homepage.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
