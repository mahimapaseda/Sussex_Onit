"use client";

import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { BareInput, SelectField, TextField } from "@/components/ui/form";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/misc";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { months } from "@/lib/demo-data";
import { useStore, type Increment, type Loan, type NoPay } from "@/lib/store";
import { cn, money } from "@/lib/utils";
import { CircleAlert, Lock, Plus, Save, Tags } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";

const tabs = [
  { id: "earnings", label: "Earnings and deductions" },
  { id: "overtime", label: "Overtime" },
  { id: "nopay", label: "No pay" },
  { id: "loans", label: "Loans" },
  { id: "increments", label: "Increments" },
];

export default function PostingsPage() {
  return (
    <Suspense fallback={null}>
      <PostingsView />
    </Suspense>
  );
}

function PostingsView() {
  const { company, period, periodState } = useStore();
  const router = useRouter();
  // the tab lives in the URL so the menu and the Shortcuts strip can open it directly
  const param = useSearchParams().get("tab");
  const tab = tabs.some((t) => t.id === param) ? (param as string) : "earnings";
  const setTab = (id: string) => router.replace(`/postings?tab=${id}`);
  const locked = periodState.closed;

  return (
    <>
      <PageHeader title="Postings" description={`Monthly entries for ${months[period.month]} ${period.year} - ${company.name}.`} />
      {locked && (
        <div role="status" className="mb-4 flex items-center gap-3 rounded-xl border border-line bg-warn-soft px-4 py-3 text-sm text-warn">
          <Lock aria-hidden className="size-5 shrink-0" /> This month is closed. Entries are read-only.
        </div>
      )}
      <Tabs idPrefix="postings" label="Posting type" tabs={tabs} value={tab} onChange={setTab} />
      <TabPanel id="postings">
        {tab === "earnings" && <EarningsTab locked={locked} />}
        {tab === "overtime" && <OvertimeTab locked={locked} />}
        {tab === "nopay" && <NoPayTab locked={locked} />}
        {tab === "loans" && <LoansTab locked={locked} />}
        {tab === "increments" && <IncrementsTab locked={locked} />}
      </TabPanel>
    </>
  );
}

/* ---------------------------- Earnings / deductions ---------------------------- */

function EarningsTab({ locked }: { locked: boolean }) {
  const { codes, company } = useStore();
  const [code, setCode] = useState(codes[1]?.code ?? codes[0].code);
  const c = codes.find((x) => x.code === code)!;
  // remount the grid whenever the code, company or period changes so drafts do not leak across
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField label="Transaction code" value={code} onChange={(e) => setCode(e.target.value)}>
            {codes.map((x) => (
              <option key={x.id} value={x.code}>
                {x.code} - {x.name} ({x.type})
              </option>
            ))}
          </SelectField>
        </div>
      </Card>
      <EarningsGrid key={`${company.id}-${code}`} code={c.code} label={c.name} type={c.type} locked={locked} />
    </div>
  );
}

