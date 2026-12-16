"use client";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { Card, PageHeader } from "@/components/ui/misc";
import { Stepper } from "@/components/ui/stepper";
import { useToast } from "@/components/ui/toast";
import { categories, designations, type Employee } from "@/lib/demo-data";
import { calcPay } from "@/lib/payroll-demo";
import { useStore } from "@/lib/store";
import { money } from "@/lib/utils";
import { ArrowLeft, ArrowRight, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

const steps = [
  { id: "personal", label: "Personal" },
  { id: "employment", label: "Employment" },
  { id: "pay", label: "Pay" },
  { id: "bank", label: "Bank" },
  { id: "tax", label: "Tax and review" },
];

type Errors = Partial<Record<keyof Employee, string>>;

const stepFields: Record<string, (keyof Employee)[]> = {
  personal: ["name", "nic", "phone", "email"],
  employment: ["department", "designation", "grade", "joined"],
  pay: ["basic", "allowance"],
  bank: ["bankId", "account"],
  tax: ["epfNo"],
};

function validate(e: Employee): Errors {
  const er: Errors = {};
  if (!e.name.trim()) er.name = "Enter the employee's full name.";
  if (!/^(\d{9}[VvXx]|\d{12})$/.test(e.nic)) er.nic = "NIC must be 9 digits + V/X, or 12 digits.";
  if (e.phone && !/^0\d{9}$/.test(e.phone)) er.phone = "Phone must be 10 digits starting with 0, e.g. 0771234567.";
  if (e.email && !/^\S+@\S+\.\S+$/.test(e.email)) er.email = "Enter a valid e-mail address.";
  if (!e.department) er.department = "Choose a department.";
  if (!e.designation) er.designation = "Choose a designation.";
  if (!e.grade) er.grade = "Choose a grade.";
  if (!e.joined) er.joined = "Enter the date joined.";
  if (!(e.basic > 0)) er.basic = "Basic salary must be more than 0.";
  if (e.allowance < 0) er.allowance = "Allowance cannot be negative.";
  if (!e.bankId) er.bankId = "Choose a bank.";
  if (!/^\d{6,16}$/.test(e.account)) er.account = "Account number must be 6 to 16 digits.";
  if (!e.epfNo.trim()) er.epfNo = "Enter the EPF number.";
  return er;
}

export function EmployeeForm({ initial }: { initial?: Employee }) {
  const store = useStore();
  const { company, banks, departments, grades, saveEmployee, nextEmpNo } = store;
  const router = useRouter();
  const toast = useToast();

  const blank: Employee = useMemo(
    () => ({
      id: `${company.id}-e${nextEmpNo()}`,
      companyId: company.id,
      empNo: nextEmpNo(),
      name: "",
      nic: "",
      phone: "",
      email: "",
      address: "",
      department: "",
      designation: "",
      grade: "",
      category: categories[0],
      status: "New",
      joined: "",
      basic: 0,
      allowance: 0,
      bankId: "",
      branch: "",
      account: "",
      epfNo: "",
      taxDirection: "Primary",
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const original = initial ?? blank;
  const [data, setData] = useState<Employee>(original);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [leave, setLeave] = useState(false);
  const dirty = JSON.stringify(data) !== JSON.stringify(original);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  function set<K extends keyof Employee>(k: K, v: Employee[K]) {
    setData((d) => ({ ...d, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  }

  function validateStep(i: number) {
    const all = validate(data);
    const mine: Errors = {};
    for (const f of stepFields[steps[i].id]) if (all[f]) mine[f] = all[f];
    setErrors((e) => ({ ...e, ...mine }));
    return Object.keys(mine).length === 0;
  }

  const errorSteps = steps.filter((s) => stepFields[s.id].some((f) => errors[f])).map((s) => s.id);

  function next() {
    if (validateStep(step)) setStep((s) => Math.min(steps.length - 1, s + 1));
  }

  function save() {
    const all = validate(data);
    setErrors(all);
    const bad = steps.findIndex((s) => stepFields[s.id].some((f) => all[f]));
    if (bad >= 0) {
      setStep(bad);
      toast("Some fields need attention. The first step with a problem is open.", "error");
      return;
    }
    const bank = banks.find((b) => b.id === data.bankId);
    saveEmployee({ ...data, branch: data.branch || bank?.branches.split(", ")[0] || "" });
    toast(initial ? `${data.name} updated (demo, nothing saved to a database).` : `${data.name} added (demo, nothing saved to a database).`);
    router.push("/employees");
  }

  function cancel() {
    if (dirty) setLeave(true);
    else router.push("/employees");
  }

  const pay = calcPay(data);
  const bank = banks.find((b) => b.id === data.bankId);

  return (
    <>
      <PageHeader
        title={initial ? `Edit ${initial.name}` : "Add employee"}
        description={initial ? `Employee ${initial.empNo}` : `New employee number ${data.empNo}. Fields marked * are required.`}
        actions={
          <Button variant="ghost" onClick={cancel}>
            Cancel
          </Button>
        }
      />
      <Card className="mb-4 p-2">
        <Stepper
          steps={steps}
          current={step}
          errorSteps={errorSteps}
          onSelect={(i) => {
            if (i <= step || validateStep(step)) setStep(i);
          }}
        />
      </Card>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step === steps.length - 1) save();
          else next();
        }}
      >
        <Card className="p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-semibold">{steps[step].label}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {step === 0 && (
              <>
                <TextField label="Full name" required value={data.name} onChange={(e) => set("name", e.target.value)} error={errors.name} autoComplete="off" wrapperClassName="sm:col-span-2" />
                <TextField label="NIC" required value={data.nic} onChange={(e) => set("nic", e.target.value.toUpperCase())} error={errors.nic} hint="Old format 123456789V or new 12 digits." />
                <TextField label="Phone" inputMode="tel" value={data.phone} onChange={(e) => set("phone", e.target.value)} error={errors.phone} hint="Optional. Example 0771234567." />
                <TextField label="E-mail" type="email" value={data.email} onChange={(e) => set("email", e.target.value)} error={errors.email} wrapperClassName="sm:col-span-2" />
                <TextAreaField label="Address" value={data.address} onChange={(e) => set("address", e.target.value)} wrapperClassName="sm:col-span-2" />
              </>
            )}
            {step === 1 && (
              <>
                <TextField label="Employee number" value={data.empNo} readOnly disabled hint="Assigned automatically." />
                <TextField label="Date joined" type="date" required value={data.joined} onChange={(e) => set("joined", e.target.value)} error={errors.joined} />
                <SelectField label="Department" required value={data.department} onChange={(e) => set("department", e.target.value)} error={errors.department}>
                  <option value="">Choose...</option>
                  {departments.map((d) => (
                    <option key={d.id}>{d.name}</option>
                  ))}
                </SelectField>
                <SelectField label="Designation" required value={data.designation} onChange={(e) => set("designation", e.target.value)} error={errors.designation}>
                  <option value="">Choose...</option>
                  {designations.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </SelectField>
                <SelectField label="Grade" required value={data.grade} onChange={(e) => set("grade", e.target.value)} error={errors.grade}>
                  <option value="">Choose...</option>
                  {grades.map((g) => (
                    <option key={g.id}>{g.name}</option>
                  ))}
                </SelectField>
                <SelectField label="Category" value={data.category} onChange={(e) => set("category", e.target.value)}>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </SelectField>
                <SelectField label="Status" value={data.status} onChange={(e) => set("status", e.target.value as Employee["status"])}>
                  <option>New</option>
                  <option>Active</option>
                  <option>Resigned</option>
                </SelectField>
              </>
            )}
            {step === 2 && (
              <>
                <TextField label="Basic salary (Rs.)" required type="number" min={0} step={100} value={data.basic || ""} onChange={(e) => set("basic", Number(e.target.value))} error={errors.basic} />
                <TextField label="Allowance (Rs.)" type="number" min={0} step={100} value={data.allowance || ""} onChange={(e) => set("allowance", Number(e.target.value))} error={errors.allowance} />
                <div className="rounded-lg border border-line bg-surface-2 p-4 text-sm sm:col-span-2">
                  <p className="mb-2 font-medium">Preview (demo calculation)</p>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                    <div><dt className="text-muted">Gross</dt><dd className="tabular-nums">{money(pay.gross)}</dd></div>
                    <div><dt className="text-muted">EPF (8%)</dt><dd className="tabular-nums">{money(pay.epfEmployee)}</dd></div>
                    <div><dt className="text-muted">PAYE</dt><dd className="tabular-nums">{money(pay.paye)}</dd></div>
                    <div><dt className="text-muted">Net</dt><dd className="font-semibold tabular-nums">{money(pay.net)}</dd></div>
                  </dl>
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <SelectField
                  label="Bank"
                  required
                  value={data.bankId}
                  onChange={(e) => {
                    set("bankId", e.target.value);
                    set("branch", "");
                  }}
                  error={errors.bankId}
                >
                  <option value="">Choose...</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </SelectField>
                <SelectField label="Branch" value={data.branch} onChange={(e) => set("branch", e.target.value)} disabled={!bank}>
                  <option value="">{bank ? "Choose..." : "Choose a bank first"}</option>
                  {bank?.branches.split(", ").map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </SelectField>
                <TextField label="Account number" required inputMode="numeric" value={data.account} onChange={(e) => set("account", e.target.value.replace(/\D/g, ""))} error={errors.account} hint="Digits only." wrapperClassName="sm:col-span-2" />
              </>
            )}
            {step === 4 && (
              <>
                <TextField label="EPF number" required value={data.epfNo} onChange={(e) => set("epfNo", e.target.value)} error={errors.epfNo} />
                <SelectField label="Tax direction" value={data.taxDirection} onChange={(e) => set("taxDirection", e.target.value as Employee["taxDirection"])} hint="Primary employment uses the tax-free allowance.">
                  <option>Primary</option>
                  <option>Secondary</option>
                  <option>Exempt</option>
                </SelectField>
                <div className="rounded-lg border border-line p-4 text-sm sm:col-span-2">
                  <p className="mb-3 font-medium">Review</p>
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                    {[
                      ["Name", data.name || "-"],
                      ["NIC", data.nic || "-"],
                      ["Department", data.department || "-"],
                      ["Designation", data.designation || "-"],
                      ["Joined", data.joined || "-"],
                      ["Basic + allowance", money(data.basic + data.allowance)],
                      ["Bank", bank ? `${bank.name} ${data.branch}` : "-"],
                      ["Account", data.account || "-"],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 border-b border-line py-1">
                        <dt className="text-muted">{k}</dt>
                        <dd className="text-right font-medium">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </>
            )}
          </div>
        </Card>

        <div className="mt-4 flex flex-wrap justify-between gap-2">
          <Button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            <ArrowLeft aria-hidden className="size-4" /> Back
          </Button>
          {step < steps.length - 1 ? (
            <Button type="submit" variant="primary">
              Next <ArrowRight aria-hidden className="size-4" />
            </Button>
          ) : (
            <Button type="submit" variant="primary">
              <Save aria-hidden className="size-4" /> {initial ? "Save changes" : "Add employee"}
            </Button>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={leave}
        onClose={() => setLeave(false)}
        onConfirm={() => router.push("/employees")}
        title="Discard your changes?"
        description="You have unsaved changes. Leaving this page will lose them. The rest of the application stays open."
        confirmLabel="Discard and leave"
        danger
      />
    </>
  );
}
