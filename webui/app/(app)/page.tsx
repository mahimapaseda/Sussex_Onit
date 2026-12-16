"use client";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { months, reports } from "@/lib/demo-data";
import { calcPay, sum } from "@/lib/payroll-demo";
import { useStore, type StepId } from "@/lib/store";
import { cn, money } from "@/lib/utils";
import { ArrowRight, Check, Lock, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

type StepDef = {
  id: StepId;
  title: string;
  description: string;
  requires?: StepId;
  action: string;
  danger?: boolean;
  confirm?: { title: string; body: string; typeToConfirm?: string };
  link?: { href: string; label: string };
};

const steps: StepDef[] = [
  {
    id: "postings",
    title: "1. Enter this month's postings",
    description: "Earnings, deductions, overtime, no-pay days, loans and increments.",
    action: "Mark postings complete",
    link: { href: "/postings", label: "Open postings" },
  },
  {
    id: "process",
    title: "2. Run the payroll process",
    description: "Calculates every employee's pay for the month. Can be re-run until month end.",
    requires: "postings",
    action: "Run payroll process",
    confirm: {
      title: "Run the payroll process?",
      body: "This calculates pay for all active employees for the selected month and overwrites earlier results for this month.",
    },
  },
  {
    id: "reports",
    title: "3. Check the reports",
    description: "Payroll register, payslips, bank and statutory reports.",
    requires: "process",
    action: "Mark reports checked",
    link: { href: "/reports", label: "Open reports" },
  },
  {
    id: "monthend",
    title: "4. Close the month (Month End)",
    description: "Locks the month and carries balances forward. This cannot be undone.",
    requires: "reports",
    action: "Run month end",
    danger: true,
    confirm: {
      title: "Close this month?",
      body: "After month end, postings for this month are locked and loan balances move forward. This cannot be undone.",
      typeToConfirm: "MONTH END",
    },
  },
];

export default function DashboardPage() {
  const { company, period, companyEmployees, periodState, completeStep, favourites } = useStore();
  const toast = useToast();
  const [pending, setPending] = useState<StepDef | null>(null);

  const active = companyEmployees.filter((e) => e.status !== "Resigned");
  const pays = active.map((e) => ({ e, p: calcPay(e) }));
  const gross = sum(pays.map((x) => x.p.gross));
  const net = sum(pays.map((x) => x.p.net));
  const statutory = sum(pays.map((x) => x.p.epfEmployee + x.p.epfCompany + x.p.etf));

  const byDept = Object.entries(
    pays.reduce<Record<string, number>>((m, x) => ({ ...m, [x.e.department]: (m[x.e.department] ?? 0) + x.p.gross }), {}),
  ).sort((a, b) => b[1] - a[1]);
  const maxDept = Math.max(1, ...byDept.map((d) => d[1]));

  const periodLabel = `${months[period.month]} ${period.year}`;

  function run(s: StepDef) {
    completeStep(s.id);
    toast(s.id === "monthend" ? `${periodLabel} is now closed (demo, nothing saved).` : `${s.title.slice(3)} - done (demo, nothing saved).`);
  }

  if (companyEmployees.length === 0) {
    return (
      <>
        <PageHeader title="Dashboard" description={`${company.code} ${company.name} - ${periodLabel}`} />
        <Card>
          <EmptyState
            icon={Users}
            title="This company has no employees yet"
            description="Add your first employee to start posting and running payroll. Or use the company switcher at the top to open another company."
            action={
              <Link href="/employees/new">
                <Button variant="primary">
                  <UserPlus aria-hidden className="size-4" /> Add employee
                </Button>
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${company.code} ${company.name} - ${periodLabel}`}
        actions={
          <Link href="/employees/new">
            <Button variant="secondary">
              <UserPlus aria-hidden className="size-4" /> Add employee
            </Button>
          </Link>
        }
      />

      {periodState.closed && (
        <div role="status" className="mb-6 flex items-center gap-3 rounded-xl border border-line bg-warn-soft px-4 py-3 text-sm text-warn">
          <Lock aria-hidden className="size-5 shrink-0" />
          {periodLabel} is closed. Postings for this month are locked.
        </div>
      )}

      <section aria-label="Key figures" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Active employees", value: String(active.length), sub: `${companyEmployees.length - active.length} resigned` },
          { label: "Gross pay (demo)", value: money(gross), sub: periodLabel },
          { label: "Net pay (demo)", value: money(net), sub: "after EPF and PAYE" },
          { label: "EPF + ETF (demo)", value: money(statutory), sub: "employee + company" },
        ].map((c) => (
          <Card key={c.label} className="p-5">
            <p className="text-sm text-muted">{c.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{c.value}</p>
            <p className="mt-1 text-xs text-muted">{c.sub}</p>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={`Payroll checklist - ${periodLabel}`} description="Work through the steps in order. Steps that change data ask for confirmation." />
          <ol className="divide-y divide-line">
            {steps.map((s) => {
              const done = periodState.done.includes(s.id);
              const blocked = !!s.requires && !periodState.done.includes(s.requires);
              const lockedByClose = periodState.closed && !done;
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <span
                    aria-hidden
                    className={cn("flex size-8 shrink-0 items-center justify-center rounded-full border", done ? "border-ok bg-ok-soft text-ok" : "border-line text-muted")}
                  >
                    {done ? <Check className="size-4" /> : blocked ? <Lock className="size-3.5" /> : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {s.title}
                      {done && <Badge tone="ok" className="ml-2">Done</Badge>}
                    </p>
                    <p className="text-sm text-muted">{blocked ? "Complete the previous step first." : s.description}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {s.link && (
                      <Link href={s.link.href}>
                        <Button size="sm" variant="ghost">
                          {s.link.label} <ArrowRight aria-hidden className="size-4" />
                        </Button>
                      </Link>
                    )}
                    <Button
                      size="sm"
                      variant={s.danger ? "danger" : done ? "secondary" : "primary"}
                      disabled={blocked || done || lockedByClose}
                      onClick={() => (s.confirm ? setPending(s) : run(s))}
                    >
                      {done ? "Completed" : s.action}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Gross pay by department" description="Demo figures" />
            <ul className="space-y-3 px-5 py-4">
              {byDept.map(([d, v]) => (
                <li key={d}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{d}</span>
                    <span className="tabular-nums text-muted">{money(v)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-2" role="img" aria-label={`${d}: ${Math.round((v / maxDept) * 100)}% of the largest department`}>
                    <div className="h-2 rounded-full bg-brand" style={{ width: `${(v / maxDept) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Favourite reports" />
            <ul className="divide-y divide-line">
              {favourites.length === 0 && <li className="px-5 py-4 text-sm text-muted">Star a report in the Reports page to pin it here.</li>}
              {favourites.map((id) => {
                const r = reports.find((x) => x.id === id);
                if (!r) return null;
                return (
                  <li key={id}>
                    <Link href={`/reports/${id}`} className="flex items-center justify-between px-5 py-3 text-sm hover:bg-surface-2">
                      <span>{r.name}</span>
                      <ArrowRight aria-hidden className="size-4 text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>

      {pending && (
        <ConfirmDialog
          open
          onClose={() => setPending(null)}
          onConfirm={() => run(pending)}
          title={pending.confirm!.title}
          description={pending.confirm!.body}
          confirmLabel={pending.action}
          danger={pending.danger}
          typeToConfirm={pending.confirm!.typeToConfirm}
        />
      )}
    </>
  );
}
