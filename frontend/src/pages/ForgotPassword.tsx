import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, KeyRound, MailCheck } from "lucide-react";
import { apiErrorMessage, apiPost } from "@/lib/api";
import type { MessageResponse } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPassword() {
  const [identifier, setIdentifier] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const send = useMutation({
    mutationFn: (ident: string) => apiPost<MessageResponse>("/auth/forgot-password", { identifier: ident }),
    onSuccess: (res) => setSentMessage(res.message),
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (identifier.trim().length < 3) {
      toast.error("Enter your college email or student ID");
      return;
    }
    send.mutate(identifier.trim());
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-14 sm:py-20">
      <Link
        to="/login"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:text-primary"
        data-testid="forgot-back-to-login-link"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to sign in
      </Link>

      <div className="mt-6 rounded-2xl border border-border bg-card p-7 shadow-sm">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          {sentMessage ? <MailCheck className="h-5 w-5" aria-hidden /> : <KeyRound className="h-5 w-5" aria-hidden />}
        </span>

        {sentMessage ? (
          <div className="animate-in fade-in duration-300" data-testid="forgot-sent-panel">
            <h1 className="mt-5 font-heading text-2xl font-semibold text-foreground">Check your college inbox</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground" data-testid="forgot-sent-message">
              {sentMessage}
            </p>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              No email after a few minutes? Check your spam folder, or try again in a minute.
            </p>
            <div className="mt-6 flex gap-2">
              <Button
                variant="outline"
                className="font-semibold"
                onClick={() => setSentMessage(null)}
                data-testid="forgot-try-again-button"
              >
                Try again
              </Button>
              <Button render={<Link to="/login" />} className="font-semibold" data-testid="forgot-go-login-button">
                Back to sign in
              </Button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="mt-5 font-heading text-2xl font-semibold text-foreground">Forgot your password?</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Enter your college email or student ID. We&apos;ll email a secure link to the college address on your
              library account. The link works once and expires in 30 minutes.
            </p>
            <form onSubmit={submit} className="mt-6 space-y-5" noValidate data-testid="forgot-form">
              <div className="space-y-2">
                <Label htmlFor="forgot-identifier" className="text-foreground">College email or student ID</Label>
                <Input
                  id="forgot-identifier"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="ananya.sharma@rce.edu.in or 22RCE0512"
                  autoComplete="username"
                  data-testid="forgot-identifier-input"
                  className="h-11 border-border bg-background"
                />
              </div>
              <Button type="submit" disabled={send.isPending} className="h-11 w-full font-semibold" data-testid="forgot-submit-button">
                {send.isPending ? "Sending…" : "Email me a reset link"}
              </Button>
            </form>
            <p className="mt-5 text-xs text-muted-foreground">
              Librarian? Staff passwords are managed by the college. Please contact the IT desk.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
