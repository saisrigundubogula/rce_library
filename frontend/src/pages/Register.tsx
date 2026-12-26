import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { register } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const DEPARTMENTS = [
  "Computer Science & Engineering",
  "Electronics & Communication",
  "Electrical & Electronics",
  "Mechanical Engineering",
  "Civil Engineering",
  "Information Technology",
  "Other",
];
const YEARS = ["1st Year", "2nd Year", "3rd Year", "4th Year"];

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: "",
    student_id: "",
    email: "",
    department: "",
    year_of_study: "",
    password: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (form.full_name.trim().length < 2) next.full_name = "Enter your full name";
    if (form.student_id.trim().length < 3) next.student_id = "Enter your student ID (e.g. 22RCE0512)";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = "Enter a valid email address";
    if (!form.department) next.department = "Choose your department";
    if (!form.year_of_study) next.year_of_study = "Choose your year of study";
    if (form.password.length < 6) next.password = "Password must be at least 6 characters";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      await register({ ...form, email: form.email.trim().toLowerCase() });
      toast.success("Welcome to RCE Digital Library!", {
        description: "Your student account is ready. Happy reading!",
      });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:py-16">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400/90">Student registration</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground">
        Join the RCE Digital Library
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Free for every Ramachandra College of Engineering student. Your borrowing records stay
        private to your account.
      </p>

      <form onSubmit={submit} className="mt-8 space-y-5 rounded-2xl border border-slate-800/80 bg-card p-6 sm:p-8" noValidate>
        <Field label="Full name" error={errors.full_name} testid="register-name-input">
          <Input
            value={form.full_name}
            onChange={(e) => set("full_name", e.target.value)}
            placeholder="Ananya Sharma"
            autoComplete="name"
            data-testid="register-name-input"
            className="h-11 border-slate-700/80 bg-[#0D1527]"
          />
        </Field>
        <Field label="Student ID" error={errors.student_id} testid="register-student-id-input">
          <Input
            value={form.student_id}
            onChange={(e) => set("student_id", e.target.value.toUpperCase())}
            placeholder="22RCE0512"
            data-testid="register-student-id-input"
            className="h-11 border-slate-700/80 bg-[#0D1527] font-mono"
          />
        </Field>
        <Field label="College email" error={errors.email} testid="register-email-input">
          <Input
            type="email"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            placeholder="ananya.sharma@rce.edu.in"
            autoComplete="email"
            data-testid="register-email-input"
            className="h-11 border-slate-700/80 bg-[#0D1527]"
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Department" error={errors.department} testid="register-department-input">
            <Select value={form.department} onValueChange={(v: string) => set("department", v)}>
              <SelectTrigger className="h-11 border-slate-700/80 bg-[#0D1527]" data-testid="register-department-input">
                <SelectValue>{form.department || "Choose department"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {DEPARTMENTS.map((d) => (
                  <SelectItem key={d} value={d}>{d}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Year of study" error={errors.year_of_study} testid="register-year-input">
            <Select value={form.year_of_study} onValueChange={(v: string) => set("year_of_study", v)}>
              <SelectTrigger className="h-11 border-slate-700/80 bg-[#0D1527]" data-testid="register-year-input">
                <SelectValue>{form.year_of_study || "Choose year"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {YEARS.map((y) => (
                  <SelectItem key={y} value={y}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Field label="Password" error={errors.password} testid="register-password-input">
          <Input
            type="password"
            value={form.password}
            onChange={(e) => set("password", e.target.value)}
            placeholder="At least 6 characters"
            autoComplete="new-password"
            data-testid="register-password-input"
            className="h-11 border-slate-700/80 bg-[#0D1527]"
          />
        </Field>

        <Button type="submit" disabled={submitting} className="h-11 w-full font-semibold" data-testid="register-submit-button">
          {submitting ? "Creating your account…" : "Create account"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Already registered?{" "}
          <Link to="/login" className="font-semibold text-amber-300 hover:text-amber-200" data-testid="register-login-link">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}

function Field({
  label,
  error,
  children,
  testid,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  testid: string;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-foreground">{label}</Label>
      {children}
      {error && (
        <p role="alert" data-testid={`${testid}-error`} className="text-xs text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}