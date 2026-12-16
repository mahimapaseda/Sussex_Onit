"use client";

import { SetupCrud, type FieldDef } from "@/components/setup-crud";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/store";
import { ArrowDown, ArrowUp } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";

const simpleFields: FieldDef[] = [
  { key: "code", label: "Code", required: true, code: true, maxLength: 8, pattern: /^[A-Za-z0-9]+$/, patternMsg: "Use letters and numbers only." },
  { key: "name", label: "Name", required: true, maxLength: 40 },
];

const titles: Record<string, string> = {
  company: "Company details",
  codes: "Earning and deduction codes",
  banks: "Banks",
  departments: "Departments",
  grades: "Grades",
  "cost-centres": "Cost centres",
  "payslip-order": "Payslip order",
};

export default function SetupSectionPage() {
  const { section } = useParams<{ section: string }>();
  if (!titles[section]) {
    return (
      <EmptyState
        title="Setup page not found"
        action={
          <Link href="/setup/company">
            <Button variant="primary">Go to company setup</Button>
          </Link>
        }
      />
    );
  }
  return (
    <>
      <PageHeader title={titles[section]} description="Changes here are kept only in this browser session (demo)." />
      <Section id={section} />
    </>
  );
}

function Section({ id }: { id: string }) {
  const s = useStore();
  const toast = useToast();
  switch (id) {
    case "company":
      return <CompanyForm key={s.company.id} />;
    case "codes":
      return (
        <SetupCrud
          key="codes"
          title="Codes"
          description="Everything that can appear on a payslip."
          noun="Code"
          idPrefix="k"
          rows={s.codes}
          setRows={s.setCodes}
          fields={[
            { key: "code", label: "Code", required: true, code: true, maxLength: 8, pattern: /^[A-Za-z0-9]+$/, patternMsg: "Use letters and numbers only." },
            { key: "name", label: "Description", required: true, maxLength: 40 },
            { key: "type", label: "Type", kind: "select", options: ["Earning", "Deduction"], required: true },
            { key: "taxable", label: "Taxable", kind: "checkbox" },
            { key: "epf", label: "Counts for EPF", kind: "checkbox" },
          ]}
          top={
            <Card className="mb-4 p-5">
              <h2 className="text-base font-semibold">Optional modules for {s.company.name}</h2>
              <p className="mt-1 text-sm text-muted">Postings and reports for overtime and loans stay empty until the matching codes exist for this company.</p>
              <div className="mt-3 flex flex-wrap gap-6 text-sm">
                {(
                  [
                    ["hasOvertimeCodes", "Overtime codes"],
                    ["hasLoanCodes", "Loan codes"],
                  ] as const
                ).map(([k, label]) => (
                  <div key={k} className="flex items-center gap-3">
                    <span>{label}</span>
                    {s.company[k] ? (
                      <Badge tone="ok">Set up</Badge>
                    ) : (
                      <>
                        <Badge tone="warn">Not set up</Badge>
                        <Button
                          size="sm"
                          onClick={() => {
                            s.updateCompany({ ...s.company, [k]: true });
                            toast(`${label} enabled for this company (demo).`);
                          }}
                        >
                          Set up now
                        </Button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          }
        />
      );
    case "banks":
      return (
        <SetupCrud
          key="banks"
          title="Banks"
          description="Used for salary transfers and bank letters."
          noun="Bank"
          idPrefix="b"
          rows={s.banks}
          setRows={s.setBanks}
          fields={[
            { key: "code", label: "Bank code", required: true, code: true, maxLength: 4, pattern: /^\d{4}$/, patternMsg: "Bank code is 4 digits." },
            { key: "name", label: "Bank name", required: true, maxLength: 40 },
            { key: "branches", label: "Branches", hint: "Separate with commas." },
          ]}
        />
      );
    case "departments":
      return <SetupCrud key="d" title="Departments" description="Used on employees and for report grouping." noun="Department" idPrefix="d" rows={s.departments} setRows={s.setDepartments} fields={simpleFields} />;
    case "grades":
      return <SetupCrud key="g" title="Grades" description="Employee grades." noun="Grade" idPrefix="g" rows={s.grades} setRows={s.setGrades} fields={simpleFields} />;
    case "cost-centres":
      return <SetupCrud key="cc" title="Cost centres" description="Used to allocate payroll cost." noun="Cost centre" idPrefix="cc" rows={s.costCentres} setRows={s.setCostCentres} fields={simpleFields} />;
    default:
      return <PayslipOrder />;
  }
}

function CompanyForm() {
  const { company, updateCompany } = useStore();
  const toast = useToast();
  const [f, setF] = useState({ name: company.name, address: company.address, epfNo: company.epfNo, etfNo: company.etfNo });
  const [err, setErr] = useState<Record<string, string>>({});

  function submit(e: FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!f.name.trim()) er.name = "Company name is required.";
    if (!f.address.trim()) er.address = "Address is required.";
    if (!/^[A-Za-z]\/\d+$/.test(f.epfNo.trim())) er.epfNo = "EPF number looks like A/12345.";
    if (!/^[A-Za-z]\/\d+$/.test(f.etfNo.trim())) er.etfNo = "ETF number looks like E/12345.";
    setErr(er);
    if (Object.keys(er).length) return;
    updateCompany({ ...company, name: f.name.trim(), address: f.address.trim(), epfNo: f.epfNo.trim(), etfNo: f.etfNo.trim() });
    toast("Company details saved.");
  }

  return (
    <Card className="max-w-2xl p-6">
      <form onSubmit={submit} noValidate className="space-y-4">
        <TextField label="Company name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={err.name} />
        <TextField label="Address" required value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} error={err.address} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="EPF registration no." required value={f.epfNo} onChange={(e) => setF({ ...f, epfNo: e.target.value })} error={err.epfNo} />
          <TextField label="ETF registration no." required value={f.etfNo} onChange={(e) => setF({ ...f, etfNo: e.target.value })} error={err.etfNo} />
        </div>
        <Button type="submit" variant="primary">
          Save company details
        </Button>
      </form>
    </Card>
  );
}

function PayslipOrder() {
  const { payslipOrder, setPayslipOrder, company, updateCompany } = useStore();
  const toast = useToast();
  const [order, setOrder] = useState(payslipOrder);
  const [live, setLive] = useState("");

  function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    setLive(`${next[j]} moved to position ${j + 1} of ${next.length}.`);
  }

  return (
    <Card className="max-w-2xl">
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-base font-semibold">Order of lines on the payslip</h2>
        <p className="mt-0.5 text-sm text-muted">Use the arrows to move a line up or down.</p>
        {!company.payslipConfigured && <p className="mt-2"><Badge tone="warn">Payslip layout not configured for this company</Badge></p>}
      </div>
      <ol className="divide-y divide-line">
        {order.map((o, i) => (
          <li key={o} className="flex items-center gap-3 px-5 py-2.5">
            <span className="w-6 text-sm text-muted tabular-nums">{i + 1}</span>
            <span className="flex-1">{o}</span>
            <Button size="sm" variant="ghost" aria-label={`Move ${o} up`} disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp aria-hidden className="size-4" />
            </Button>
            <Button size="sm" variant="ghost" aria-label={`Move ${o} down`} disabled={i === order.length - 1} onClick={() => move(i, 1)}>
              <ArrowDown aria-hidden className="size-4" />
            </Button>
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">{live}</p>
      <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
        <Button onClick={() => setOrder(payslipOrder)}>Undo changes</Button>
        <Button
          variant="primary"
          onClick={() => {
            setPayslipOrder(order);
            updateCompany({ ...company, payslipConfigured: true });
            toast("Payslip order saved.");
          }}
        >
          Save order
        </Button>
      </div>
    </Card>
  );
}
