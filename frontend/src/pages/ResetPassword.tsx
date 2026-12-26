import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CircleAlert, ShieldCheck } from "lucide-react";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import type { MessageResponse, ResetTokenStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageLoader } from "@/components/common/PageLoader";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  const status = useQuery({
    queryKey: ["reset-token", token],
    queryFn: () => apiGet<ResetTokenStatus>(`/auth/reset-password/check?token=${encodeURIComponent(token)}`),
    enabled: token.length >= 20,
    retry: false,
    staleTime: Infinity,
  });

  const reset = useMutation({
    mutationFn: () => apiPost<MessageResponse>("/auth/reset-password", { token, password }),
    onSuccess: (res) => {
      toast.success(res.message);
      navigate("/login", { replace: true });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return setError("Password must be at least 6 characters");
    if (password !== confirm) return setError("The two passwords don't match");
    setError(null);
    reset.mutate();
  };

  if (token.length >= 20 && status.isLoading) return <PageLoader label="Checking your reset link…" />;

  const valid = token.length >= 20 && status.data?.valid;

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-14 sm:py-20">
      <div className="rounded-2xl border border-border bg-card p-7 shadow-sm">
        {valid ? (
          <>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ShieldCheck className="h-5 w-5" aria-hidden />
            </span>
            <h1 className="mt-5 font-heading text-2xl font-semibold text-foreground">Choose a new password</h1>
            <p className="mt-2 text-sm text-muted-foreground" data-testid="reset-email-hint">
              For the library account at <span className="font-mono text-foreground/80">{status.data?.email_hint}</span>
            </p>
            <form onSubmit={submit} className="mt-6 space-y-5" noValidate data-testid="reset-form">
              <div className="space-y-2">
                <Label htmlFor="new-password" className="text-foreground">New password</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="At least 6 characters"
                  data-testid="reset-password-input"
                  className="h-11 border-border bg-background"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password" className="text-foreground">Confirm new password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Type it again"
                  data-testid="reset-confirm-input"
                  className="h-11 border-border bg-background"
                />
              </div>
              {error && (
                <p className="text-sm font-medium text-destructive" role="alert" data-testid="reset-error">{error}</p>
              )}
              <Button type="submit" disabled={reset.isPending} className="h-11 w-full font-semibold" data-testid="reset-submit-button">
                {reset.isPending ? "Saving…" : "Save new password"}
              </Button>
            </form>
          </>
        ) : (
          <div data-testid="reset-invalid-panel">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <CircleAlert className="h-5 w-5" aria-hidden />
            </span>
            <h1 className="mt-5 font-heading text-2xl font-semibold text-foreground">This link has expired</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Reset links work once and only for 30 minutes. Request a fresh one and use the newest email.
            </p>
            <div className="mt-6 flex gap-2">
              <Button render={<Link to="/forgot-password" />} className="font-semibold" data-testid="reset-request-new-button">
                Request a new link
              </Button>
              <Button variant="outline" render={<Link to="/login" />} className="font-semibold" data-testid="reset-go-login-button">
                Back to sign in
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