function EarningsGrid({ code, label, type, locked }: { code: string; label: string; type: string; locked: boolean }) {
  const { companyEmployees, postings, company, period, savePosting } = useStore();
  const toast = useToast();
  const key = `${company.id}|${period.year}-${String(period.month + 1).padStart(2, "0")}|${code}`;
  const saved = postings[key];
  const active = companyEmployees.filter((e) => e.status !== "Resigned");
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(active.map((e) => [e.id, saved?.[e.id] ? String(saved[e.id]) : ""])),
  );
  const [batch, setBatch] = useState("");
  const [error, setError] = useState("");

  const entered = Object.values(vals).reduce((a, v) => a + (Number(v) || 0), 0);
  const batchNum = batch === "" ? null : Number(batch);
  const diff = batchNum === null ? null : Math.round((batchNum - entered) * 100) / 100;
  const negative = active.filter((e) => Number(vals[e.id]) < 0);

  function save() {
    if (negative.length) return setError(`Amounts cannot be negative (${negative.map((e) => e.name).join(", ")}).`);
    if (diff !== null && diff !== 0) return setError(`The entered total differs from the batch total by ${money(Math.abs(diff))}. Fix the amounts or the batch total.`);
    setError("");
    savePosting(code, Object.fromEntries(active.map((e) => [e.id, Number(vals[e.id]) || 0])));
    toast(`${label}: ${active.filter((e) => Number(vals[e.id]) > 0).length} entries saved to SQLite.`);
  }

  if (active.length === 0) return <Card><EmptyState icon={Tags} title="No active employees" description="Add employees before posting." action={<Link href="/employees/new"><Button variant="primary">Add employee</Button></Link>} /></Card>;

  const columns: Column<(typeof active)[number]>[] = [
    { key: "empNo", header: "No.", value: (e) => e.empNo, className: "w-20" },
    { key: "name", header: "Employee", value: (e) => e.name },
    { key: "dept", header: "Department", value: (e) => e.department },
    {
      key: "amount",
      header: `${label} (Rs.)`,
      align: "right",
      render: (e) => (
        <BareInput
          aria-label={`${label} amount for ${e.name}`}
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          disabled={locked}
          value={vals[e.id]}
          onChange={(ev) => setVals((v) => ({ ...v, [e.id]: ev.target.value }))}
          className="ml-auto w-36 text-right tabular-nums"
        />
      ),
    },
  ];

  return (
    <Card>
      <CardHeader
        title={`${label} (${type})`}
        description="Type an amount for each employee. Leave blank for none."
        actions={
          <Button variant="primary" onClick={save} disabled={locked}>
            <Save aria-hidden className="size-4" /> Save postings
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-3 border-b border-line bg-surface-2 px-5 py-3 text-sm sm:grid-cols-3">
        <div>
          <label htmlFor="batch" className="mb-1 block text-muted">
            Batch total (optional control total)
          </label>
          <BareInput id="batch" type="number" step="0.01" value={batch} onChange={(e) => setBatch(e.target.value)} className="w-44 text-right tabular-nums" disabled={locked} />
        </div>
        <div>
          <p className="text-muted">Entered total</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{money(entered)}</p>
        </div>
        <div>
          <p className="text-muted">Difference</p>
          <p className={cn("mt-1 text-lg font-semibold tabular-nums", diff === null ? "text-muted" : diff === 0 ? "text-ok" : "text-danger")}>
            {diff === null ? "-" : money(diff)}
            {diff === 0 && <span className="sr-only"> (totals match)</span>}
          </p>
        </div>
      </div>
      {error && (
        <p role="alert" className="mx-5 mt-4 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> {error}
        </p>
      )}
      <DataTable caption={`${label} postings`} columns={columns} rows={active} rowKey={(e) => e.id} pageSize={12} />
    </Card>
  );
}

/* --------------------------------- Overtime --------------------------------- */

function OvertimeTab({ locked }: { locked: boolean }) {
  const { company, period, overtime, saveOvertime } = useStore();
  const key = `${company.id}|${period.year}-${String(period.month + 1).padStart(2, "0")}`;
  if (!company.hasOvertimeCodes) {
    return (
      <Card>
        <EmptyState
          icon={Tags}
          title="Overtime codes are not set up for this company"
          description={`${company.name} has no overtime codes yet, so overtime cannot be posted. Set them up once, then come back here.`}
          action={
            <Link href="/setup/codes">
              <Button variant="primary">Set up overtime codes</Button>
            </Link>
          }
        />
      </Card>
    );
  }
  return <OvertimeGrid key={key} saved={overtime[key]} onSave={saveOvertime} locked={locked} />;
}

