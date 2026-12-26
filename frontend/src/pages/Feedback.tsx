import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { MessageSquareHeart } from "lucide-react";
import { toast } from "sonner";
import { apiErrorMessage, apiGet, apiPost } from "@/lib/api";
import { useMe } from "@/lib/session";
import type { LibraryStats } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { StarRating, StarRatingInput } from "@/components/common/StarRating";

const CATEGORIES = [
  { value: "experience", label: "Library experience" },
  { value: "usability", label: "Website usability" },
  { value: "availability", label: "Book availability" },
  { value: "suggestion", label: "Suggest new books" },
  { value: "general", label: "General comment" },
];

export default function Feedback() {
  const { data: me } = useMe();
  const [rating, setRating] = useState(0);
  const [category, setCategory] = useState("experience");
  const [message, setMessage] = useState("");
  const [bookSuggestion, setBookSuggestion] = useState("");
  const [name, setName] = useState(me?.full_name ?? "");
  const [email, setEmail] = useState(me?.email ?? "");

  const { data: stats } = useQuery({
    queryKey: ["stats"],
    queryFn: () => apiGet<LibraryStats>("/stats"),
    retry: false,
  });

  const submit = useMutation({
    mutationFn: () =>
      apiPost("/feedback", {
        rating,
        category,
        message: message.trim(),
        book_suggestion: bookSuggestion.trim() || null,
        name: name.trim() || null,
        email: email.trim() || null,
      }),
    onSuccess: () => {
      toast.success("Thank you! Your feedback was saved", {
        description: "The librarian reviews every submission.",
      });
      setRating(0);
      setMessage("");
      setBookSuggestion("");
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const submitHandler = (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1) {
      toast.error("Please choose a star rating first");
      return;
    }
    if (message.trim().length < 5) {
      toast.error("Tell us a little more — at least a few words");
      return;
    }
    submit.mutate();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400/90">Feedback & suggestions</p>
      <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        Help us build a better library
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Rate your library experience, tell us how the website feels, or suggest books the collection
        is missing. Every submission reaches the librarian's console.
      </p>

      <div className="mt-10 grid gap-8 lg:grid-cols-5">
        {/* Form */}
        <form onSubmit={submitHandler} className="space-y-6 rounded-2xl border border-slate-800/80 bg-card p-6 sm:p-8 lg:col-span-3" noValidate data-testid="feedback-form">
          <div className="space-y-2.5">
            <Label className="text-foreground">Your library experience rating</Label>
            <StarRatingInput value={rating} onChange={setRating} />
            <p className="text-xs text-muted-foreground">{rating ? `You rated ${rating} of 5` : "Tap a star to rate"}</p>
          </div>

          <div className="space-y-2">
            <Label className="text-foreground">What is this about?</Label>
            <Select value={category} onValueChange={(v: string) => setCategory(v)}>
              <SelectTrigger className="h-11 border-slate-700/80 bg-[#0D1527]" data-testid="feedback-category-select">
                <SelectValue>{(v: string) => CATEGORIES.find((c) => c.value === v)?.label ?? "Choose a topic"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-foreground">Your feedback</Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              maxLength={2000}
              placeholder="What did we do well? What could be better?"
              data-testid="feedback-message-input"
              className="border-slate-700/80 bg-[#0D1527] text-sm"
            />
          </div>

          {category === "suggestion" && (
            <div className="space-y-2" data-testid="feedback-book-suggestion-wrap">
              <Label className="text-foreground">Book(s) you'd like added</Label>
              <Input
                value={bookSuggestion}
                onChange={(e) => setBookSuggestion(e.target.value)}
                maxLength={300}
                placeholder="e.g. “Designing Data-Intensive Applications by Kleppmann”"
                data-testid="feedback-book-suggestion-input"
                className="h-11 border-slate-700/80 bg-[#0D1527] text-sm"
              />
            </div>
          )}

          {!me && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-foreground">Name (optional)</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" data-testid="feedback-name-input" className="h-11 border-slate-700/80 bg-[#0D1527]" />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Email (optional)</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@rce.edu.in" data-testid="feedback-email-input" className="h-11 border-slate-700/80 bg-[#0D1527]" />
              </div>
            </div>
          )}

          <Button type="submit" disabled={submit.isPending} className="h-11 font-semibold" data-testid="feedback-submit-button">
            {submit.isPending ? "Saving…" : "Submit feedback"}
          </Button>
        </form>

        {/* Summary */}
        <aside className="space-y-4 lg:col-span-2" data-testid="feedback-summary">
          <div className="rounded-2xl border border-amber-500/20 bg-card p-6 text-center">
            <MessageSquareHeart className="mx-auto h-8 w-8 text-amber-400" aria-hidden />
            <p className="mt-3 font-mono text-4xl font-semibold text-amber-300" data-testid="feedback-average-rating">
              {stats ? (stats.average_rating ? stats.average_rating.toFixed(1) : "—") : "…"}
            </p>
            <div className="mt-2 flex justify-center">
              <StarRating value={stats?.average_rating ?? 0} size="sm" />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              average from {stats?.feedback_count ?? "—"} reader{stats?.feedback_count === 1 ? "" : "s"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800/80 bg-card p-6 text-sm leading-relaxed text-muted-foreground">
            <p className="font-heading text-base font-semibold text-foreground">What happens to your words?</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-4">
              <li>Every submission lands in the librarian's console instantly.</li>
              <li>Book suggestions feed next month's acquisition list.</li>
              <li>Usability notes shape the next release of this website.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}