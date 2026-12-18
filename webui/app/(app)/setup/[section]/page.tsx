"use client";

import { SetupCrud, type FieldDef } from "@/components/setup-crud";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { BareInput, SelectField, TextField } from "@/components/ui/form";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/store";
import type { AuditLogEntry, ManagedUser, StatutoryConfig, TaxSlab } from "@/lib/types";
import { money } from "@/lib/utils";
import { ArrowDown, ArrowUp, Database, Plus, Save, Trash2 } from "lucide-react";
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
  statutory: "Tax & statutory rules (EPF / ETF / APIT)",
  users: "Users & passwords",
  system: "Database backup & audit log",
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
      <PageHeader title={titles[section]} description="All changes are saved immediately to the local SQLite payroll database." />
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
                            toast(`${label} enabled for this company.`);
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
          description="Used for salary transfers, SLIPS files and bank letters."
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
    case "statutory":
      return <StatutoryConfigEditor />;
    case "users":
      return <UserManagement />;
    case "system":
      return <SystemMaintenance />;
    default:
      return <PayslipOrder />;
  }
}

function CompanyForm() {
  const { company, updateCompany } = useStore();
  const toast = useToast();
  const [f, setF] = useState({
    name: company.name,
    address: company.address,
    epfNo: company.epfNo,
    etfNo: company.etfNo,
    bankCode: company.bankCode ?? "7010",
    branchCode: company.branchCode ?? "001",
    accountNo: company.accountNo ?? "",
    signatoryName: company.signatoryName ?? "Director - Finance",
    signatoryDesignation: company.signatoryDesignation ?? "Authorised Signatory",
  });
  const [err, setErr] = useState<Record<string, string>>({});

  function submit(e: FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!f.name.trim()) er.name = "Company name is required.";
    if (!f.address.trim()) er.address = "Address is required.";
    if (!/^[A-Za-z]+\s*\/?\s*\d+/.test(f.epfNo.trim())) er.epfNo = "EPF number looks like A/12345.";
    if (!/^[A-Za-z]+\s*\/?\s*\d+/.test(f.etfNo.trim())) er.etfNo = "ETF number looks like E/12345.";
    setErr(er);
    if (Object.keys(er).length) return;
    updateCompany({
      ...company,
      name: f.name.trim(),
      address: f.address.trim(),
      epfNo: f.epfNo.trim(),
      etfNo: f.etfNo.trim(),
      bankCode: f.bankCode.trim(),
      branchCode: f.branchCode.trim(),
      accountNo: f.accountNo.trim(),
      signatoryName: f.signatoryName.trim(),
      signatoryDesignation: f.signatoryDesignation.trim(),
    });
    toast("Company details saved to SQLite.");
  }

  return (
    <Card className="max-w-2xl p-6">
      <form onSubmit={submit} noValidate className="space-y-4">
        <TextField label="Company name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={err.name} />
        <TextField label="Address" required value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} error={err.address} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="EPF registration no." required value={f.epfNo} onChange={(e) => setF({ ...f, epfNo: e.target.value })} error={err.epfNo} />
          <TextField label="ETF registration no." required value={f.etfNo} onChange={(e) => setF({ ...f, etfNo: e.target.value })} error={err.etfNo} />
        </div>
        <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-3">
          <TextField label="Originating bank code (SLIPS)" value={f.bankCode} onChange={(e) => setF({ ...f, bankCode: e.target.value })} />
          <TextField label="Branch code" value={f.branchCode} onChange={(e) => setF({ ...f, branchCode: e.target.value })} />
          <TextField label="Company bank account no." value={f.accountNo} onChange={(e) => setF({ ...f, accountNo: e.target.value })} />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="Bank letter signatory" value={f.signatoryName} onChange={(e) => setF({ ...f, signatoryName: e.target.value })} />
          <TextField label="Signatory designation" value={f.signatoryDesignation} onChange={(e) => setF({ ...f, signatoryDesignation: e.target.value })} />
        </div>
        <Button type="submit" variant="primary">
          Save company details
        </Button>
      </form>
    </Card>
  );
}