function OvertimeGrid({
  saved,
  onSave,
  locked,
}: {
  saved?: Record<string, { n: number; d: number }>;
  onSave: (hours: Record<string, { n: number; d: number }>) => void;
  locked: boolean;
}) {
  const { companyEmployees } = useStore();
  const toast = useToast();
  const active = companyEmployees.filter((e) => e.status !== "Resigned");
  const [hrs, setHrs] = useState<Record<string, { n: string; d: string }>>(() =>
    Object.fromEntries(
      active.map((e) => [
        e.id,
        {
          n: saved?.[e.id]?.n ? String(saved[e.id].n) : "",
          d: saved?.[e.id]?.d ? String(saved[e.id].d) : "",
        },
      ]),
    ),
  );

  const amount = (id: string, basic: number) => {
    const h = hrs[id];
    const rate = basic / 200;
    return Math.round((Number(h?.n) || 0) * rate * 1.5 + (Number(h?.d) || 0) * rate * 2);
  };

  const columns: Column<(typeof active)[number]>[] = [
    { key: "name", header: "Employee", value: (e) => e.name },
    ...(["n", "d"] as const).map((k) => ({
      key: k,
      header: k === "n" ? "Normal hours (x1.5)" : "Double hours (x2)",
      align: "right" as const,
      render: (e: (typeof active)[number]) => (
        <BareInput
          aria-label={`${k === "n" ? "Normal" : "Double"} overtime hours for ${e.name}`}
          type="number"
          min={0}
          step="0.5"
          disabled={locked}
          value={hrs[e.id]?.[k] ?? ""}
          onChange={(ev) => setHrs((h) => ({ ...h, [e.id]: { n: h[e.id]?.n ?? "", d: h[e.id]?.d ?? "", [k]: ev.target.value } }))}
          className="ml-auto w-28 text-right tabular-nums"
        />
      ),
    })),
    { key: "amt", header: "Amount (Rs.)", align: "right", render: (e) => money(amount(e.id, e.basic)) },
  ];

  return (
    <Card>
      <CardHeader
        title="Overtime"
        description="Hours are paid at 1.5x or 2x the hourly rate (basic / 200) and saved to SQLite."
        actions={
          <Button
            variant="primary"
            disabled={locked}
            onClick={() => {
              const bad = active.filter((e) => Number(hrs[e.id]?.n) < 0 || Number(hrs[e.id]?.d) < 0);
              if (bad.length) return toast("Hours cannot be negative.", "error");
              const payload = Object.fromEntries(
                active.map((e) => [
                  e.id,
                  { n: Number(hrs[e.id]?.n) || 0, d: Number(hrs[e.id]?.d) || 0 },
                ]),
              );
              onSave(payload);
              toast("Overtime saved to SQLite.");
            }}
          >
            <Save aria-hidden className="size-4" /> Save overtime
          </Button>
        }
      />
      <DataTable caption="Overtime" columns={columns} rows={active} rowKey={(e) => e.id} pageSize={12} />
    </Card>
  );
}

/* ---------------------------------- No pay ---------------------------------- */

function NoPayTab({ locked }: { locked: boolean }) {
  const { companyEmployees, nopay, addNoPay, period } = useStore();
  const toast = useToast();
  const [emp, setEmp] = useState("");
  const [days, setDays] = useState("");
  const [err, setErr] = useState<{ emp?: string; days?: string }>({});
  const active = companyEmployees.filter((e) => e.status !== "Resigned");
  const periodKey = `${period.year}-${String(period.month + 1).padStart(2, "0")}`;
  const monthNopay = nopay.filter((n) => n.periodKey === periodKey);

  function submit(e: FormEvent) {
    e.preventDefault();
    const er: typeof err = {};
    if (!emp) er.emp = "Choose an employee.";
    const d = Number(days);
    if (!days || !(d > 0) || d > 31 || (d * 2) % 1 !== 0) er.days = "Enter days between 0.5 and 31, in steps of 0.5.";
    setErr(er);
    if (Object.keys(er).length) return;
    addNoPay({ empId: emp, days: d });
    toast("No-pay days added.");
    setEmp("");
    setDays("");
  }

  const columns: Column<NoPay>[] = [
    { key: "emp", header: "Employee", render: (n) => companyEmployees.find((e) => e.id === n.empId)?.name ?? n.empId },
    { key: "days", header: "Days", align: "right", render: (n) => n.days },
    { key: "ded", header: "Deduction (Rs.)", align: "right", render: (n) => money(Math.round(((companyEmployees.find((e) => e.id === n.empId)?.basic ?? 0) / 30) * n.days)) },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="h-fit p-5">
        <h2 className="mb-4 text-base font-semibold">Add no-pay days</h2>
        <form onSubmit={submit} noValidate className="space-y-4">
          <SelectField label="Employee" required value={emp} onChange={(e) => setEmp(e.target.value)} error={err.emp} disabled={locked}>
            <option value="">Choose...</option>
            {active.map((e) => (
              <option key={e.id} value={e.id}>
                {e.empNo} {e.name}
              </option>
            ))}
          </SelectField>
          <TextField label="Days" required type="number" step="0.5" min={0} value={days} onChange={(e) => setDays(e.target.value)} error={err.days} disabled={locked} />
          <Button type="submit" variant="primary" disabled={locked} className="w-full">
            <Plus aria-hidden className="size-4" /> Add
          </Button>
        </form>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader title="No-pay days this month" />
        <DataTable
          caption="No pay entries"
          columns={columns}
          rows={monthNopay}
          rowKey={(n) => n.id}
          empty={<EmptyState title="No no-pay days entered" description="Entries you add appear here." />}
        />
      </Card>
    </div>
  );
}

