"use client";

import { Button } from "@/components/ui/button";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Banknote, Eye, EyeOff, FileText, Loader2, Lock, ShieldCheck, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";

const highlights = [
  { icon: Banknote, text: "EPF, ETF and PAYE worked out for every company" },
  { icon: FileText, text: "Payslips, reports and bank transfer files in one place" },
  { icon: ShieldCheck, text: "Your payroll data stays on this computer" },
];

export default function LoginPage() {
  const { ready, user, signIn } = useStore();
  const router = useRouter();
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; pw?: string; form?: string }>({});
  const nameId = useId();
  const pwId = useId();

  useEffect(() => {
    if (ready && user) router.replace("/");
  }, [ready, user, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const er: typeof errors = {};
    if (!name.trim()) er.name = "Enter your user name.";
    if (!pw) er.pw = "Enter your password.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setSubmitting(true);
    const res = await signIn(name.trim().toUpperCase(), pw);
    setSubmitting(false);
    if (!res.ok) {
      setErrors({ form: res.error ?? "Invalid user name or password." });
      return;
    }
    router.replace("/");
  }

  const inputBase =
    "h-12 w-full rounded-lg border bg-surface pl-11 pr-3 text-base text-fg placeholder:text-muted/70 outline-none transition-shadow focus:border-brand focus:ring-4 focus:ring-brand/15";

  return (
    <main className="grid grid-cols-1 min-h-screen bg-surface lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <section
        aria-hidden
        className="relative hidden flex-col justify-between overflow-hidden bg-[#12332d] p-12 text-white lg:flex"
      >
        <div className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full bg-[#1d6b5c]/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 size-[28rem] rounded-full bg-[#2a9d84]/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-white/15 text-base font-bold ring-1 ring-white/25">SP</span>
          <span className="text-lg font-semibold tracking-wide">Sussex PMS</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-semibold leading-tight">Payroll for the whole Sussex group, made simple.</h2>
          <p className="mt-4 text-base text-white/70">Process salaries, statutory returns and payslips for all 50 companies from one screen.</p>
          <ul className="mt-10 space-y-4">
            {highlights.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm text-white/85">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                  <Icon className="size-4" />
                </span>
                <span className="pt-1">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/50">&copy; {new Date().getFullYear()} Sussex Group</p>
      </section>

      {/* Form panel */}
      <section className="flex items-center justify-center bg-bg p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span aria-hidden className="flex size-10 items-center justify-center rounded-xl bg-brand text-sm font-bold text-brand-fg">
              SP
            </span>
            <span className="text-lg font-semibold">Sussex PMS</span>
          </div>

          <h1 className="text-3xl font-semibold tracking-tight">Welcome back</h1>
          <p className="mt-2 text-sm text-muted">Sign in to your Sussex PMS account.</p>

          <form onSubmit={submit} noValidate className="mt-8 space-y-5">
            <div className="space-y-1.5">
              <label htmlFor={nameId} className="text-sm font-medium">
                User name
              </label>
              <div className="relative">
                <User aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted" />
                <input
                  id={nameId}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  spellCheck={false}
                  placeholder="Enter your user name"
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? `${nameId}-err` : undefined}
                  className={cn(inputBase, errors.name ? "border-danger" : "border-line")}
                />
              </div>
              {errors.name && (
                <p id={`${nameId}-err`} role="alert" className="text-xs text-danger">
                  {errors.name}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor={pwId} className="text-sm font-medium">
                Password
              </label>
              <div className="relative">
                <Lock aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted" />
                <input
                  id={pwId}
                  type={showPw ? "text" : "password"}
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  aria-invalid={errors.pw ? true : undefined}
                  aria-describedby={errors.pw ? `${pwId}-err` : undefined}
                  className={cn(inputBase, "pr-12", errors.pw ? "border-danger" : "border-line")}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-pressed={showPw}
                  aria-label="Show or hide characters"
                  className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
                >
                  {showPw ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
                </button>
              </div>
              {errors.pw && (
                <p id={`${pwId}-err`} role="alert" className="text-xs text-danger">
                  {errors.pw}
                </p>
              )}
            </div>

            {errors.form && (
              <p role="alert" className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
                {errors.form}
              </p>
            )}

            <Button type="submit" variant="primary" size="lg" className="h-12 w-full text-base" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 aria-hidden className="size-5 animate-spin" /> Signing in...
                </>
              ) : (
                "Sign in"
              )}
            </Button>
          </form>

          <p className="mt-10 text-center text-xs text-muted">Forgot your password? Ask your system administrator to reset it.</p>
        </div>
      </section>
    </main>
  );
}