function StatutoryConfigEditor() {
  const { statutoryConfigs, activeStatutoryConfig, saveStatutoryConfig } = useStore();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(activeStatutoryConfig.id);
  const current = statutoryConfigs.find((c) => c.id === selectedId) ?? statutoryConfigs[0];
  const [draft, setDraft] = useState<StatutoryConfig>(current);

  function selectRegime(id: string) {
    setSelectedId(id);
    const found = statutoryConfigs.find((c) => c.id === id);
    if (found) setDraft(found);
  }

  function createNewTaxYear() {
    const fresh: StatutoryConfig = {
      ...draft,
      id: `stat-${Date.now()}`,
      effectiveFrom: `${new Date().getFullYear() + 1}-04-01`,
      label: `New IRD APIT Regime (${new Date().getFullYear() + 1}/04+)`,
    };
    setSelectedId(fresh.id);
    setDraft(fresh);
  }

  function updateSlab(idx: number, patch: Partial<TaxSlab>) {
    setDraft((d) => ({
      ...d,
      slabs: d.slabs.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    await saveStatutoryConfig(draft);
    toast(`Saved statutory rule effective ${draft.effectiveFrom}.`);
  }

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-64 flex-1">
            <SelectField label="Effective tax & statutory regime" value={selectedId} onChange={(e) => selectRegime(e.target.value)}>
              {statutoryConfigs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.effectiveFrom} — {c.label}
                </option>
              ))}
              {!statutoryConfigs.some((c) => c.id === draft.id) && (
                <option value={draft.id}>
                  {draft.effectiveFrom} — {draft.label} (unsaved)
                </option>
              )}
            </SelectField>
          </div>
          <Button onClick={createNewTaxYear}>
            <Plus aria-hidden className="size-4" /> Add new tax-year regime
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted">
          Payroll automatically selects the latest regime whose effective date is on or before the selected payroll month—so annual budget tax updates never require a new executable.
        </p>
      </Card>

      <Card className="p-6">
        <form onSubmit={save} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField label="Regime name" required value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
            <TextField label="Effective from (YYYY-MM-DD)" type="date" required value={draft.effectiveFrom} onChange={(e) => setDraft({ ...draft, effectiveFrom: e.target.value })} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <TextField label="EPF employee (%)" type="number" step="0.1" value={draft.epfEmployeeRate} onChange={(e) => setDraft({ ...draft, epfEmployeeRate: Number(e.target.value) })} />
            <TextField label="EPF employer (%)" type="number" step="0.1" value={draft.epfEmployerRate} onChange={(e) => setDraft({ ...draft, epfEmployerRate: Number(e.target.value) })} />
            <TextField label="ETF employer (%)" type="number" step="0.1" value={draft.etfEmployerRate} onChange={(e) => setDraft({ ...draft, etfEmployerRate: Number(e.target.value) })} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <TextField label="Monthly tax-free relief (Rs.)" type="number" value={draft.monthlyTaxRelief} onChange={(e) => setDraft({ ...draft, monthlyTaxRelief: Number(e.target.value) })} />
            <TextField label="Secondary employment rate (%)" type="number" step="0.5" value={draft.secondaryFlatTaxRate} onChange={(e) => setDraft({ ...draft, secondaryFlatTaxRate: Number(e.target.value) })} />
            <TextField label="Stamp duty (Rs.)" type="number" value={draft.stampDutyAmount} onChange={(e) => setDraft({ ...draft, stampDutyAmount: Number(e.target.value) })} />
            <TextField label="Stamp duty min gross (Rs.)" type="number" value={draft.stampDutyThreshold} onChange={(e) => setDraft({ ...draft, stampDutyThreshold: Number(e.target.value) })} />
          </div>

          <div className="border-t border-line pt-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-semibold">Progressive monthly APIT / PAYE slabs</h3>
                <p className="text-xs text-muted">Applied sequentially above the Rs. {money(draft.monthlyTaxRelief)} monthly relief. Leave band width blank on the top bracket.</p>
              </div>
              <Button
                size="sm"
                type="button"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    slabs: [...d.slabs.slice(0, -1), { bandWidth: 41667, rate: 12 }, d.slabs[d.slabs.length - 1] ?? { bandWidth: null, rate: 36 }],
                  }))
                }
              >
                <Plus aria-hidden className="size-4" /> Add slab
              </Button>
            </div>
            <div className="space-y-2">
              {draft.slabs.map((slab, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm">
                  <span className="w-16 font-medium text-muted">Band {idx + 1}</span>
                  <label className="flex items-center gap-2">
                    <span>Width (Rs.):</span>
                    <BareInput
                      aria-label={`Band ${idx + 1} width`}
                      type="number"
                      placeholder="Balance (unlimited)"
                      value={slab.bandWidth ?? ""}
                      onChange={(e) => updateSlab(idx, { bandWidth: e.target.value === "" ? null : Number(e.target.value) })}
                      className="w-40 text-right tabular-nums"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    <span>Rate (%):</span>
                    <BareInput
                      aria-label={`Band ${idx + 1} rate`}
                      type="number"
                      step="0.5"
                      value={slab.rate}
                      onChange={(e) => updateSlab(idx, { rate: Number(e.target.value) })}
                      className="w-24 text-right tabular-nums"
                    />
                  </label>
                  {draft.slabs.length > 1 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      type="button"
                      aria-label={`Remove band ${idx + 1}`}
                      onClick={() => setDraft((d) => ({ ...d, slabs: d.slabs.filter((_, i) => i !== idx) }))}
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <Button type="submit" variant="primary">
            <Save aria-hidden className="size-4" /> Save statutory rules
          </Button>
        </form>
      </Card>
    </div>
  );
}

function UserManagement() {
  const { user, managedUsers, createUser, resetUserPassword, toggleUserActive } = useStore();
  const toast = useToast();
  const [form, setForm] = useState<{ username: string; password: string; role: ManagedUser["role"] }>({
    username: "",
    password: "",
    role: "Clerk",
  });
  const [err, setErr] = useState("");
  const [resetPw, setResetPw] = useState<Record<string, string>>({});

  async function add(e: FormEvent) {
    e.preventDefault();
    setErr("");
    const res = await createUser(form.username, form.password, form.role);
    if (!res.ok) {
      setErr(res.error ?? "Failed to create user.");
      return;
    }
    toast(`Created user ${form.username.trim().toUpperCase()}.`);
    setForm({ username: "", password: "", role: "Clerk" });
  }

  const cols: Column<ManagedUser>[] = [
    { key: "username", header: "User name", value: (u) => u.username },
    { key: "role", header: "Role", value: (u) => u.role },
    {
      key: "status",
      header: "Status",
      render: (u) => <Badge tone={u.active ? "ok" : "neutral"}>{u.active ? "Active" : "Disabled"}</Badge>,
    },
    {
      key: "pw",
      header: "Reset password",
      render: (u) => (
        <div className="flex items-center gap-2">
          <BareInput
            type="password"
            aria-label={`New password for ${u.username}`}
            placeholder="New password"
            value={resetPw[u.id] ?? ""}
            onChange={(e) => setResetPw((m) => ({ ...m, [u.id]: e.target.value }))}
            className="w-36"
          />
          <Button
            size="sm"
            onClick={async () => {
              const res = await resetUserPassword(u.id, resetPw[u.id] ?? "");
              if (!res.ok) return toast(res.error ?? "Could not update password.", "error");
              setResetPw((m) => ({ ...m, [u.id]: "" }));
              toast(`Updated password for ${u.username}.`);
            }}
          >
            Update
          </Button>
        </div>
      ),
    },
    {
      key: "toggle",
      header: "Access",
      render: (u) => (
        <Button
          size="sm"
          variant={u.active ? "ghost" : "secondary"}
          disabled={u.username === user}
          onClick={async () => {
            const res = await toggleUserActive(u.id, !u.active);
            if (!res.ok) return toast(res.error ?? "Could not update user.", "error");
            toast(`${u.username} ${u.active ? "disabled" : "enabled"}.`);
          }}
        >
          {u.active ? "Disable" : "Enable"}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="h-fit p-5">
          <h2 className="mb-4 text-base font-semibold">Add user account</h2>
          <form onSubmit={add} noValidate className="space-y-4">
            <TextField
              label="User name"
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value.toUpperCase() })}
              hint="3-24 letters or numbers."
            />
            <TextField
              label="Password"
              type="password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              hint="Minimum 4 characters."
            />
            <SelectField
              label="Role"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as ManagedUser["role"] })}
            >
              <option value="Admin">Admin</option>
              <option value="Clerk">Clerk</option>
              <option value="Viewer">Viewer</option>
            </SelectField>
            {err && (
              <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                {err}
              </p>
            )}
            <Button type="submit" variant="primary" className="w-full">
              <Plus aria-hidden className="size-4" /> Create user
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Registered users"
            description="Only active users with matching salted password hashes can sign in. Disable DEMO before going live."
          />
          <DataTable caption="Users" columns={cols} rows={managedUsers} rowKey={(u) => u.id} />
        </Card>
      </div>
    </div>
  );
}