/* ----------------------------------- Loans ----------------------------------- */

function LoansTab({ locked }: { locked: boolean }) {
  const { company, companyEmployees, loans, addLoan, codes } = useStore();
  const toast = useToast();
  const [f, setF] = useState({ emp: "", amount: "", instalments: "12", start: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const active = companyEmployees.filter((e) => e.status !== "Resigned");
  const loanCodes = codes.filter((c) => c.code === "LOAN");

  if (!company.hasLoanCodes) {
    return (
      <Card>
        <EmptyState
          icon={Tags}
          title="Loan codes are not set up for this company"
          description="Create a loan deduction code first, then you can record staff loans."
          action={
            <Link href="/setup/codes">
              <Button variant="primary">Set up loan codes</Button>
            </Link>
          }
        />
      </Card>
    );
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!f.emp) er.emp = "Choose an employee.";
    if (!(Number(f.amount) > 0)) er.amount = "Loan amount must be more than 0.";
    if (!(Number.isInteger(Number(f.instalments)) && Number(f.instalments) >= 1 && Number(f.instalments) <= 120)) er.instalments = "Instalments must be a whole number from 1 to 120.";
    if (!f.start) er.start = "Choose the first recovery month.";
    setErr(er);
    if (Object.keys(er).length) return;
    addLoan({ empId: f.emp, code: loanCodes[0]?.code ?? "LOAN", amount: Number(f.amount), instalments: Number(f.instalments), recovered: 0, start: f.start });
    toast("Loan recorded in SQLite.");
    setF({ emp: "", amount: "", instalments: "12", start: "" });
  }

  const columns: Column<Loan>[] = [
    { key: "emp", header: "Employee", render: (l) => companyEmployees.find((e) => e.id === l.empId)?.name ?? l.empId },
    { key: "amount", header: "Loan (Rs.)", align: "right", render: (l) => money(l.amount) },
    { key: "inst", header: "Monthly instalment (Rs.)", align: "right", render: (l) => money(l.amount / l.instalments) },
    { key: "n", header: "Instalments", align: "right", render: (l) => `${l.recovered} / ${l.instalments}` },
    { key: "bal", header: "Balance (Rs.)", align: "right", render: (l) => money(l.amount - (l.amount / l.instalments) * l.recovered) },
    { key: "start", header: "Starts", render: (l) => l.start },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="h-fit p-5">
        <h2 className="mb-4 text-base font-semibold">New loan</h2>
        <form onSubmit={submit} noValidate className="space-y-4">
          <SelectField label="Employee" required value={f.emp} onChange={(e) => setF({ ...f, emp: e.target.value })} error={err.emp} disabled={locked}>
            <option value="">Choose...</option>
            {active.map((e) => (
              <option key={e.id} value={e.id}>
                {e.empNo} {e.name}
              </option>
            ))}
          </SelectField>
          <TextField label="Loan amount (Rs.)" required type="number" min={0} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} error={err.amount} disabled={locked} />
          <TextField label="Instalments" required type="number" min={1} value={f.instalments} onChange={(e) => setF({ ...f, instalments: e.target.value })} error={err.instalments} disabled={locked} />
          <TextField label="First recovery month" required type="month" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} error={err.start} disabled={locked} />
          <Button type="submit" variant="primary" disabled={locked} className="w-full">
            <Plus aria-hidden className="size-4" /> Record loan
          </Button>
        </form>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader title="Staff loans" />
        <DataTable caption="Loans" columns={columns} rows={loans} rowKey={(l) => l.id} empty={<EmptyState title="No loans recorded" description="Loans you record appear here with balance and instalment." />} />
      </Card>
    </div>
  );
}

