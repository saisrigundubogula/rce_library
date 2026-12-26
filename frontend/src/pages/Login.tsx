import { BRAND } from "@/lib/brand";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { BookOpen, CheckCircle2, GraduationCap, ShieldCheck } from "lucide-react";
import { apiErrorMessage } from "@/lib/api";
import { login } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error("Enter your email or student ID and your password");
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(identifier.trim(), password);
      const first = user.full_name.split(" ")[0];
      toast.success(`Welcome back, ${first.replace(".", "").length <= 2 ? user.full_name : first}!`);
      const next = params.get("next");
      navigate(next && next.startsWith("/") ? next : user.role === "admin" ? "/admin" : "/dashboard", { replace: true });
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:py-16">
      {/* Brand panel */}
      <section className="relative hidden overflow-hidden rounded-2xl border border-border lg:block">
        <img src={BRAND.library} alt="" className="absolute inset-0 h-full w-full object-cover" aria-hidden />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(251,245,236,0.88)_0%,rgba(11,17,32,0.72)_50%,rgba(251,245,236,0.95)_100%)]" aria-hidden />
        <div className="relative flex h-full flex-col justify-between p-10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">Student portal</p>
            <h2 className="mt-3 max-w-sm font-heading text-3xl font-semibold leading-tight text-foreground">
              Your whole library, one login away.
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-foreground/80">
              Request books, follow due dates and keep your entire borrowing history in one calm,
              organised place.
            </p>
          </div>
          <ul className="mt-10 space-y-3 text-sm text-foreground/80">
            {[
              [BookOpen, "Live availability across the full catalogue"],
              [CheckCircle2, "Track approvals, due dates and returns"],
              [ShieldCheck, "Your records stay private to your account"],
            ].map(([Icon, text]) => {
              const I = Icon as typeof BookOpen;
              return (
                <li key={text as string} className="flex items-center gap-2.5">
                  <I className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                  {text as string}
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Form */}
      <section className="flex flex-col justify-center">
        <div className="mx-auto w-full max-w-md">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground">Sign in</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            New here?{" "}
            <Link to="/register" className="font-semibold text-primary hover:text-primary/80" data-testid="login-register-link">
              Create your student account
            </Link>
          </p>

          <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
            <div className="space-y-2">
              <Label htmlFor="identifier" className="text-foreground">College email or student ID</Label>
              <Input
                id="identifier"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="ananya.sharma@rce.edu.in or 22RCE0512"
                autoComplete="username"
                data-testid="login-identifier-input"
                className="h-11 border-border bg-background"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-foreground">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your library password"
                autoComplete="current-password"
                data-testid="login-password-input"
                className="h-11 border-border bg-background"
              />
            </div>
            <Button type="submit" disabled={submitting} className="h-11 w-full font-semibold" data-testid="login-submit-button">
              {submitting ? "Signing in…" : "Sign in to My Library"}
            </Button>
          </form>

          <div className="mt-8 rounded-xl border border-dashed border-border p-4" data-testid="login-demo-credentials">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              <GraduationCap className="h-4 w-4" aria-hidden /> Demo access for reviewers
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Student — <span className="font-mono text-foreground/80">22RCE0512 / Student@123</span> ·
              Librarian — <span className="font-mono text-foreground/80">librarian@rce.edu.in / Librarian@123</span>
            </p>
            <div className="mt-3 flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs"
                data-testid="login-demo-student-button"
                onClick={() => {
                  setIdentifier("22RCE0512");
                  setPassword("Student@123");
                }}
              >
                Fill student demo
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs"
                data-testid="login-demo-librarian-button"
                onClick={() => {
                  setIdentifier("librarian@rce.edu.in");
                  setPassword("Librarian@123");
                }}
              >
                Fill librarian demo
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}