declare global {
  interface Window {
    sussexPms?: {
      updater?: {
        status: () => Promise<{
          status: string;
          currentVersion: string;
          updateInfo?: { version?: string; releaseNotes?: string } | null;
          error?: string | null;
          hasTokenConfigured?: boolean;
        }>;
        check: () => Promise<{
          updateAvailable: boolean;
          currentVersion: string;
          latestVersion: string;
          updateInfo?: { releaseNotes?: string } | null;
        }>;
        download: () => Promise<{ success: boolean }>;
        install: () => Promise<{ success: boolean; message?: string }>;
        cancel: () => Promise<{ success: boolean }>;
        onProgress: (cb: (p: { percent: number; downloadedMB: string; totalMB: string }) => void) => () => void;
      };
    };
  }
}

function SystemMaintenance() {
  const { auditLogs, triggerBackup } = useStore();
  const toast = useToast();
  const [backingUp, setBackingUp] = useState(false);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateMsg, setUpdateMsg] = useState("");
  const desktopUpdater = typeof window !== "undefined" ? window.sussexPms?.updater : undefined;

  async function runBackup() {
    setBackingUp(true);
    const info = await triggerBackup();
    setBackingUp(false);
    if (info) {
      toast(`Backup created: ${info.filename} (${Math.round(info.sizeBytes / 1024)} KB)`);
    } else {
      toast("Backup failed.", "error");
    }
  }

  async function checkUpdates() {
    if (!desktopUpdater) {
      toast("Software updates are available in the desktop app (Help → Check for Updates).", "error");
      return;
    }
    setUpdateBusy(true);
    setUpdateMsg("Checking GitHub Releases…");
    try {
      const result = await desktopUpdater.check();
      if (!result.updateAvailable) {
        setUpdateMsg(`You're on the latest version (${result.currentVersion}).`);
        toast(`Up to date — ${result.currentVersion}`);
        return;
      }
      setUpdateMsg(`Update ${result.latestVersion} available. Downloading…`);
      const off = desktopUpdater.onProgress((p) => {
        setUpdateMsg(`Downloading ${result.latestVersion}: ${p.percent}% (${p.downloadedMB}/${p.totalMB} MB)`);
      });
      try {
        await desktopUpdater.download();
      } finally {
        off();
      }
      setUpdateMsg(`Ready to install ${result.latestVersion}.`);
      toast(`Downloaded ${result.latestVersion}. Installing…`);
      await desktopUpdater.install();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Update check failed.";
      setUpdateMsg(msg);
      toast(msg, "error");
    } finally {
      setUpdateBusy(false);
    }
  }

  const cols: Column<AuditLogEntry>[] = [
    { key: "time", header: "Timestamp", render: (a) => a.createdAt.replace("T", " ").slice(0, 19) },
    { key: "user", header: "User", value: (a) => a.username },
    { key: "comp", header: "Company", render: (a) => a.companyId ?? "-" },
    { key: "act", header: "Action", value: (a) => a.action },
    { key: "det", header: "Details", value: (a) => a.details },
  ];

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Software updates</h2>
            <p className="mt-1 text-sm text-muted">
              Checks GitHub Releases for a newer <code>Sussex-PMS-Setup-*.exe</code>, downloads it, verifies the file, then runs the installer (same flow as WishSync).
            </p>
            {updateMsg ? <p className="mt-2 text-sm text-ink">{updateMsg}</p> : null}
          </div>
          <Button variant="primary" onClick={checkUpdates} disabled={updateBusy}>
            {updateBusy ? "Working…" : "Check for updates"}
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">SQLite database backup</h2>
            <p className="mt-1 text-sm text-muted">
              Creates a consistent point-in-time snapshot under <code>webui/data/backups/</code> (replaces the missing legacy XceedZip backup module).
            </p>
          </div>
          <Button variant="primary" onClick={runBackup} disabled={backingUp}>
            <Database aria-hidden className="size-4" /> {backingUp ? "Creating backup..." : "Create database backup"}
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader title="Recent activity & audit log" description="Every login, posting, setup change, export and month-end action is recorded in SQLite." />
        <DataTable caption="Audit log" columns={cols} rows={auditLogs} rowKey={(a) => String(a.id)} pageSize={15} />
      </Card>
    </div>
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
