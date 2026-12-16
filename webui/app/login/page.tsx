"use client";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form";
import { useStore } from "@/lib/store";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

export default function LoginPage() {
  const { ready, user, signIn } = useStore();
  const router = useRouter();
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; pw?: string; form?: string }>({});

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

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 shadow-lg">
        <div className="mb-6 flex items-center gap-3">
          <span aria-hidden className="flex size-11 items-center justify-center rounded-xl bg-brand text-base font-bold text-brand-fg">
            SP
          </span>
          <div>
            <h1 className="text-xl font-semibold">Sussex PMS</h1>
            <p className="text-sm text-muted">Sign in to continue</p>
          </div>
        </div>
        <form onSubmit={submit} noValidate className="space-y-4">
          <TextField label="User name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="username" autoFocus required />
          <TextField label="Password" type="password" value={pw} onChange={(e) => setPw(e.target.value)} error={errors.pw} autoComplete="current-password" required />
          {errors.form && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {errors.form}
            </p>
          )}
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            {submitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>
        <p className="mt-6 rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-soft-fg">
          SQLite payroll database active (50 companies). Default accounts: ADMIN / admin123 or DEMO / demo.
        </p>
      </div>
    </main>
  );
}
