import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, GraduationCap, LibraryBig, Loader2 } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { login, type LoginPortal } from "@/lib/session";
import { Button } from "@/components/ui/button";

const DEMO_STUDENT_EMAIL = "saisrigundubogula@gmail.com";

const PORTALS = [
  {
    title: "Student Login",
    description: "Explore the catalogue, place book requests and manage your borrowing history.",
    icon: GraduationCap,
    to: "/login",
    testid: "login-selection-student",
  },
  {
    title: "Librarian Login",
    description: "Manage library inventory, circulation, student requests and reports.",
    icon: LibraryBig,
    to: "/login?as=librarian",
    testid: "login-selection-librarian",
  },
];

export default function LoginSelection() {
  const navigate = useNavigate();
  const [demoLoggingIn, setDemoLoggingIn] = useState<LoginPortal | null>(null);
  const demoStudentPassword = import.meta.env.VITE_DEMO_STUDENT_PASSWORD?.trim() ?? "";
  const demoLibrarianEmail = import.meta.env.VITE_DEMO_LIBRARIAN_EMAIL?.trim() ?? "";
  const demoLibrarianPassword = import.meta.env.VITE_DEMO_LIBRARIAN_PASSWORD?.trim() ?? "";

  const handleDemoLogin = async (portal: LoginPortal) => {
    if (demoLoggingIn) return;

    const credentials =
      portal === "student"
        ? { email: DEMO_STUDENT_EMAIL, password: demoStudentPassword }
        : { email: demoLibrarianEmail, password: demoLibrarianPassword };
    if (!credentials.email || !credentials.password) {
      toast.error(`The ${portal} demo account is not configured.`);
      return;
    }

    setDemoLoggingIn(portal);
    try {
      const user = await login(credentials.email, credentials.password, portal);
      const destination = portal === "student" ? "/dashboard" : "/librarian";
      toast.success(`Signed in as ${user.full_name}`);
      navigate(destination, { replace: true });
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setDemoLoggingIn(null);
    }
  };

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden px-4 py-12 sm:px-6 sm:py-16">
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
        <img src={BRAND.library} alt="" className="h-full w-full object-cover opacity-20" />
        <div className="absolute inset-0 bg-background/90" />
      </div>

      <section className="mx-auto w-full max-w-5xl rounded-3xl border border-border bg-card/95 p-6 shadow-xl backdrop-blur sm:p-10 lg:p-14">
        <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <img
            src={BRAND.logo}
            alt="Ramachandra College of Engineering logo"
            className="h-20 w-20 rounded-2xl border border-border bg-[#FBF5EC] object-cover shadow-sm"
          />
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Ramachandra College of Engineering
          </p>
          <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            RCE Digital Library
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Discover knowledge, explore the collection and choose your secure portal to continue.
          </p>
        </div>

        <div className="mx-auto mt-9 grid max-w-3xl gap-4 sm:grid-cols-2 sm:gap-5">
          {PORTALS.map(({ title, description, icon: Icon, to, testid }) => (
            <Link
              key={title}
              to={to}
              data-testid={testid}
              className="group flex min-h-48 flex-col rounded-2xl border border-border bg-background p-6 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <Icon className="h-6 w-6" aria-hidden />
              </span>
              <span className="mt-5 flex items-center justify-between gap-3">
                <span className="font-heading text-xl font-semibold text-foreground">{title}</span>
                <ArrowRight className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-1" aria-hidden />
              </span>
              <span className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</span>
            </Link>
          ))}
        </div>

        <section
          aria-labelledby="demo-access-heading"
          data-testid="demo-login-section"
          className="mx-auto mt-6 max-w-5xl rounded-2xl border border-primary/20 bg-primary/[0.04] p-4 sm:p-5"
        >
          <div className="mb-3">
            <h2 id="demo-access-heading" className="font-heading text-base font-semibold text-foreground">
              DEMO ACCESS
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">Enter either portal with one click using its dedicated demo account.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              disabled={demoLoggingIn !== null}
              aria-busy={demoLoggingIn === "student"}
              data-testid="demo-login-student"
              onClick={() => void handleDemoLogin("student")}
              className="h-12 justify-center gap-2.5 border-primary/25 bg-background font-semibold hover:border-primary/50 hover:bg-primary/5"
            >
              {demoLoggingIn === "student" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <GraduationCap className="h-4 w-4" aria-hidden />
              )}
              Demo Login – Student
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={demoLoggingIn !== null}
              aria-busy={demoLoggingIn === "librarian"}
              data-testid="demo-login-librarian"
              onClick={() => void handleDemoLogin("librarian")}
              className="h-12 justify-center gap-2.5 border-primary/25 bg-background font-semibold hover:border-primary/50 hover:bg-primary/5"
            >
              {demoLoggingIn === "librarian" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <LibraryBig className="h-4 w-4" aria-hidden />
              )}
              Demo Login – Librarian
            </Button>
          </div>
        </section>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          Librarian access is restricted to authorized college staff.
        </p>
      </section>
    </main>
  );
}