/* --------------------------------- Increments --------------------------------- */

function IncrementsTab({ locked }: { locked: boolean }) {
  const { companyEmployees, increments, addIncrement, applyIncrements } = useStore();
  const toast = useToast();
  const [f, setF] = useState({ emp: "", newBasic: "", effective: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const active = companyEmployees.filter((e) => e.status !== "Resigned");
  const current = active.find((e) => e.id === f.emp);
  const inc = current && Number(f.newBasic) > 0 ? Number(f.newBasic) - current.basic : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!current) er.emp = "Choose an employee.";
    if (!(Number(f.newBasic) > 0)) er.newBasic = "Enter the new basic salary.";
    else if (current && Number(f.newBasic) <= current.basic) er.newBasic = `New basic must be higher than the current ${money(current.basic)}.`;
    if (!f.effective) er.effective = "Choose the effective date.";
    setErr(er);
    if (Object.keys(er).length || !current) return;
    addIncrement({ empId: current.id, oldBasic: current.basic, newBasic: Number(f.newBasic), effective: f.effective });
    toast("Increment recorded. Click 'Apply pending increments' when ready to update basic salary.");
    setF({ emp: "", newBasic: "", effective: "" });
  }

  const columns: Column<Increment>[] = [
    { key: "emp", header: "Employee", render: (i) => companyEmployees.find((e) => e.id === i.empId)?.name ?? i.empId },
    { key: "old", header: "Old basic", align: "right", render: (i) => money(i.oldBasic) },
    { key: "inc", header: "Increment", align: "right", render: (i) => money(i.newBasic - i.oldBasic) },
    { key: "new", header: "New basic", align: "right", render: (i) => money(i.newBasic) },
    { key: "eff", header: "Effective", render: (i) => i.effective },
    { key: "st", header: "Status", render: (i) => (i.applied ? <Badge tone="ok">Applied</Badge> : <Badge tone="warn">Not applied</Badge>) },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="h-fit p-5">
        <h2 className="mb-4 text-base font-semibold">New increment</h2>
        <form onSubmit={submit} noValidate className="space-y-4">
          <SelectField label="Employee" required value={f.emp} onChange={(e) => setF({ ...f, emp: e.target.value })} error={err.emp} disabled={locked}>
            <option value="">Choose...</option>
            {active.map((e) => (
              <option key={e.id} value={e.id}>
                {e.empNo} {e.name}
              </option>
            ))}
          </SelectField>
          <TextField label="Current basic (Rs.)" value={current ? money(current.basic) : ""} readOnly disabled />
          <TextField label="New basic (Rs.)" required type="number" min={0} value={f.newBasic} onChange={(e) => setF({ ...f, newBasic: e.target.value })} error={err.newBasic} hint={inc !== null && inc > 0 ? `Increment: ${money(inc)}` : undefined} disabled={locked} />
          <TextField label="Effective date" required type="date" value={f.effective} onChange={(e) => setF({ ...f, effective: e.target.value })} error={err.effective} disabled={locked} />
          <Button type="submit" variant="primary" disabled={locked} className="w-full">
            <Plus aria-hidden className="size-4" /> Record increment
          </Button>
        </form>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader
          title="Recorded increments"
          actions={
            increments.some((i) => !i.applied) ? (
              <Button
                size="sm"
                variant="primary"
                disabled={locked}
                onClick={async () => {
                  const count = await applyIncrements();
                  toast(`Updated basic salary for ${count} employee${count === 1 ? "" : "s"}.`);
                }}
              >
                Apply pending increments
              </Button>
            ) : undefined
          }
        />
        <DataTable caption="Increments" columns={columns} rows={increments} rowKey={(i) => i.id} empty={<EmptyState title="No increments recorded" />} />
      </Card>
    </div>
  );
}
