import { Link } from "react-router-dom";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";

const RULES = [
  ["Loan period", "14 days for every book"],
  ["Maximum books", "3 at a time per student"],
  ["Renewal", "Once, by asking the librarian before the due date"],
  ["Overdue fine", "₹5 per day per book"],
  ["Reference books", "To be read inside the library only"],
  ["Membership", "Every registered RCE student borrows for free"],
];

const HOURS = [
  ["Monday – Friday", "8:00 – 18:00"],
  ["Saturday", "9:00 – 14:00"],
  ["Sunday", "Closed"],
];

export default function About() {
  return (
    <div className="relative">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-400/90">About</p>
        <h1 className="mt-2 max-w-3xl font-heading text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl">
          The central library of Ramachandra College of Engineering
        </h1>
        <div className="mt-6 grid max-w-4xl gap-4 text-base leading-relaxed text-muted-foreground">
          <p>
            Established alongside the college in Eluru, Andhra Pradesh, the RCE central library is the
            intellectual heart of the campus — a quiet, light-filled space holding thousands of volumes
            across computer science, mathematics, electronics, mechanical, civil engineering and beyond.
          </p>
          <p>
            The RCE Digital Library extends that room onto every device: a smart catalogue with live
            availability, exact shelf and rack locators, a genuine borrowing workflow and the RCE
            Knowledge Assistant — an AI helper that answers questions using the real catalogue, never
            guesswork.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-slate-800/80 bg-card p-6 lg:col-span-2" data-testid="about-rules-card">
            <h2 className="font-heading text-xl font-semibold text-foreground">Borrowing rules, plainly stated</h2>
            <dl className="mt-5 divide-y divide-slate-800/70">
              {RULES.map(([term, value]) => (
                <div key={term} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                  <dt className="text-sm font-semibold text-foreground">{term}</dt>
                  <dd className="text-sm text-muted-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-800/80 bg-card p-6" data-testid="about-hours-card">
              <h2 className="inline-flex items-center gap-2 font-heading text-lg font-semibold text-foreground">
                <Clock className="h-4.5 w-4.5 text-amber-400" aria-hidden /> Opening hours
              </h2>
              <dl className="mt-4 space-y-2">
                {HOURS.map(([day, time]) => (
                  <div key={day} className="flex items-center justify-between text-sm">
                    <dt className="text-muted-foreground">{day}</dt>
                    <dd className="font-mono text-slate-200">{time}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="rounded-2xl border border-slate-800/80 bg-card p-6" data-testid="about-contact-card">
              <h2 className="font-heading text-lg font-semibold text-foreground">Reach the library desk</h2>
              <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden />
                  Ramachandra College of Engineering, Eluru — 534007, Andhra Pradesh, India
                </li>
                <li className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 shrink-0 text-amber-400" aria-hidden /> library@rce.edu.in
                </li>
                <li className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 shrink-0 text-amber-400" aria-hidden /> +91 8812 200 000
                </li>
              </ul>
              <Button render={<Link to="/feedback" />} variant="outline" className="mt-5 w-full font-semibold" data-testid="about-feedback-button">
                Share feedback instead
              </Button>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}