"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { SelectField } from "@/components/ui/form";
import { Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { months, reports } from "@/lib/demo-data";
import {
  buildReport,
  reportRecordCount,
  type Filters,
  type IndividualMonthRow,
  type PeriodTotals,
  type ReportOutput,
  type YearLedgerBundle,
} from "@/lib/report-builder";
import { paidMonthEmployees } from "@/lib/paid-month";
import { useStore } from "@/lib/store";
import type { PayslipCalc } from "@/lib/types";
import { cn, downloadExcel, money } from "@/lib/utils";
import { ArrowLeft, ChevronLeft, ChevronRight, CircleAlert, Download, Eye, FileSearch, Printer, Settings2, Star } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

const YEAR_LEDGER_REPORTS = new Set(["epf-biannual", "epf-as-at", "etf-biannual", "tax-bi-annual"]);

const defaultFilters: Filters = { employeeId: "all", department: "all", grouping: "none", sorting: "empNo" };

function previousPeriodKey(periodKey: string): string {
  const [y, m] = periodKey.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function periodLabelFromKey(periodKey: string): string {
  const [y, m] = periodKey.split("-").map(Number);
  return `${months[m - 1]} ${y}`;
}

function totalsFromSlips(slips: Record<string, PayslipCalc>): PeriodTotals | null {
  const list = Object.values(slips);
  if (!list.length) return null;
  return {
    headcount: list.length,
    gross: list.reduce((s, p) => s + (p.gross || 0), 0),
    epfEmployee: list.reduce((s, p) => s + (p.epfEmployee || 0), 0),
    paye: list.reduce((s, p) => s + (p.paye || 0), 0),
    net: list.reduce((s, p) => s + (p.net || 0), 0),
  };
}

export default function ReportPage() {
  const { id } = useParams<{ id: string }>();
  const report = reports.find((r) => r.id === id);
  if (!report) {
    return (
      <EmptyState
        title="Report not found"
        description="This report does not exist."
        action={
          <Link href="/reports">
            <Button variant="primary">Back to reports</Button>
          </Link>
        }
      />
    );
  }
  return <ReportView report={report} />;
}

function ReportView({ report }: { report: (typeof reports)[number] }) {
  const store = useStore();
  const {
    company,
    companyEmployees,
    departments,
    banks,
    nopay,
    loans,
    increments,
    overtime,
    calcEmployeePay,
    loadPeriodHistory,
    processedPayslips,
    period,
    periodState,
    favourites,
    toggleFavourite,
  } = store;
  const toast = useToast();

  const [draft, setDraft] = useState<Filters>(defaultFilters);
  const [month, setMonth] = useState(period.month);
  const [year, setYear] = useState(period.year);
  const [applied, setApplied] = useState<{ f: Filters; label: string } | null>(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [yearLedgers, setYearLedgers] = useState<YearLedgerBundle | null>(null);
  const [individualMonths, setIndividualMonths] = useState<IndividualMonthRow[]>([]);
  const [previousPeriodTotals, setPreviousPeriodTotals] = useState<PeriodTotals | null>(null);

  const fav = favourites.includes(report.id);
  const active = companyEmployees.filter((e) => e.status !== "Resigned");
  const missing =
    report.needs === "overtime" && !company.hasOvertimeCodes
      ? { text: "Overtime codes are not set up for this company, so this report has nothing to show.", cta: "Set up overtime codes", href: "/setup/codes" }
      : report.needs === "loans" && !company.hasLoanCodes
        ? { text: "Loan codes are not set up for this company, so this report has nothing to show.", cta: "Set up loan codes", href: "/setup/codes" }
        : report.needs === "payslip" && !company.payslipConfigured
          ? { text: "The payslip layout is not configured for this company yet.", cta: "Open payslip order", href: "/setup/payslip-order" }
          : null;

  async function generate() {
    if (report.requiresEmployee && draft.employeeId === "all") {
      setError("Choose an employee first. This report is for one person.");
      setApplied(null);
      return;
    }
    setError("");
    setPage(0);
    const pk = `${year}-${String(month + 1).padStart(2, "0")}`;
    await loadPeriodHistory(company.id, pk);

    let nextLedgers: YearLedgerBundle | null = null;
    let nextIndividual: IndividualMonthRow[] = [];
    let nextPrevTotals: PeriodTotals | null = null;

    if (YEAR_LEDGER_REPORTS.has(report.id) || report.id === "individual-pay") {
      try {
        const empQ =
          report.id === "individual-pay" && draft.employeeId !== "all"
            ? `&empId=${encodeURIComponent(draft.employeeId)}`
            : "";
        const res = await fetch(
          `/api/history?companyId=${encodeURIComponent(company.id)}&periodKey=${encodeURIComponent(pk)}&taxYear=${encodeURIComponent(String(year))}${empQ}`,
          { cache: "no-store" },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            yearLedgers?: YearLedgerBundle;
            empYearPayslips?: { periodKey: string; pay: PayslipCalc }[];
          };
          nextLedgers = data.yearLedgers ?? null;
          if (data.empYearPayslips?.length) {
            nextIndividual = data.empYearPayslips.map((row) => ({
              periodKey: row.periodKey,
              label: periodLabelFromKey(row.periodKey),
              pay: row.pay,
            }));
          }
        }
      } catch {
        nextLedgers = null;
        nextIndividual = [];
      }
    }

    if (report.id === "reconciliation") {
      const prevPk = previousPeriodKey(pk);
      await loadPeriodHistory(company.id, prevPk);
      // State may not flush yet — fetch previous slips directly.
      try {
        const res = await fetch(
          `/api/history?companyId=${encodeURIComponent(company.id)}&periodKey=${encodeURIComponent(prevPk)}`,
          { cache: "no-store" },
        );
        if (res.ok) {
          const data = (await res.json()) as { payslips?: Record<string, PayslipCalc> };
          nextPrevTotals = totalsFromSlips(data.payslips ?? {});
        }
      } catch {
        nextPrevTotals = null;
      }
    }

    setYearLedgers(nextLedgers);
    setIndividualMonths(nextIndividual);
    setPreviousPeriodTotals(nextPrevTotals);
    setApplied({ f: { ...draft }, label: `${months[month]} ${year}` });
  }

  const selectedPeriodKey = `${year}-${String(month + 1).padStart(2, "0")}`;
  const shellPeriodKey = `${period.year}-${String(period.month + 1).padStart(2, "0")}`;
  const periodSlips = processedPayslips[`${company.id}|${selectedPeriodKey}`] ?? {};
  let { employees: reportEmployees, noPayrollHistory, paidMonthRoster } = paidMonthEmployees({
    reportId: report.id,
    companyEmployees,
    periodSlips,
    selectedPeriodKey,
    shellPeriodKey,
    periodClosed: selectedPeriodKey === shellPeriodKey ? periodState.closed : true,
  });
  // Annual EPF/ETF/tax must use ReadyPay year ledgers — never invent from Active × 6.
  if (YEAR_LEDGER_REPORTS.has(report.id)) {
    const ledgerIds = new Set([
      ...(yearLedgers?.epfEtf ?? []).map((r) => r.empId),
      ...(yearLedgers?.tax ?? []).map((r) => r.empId),
    ]);
    if (ledgerIds.size > 0) {
      reportEmployees = companyEmployees.filter((e) => ledgerIds.has(e.id));
      noPayrollHistory = false;
      paidMonthRoster = true;
    } else if (applied) {
      reportEmployees = [];
      noPayrollHistory = true;
      paidMonthRoster = true;
    }
  }
  const periodNopay = nopay.filter((n) => n.periodKey === selectedPeriodKey);
  const out: ReportOutput | null =
    applied && !missing && !noPayrollHistory
      ? buildReport({
          report,
          company,
          periodLabel: applied.label,
          employees: reportEmployees,
          banks,
          nopay: periodNopay,
          loans,
          increments,
          overtimeHours: overtime[`${company.id}|${selectedPeriodKey}`],
          calcForEmployee: (e) => calcEmployeePay(e, selectedPeriodKey),
          filters: applied.f,
          periodKey: selectedPeriodKey,
          yearLedgers: yearLedgers,
          paidMonthRoster,
          individualMonths,
          previousPeriodTotals,
        })
      : null;
  const count = out ? reportRecordCount(out) : 0;

  function exportExcel() {
    if (!out || !out.rows.length) return toast("Nothing to export for this layout. Use Print instead.", "error");
    downloadExcel(
      `${report.id}-${year}-${String(month + 1).padStart(2, "0")}.xlsx`,
      [out.columns, ...out.rows.filter((r) => !r.header).map((r) => r.cells)],
      { sheetName: report.name, numericColumns: out.numeric },
    );
    toast("Excel (.xlsx) downloaded.");
  }

  return (
    <>
      <div className="no-print mb-2">
        <Link href="/reports" className="inline-flex items-center gap-1 text-sm text-muted hover:text-brand">
          <ArrowLeft aria-hidden className="size-4" /> All reports
        </Link>
      </div>
      <PageHeader
        title={report.name}
        description={report.description}
        actions={
          <button
            type="button"
            aria-pressed={fav}
            onClick={() => toggleFavourite(report.id)}
            className="no-print inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm hover:bg-surface-2"
          >
            <Star aria-hidden className={cn("size-4", fav && "fill-current text-warn")} /> {fav ? "Favourite" : "Add to favourites"}
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="order-2 min-w-0 lg:order-1">
          <Preview
            report={report}
            out={out}
            applied={applied}
            count={count}
            missing={missing}
            noPayrollHistory={applied ? noPayrollHistory : false}
            page={page}
            setPage={setPage}
            companyId={company.id}
            periodKey={selectedPeriodKey}
            companyName={company.name}
            companyCode={company.code}
            noEmployees={companyEmployees.length === 0}
            onReset={() => {
              setDraft(defaultFilters);
              setApplied(null);
            }}
            onExport={exportExcel}
            hasError={!!error}
          />
        </div>

        <aside aria-label="Report filters" className="no-print order-1 lg:order-2">
          <Card className="p-5 lg:sticky lg:top-20">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
              <Settings2 aria-hidden className="size-4" /> Filters
            </h2>
            <p className="mb-4 text-xs text-muted">
              Like old ReadyPay: set filters, Preview report, then <strong>Print preview</strong> for the full document (To Screen) and Print.
            </p>
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void generate();
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="Month" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                  {months.map((m, i) => (
                    <option key={m} value={i}>
                      {m}
                    </option>
                  ))}
                </SelectField>
                <SelectField label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                  {Array.from({ length: 26 }, (_, i) => 2027 - i).map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                </SelectField>
              </div>
              <SelectField
                label="Employee"
                required={report.requiresEmployee}
                value={draft.employeeId}
                error={error || undefined}
                hint={report.requiresEmployee ? undefined : "All employees by default."}
                onChange={(e) => {
                  setDraft({ ...draft, employeeId: e.target.value });
                  setError("");
                }}
              >
                <option value="all">{report.requiresEmployee ? "Choose an employee..." : "All employees"}</option>
                {active.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.empNo} {e.name}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Department" value={draft.department} onChange={(e) => setDraft({ ...draft, department: e.target.value })}>
                <option value="all">All departments</option>
                {departments.map((d) => (
                  <option key={d.id}>{d.name}</option>
                ))}
              </SelectField>
              <SelectField label="Group by" value={draft.grouping} onChange={(e) => setDraft({ ...draft, grouping: e.target.value as Filters["grouping"] })}>
                <option value="none">No grouping</option>
                <option value="department">Department</option>
                <option value="grade">Grade</option>
              </SelectField>
              <SelectField label="Sort by" value={draft.sorting} onChange={(e) => setDraft({ ...draft, sorting: e.target.value as Filters["sorting"] })}>
                <option value="empNo">Employee number</option>
                <option value="name">Name</option>
                <option value="net">Net pay (high to low)</option>
              </SelectField>
              <Button type="submit" variant="primary" className="w-full">
                <FileSearch aria-hidden className="size-4" /> Preview report
              </Button>
              <button type="button" onClick={() => { setDraft(defaultFilters); setError(""); }} className="w-full text-center text-sm text-muted underline hover:text-brand">
                Reset filters
              </button>
            </form>
          </Card>
        </aside>
      </div>
    </>
  );
}

const PAGE = 15;

function ReportDocumentBody({
  report,
  out,
  slips,
  rows,
  dense,
}: {
  report: (typeof reports)[number];
  out: ReportOutput;
  slips?: NonNullable<ReportOutput["slips"]>;
  rows?: ReportOutput["rows"];
  dense?: boolean;
}) {
  const slipList = slips ?? out.slips;
  const rowList = rows ?? out.rows;

  return (
    <>
      {slipList && (
        <div className={cn("grid grid-cols-1 gap-4 p-5 sm:grid-cols-2", dense && "print:grid-cols-2")}>
          {slipList.map(({ emp, pay }, idx) => (
            <article
              key={emp.id}
              className={cn(
                "rounded-lg border border-line p-4 text-sm print-slip",
                dense && idx > 0 && idx % 4 === 0 && "print-page-break",
              )}
              aria-label={`Payslip for ${emp.name}`}
            >
              <header className="mb-3 border-b border-line pb-2">
                <p className="font-semibold">{emp.name}</p>
                <p className="text-muted">
                  No. {emp.empNo} — {emp.designation}
                  {emp.epfNo ? ` · EPF ${emp.epfNo}` : ""}
                </p>
                {emp.department ? <p className="text-muted">{emp.department}</p> : null}
              </header>
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
                <dt>Basic</dt>
                <dd className="text-right">{money(pay.basic)}</dd>
                <dt>Allowance</dt>
                <dd className="text-right">{money(pay.allowance)}</dd>
                {(pay.overtimeAmount || 0) > 0 && (
                  <>
                    <dt>Overtime</dt>
                    <dd className="text-right">{money(pay.overtimeAmount)}</dd>
                  </>
                )}
                <dt className="font-medium">Gross</dt>
                <dd className="text-right font-medium">{money(pay.gross)}</dd>
                <dt>EPF (8%)</dt>
                <dd className="text-right">-{money(pay.epfEmployee)}</dd>
                <dt>PAYE</dt>
                <dd className="text-right">-{money(pay.paye)}</dd>
                {(pay.loanRecovery || 0) + (pay.extraDeductions || 0) > 0 && (
                  <>
                    <dt>Other deductions</dt>
                    <dd className="text-right">-{money((pay.loanRecovery || 0) + (pay.extraDeductions || 0))}</dd>
                  </>
                )}
                <dt className="border-t border-line pt-1 font-semibold">Net pay</dt>
                <dd className="border-t border-line pt-1 text-right font-semibold">{money(pay.net)}</dd>
              </dl>
            </article>
          ))}
        </div>
      )}

      {out.letters && !out.slips && (
        <div className="space-y-4 p-5">
          {out.letters.map((l, i) => (
            <article
              key={l.title}
              className={cn("rounded-lg border border-line bg-surface-2 p-5 text-sm leading-relaxed print-sheet", i > 0 && "print-page-break")}
            >
              <h3 className="mb-3 font-semibold">{l.title}</h3>
              {l.lines.map((line, li) => (
                <p key={li} className={line === "" ? "h-3" : undefined}>
                  {line}
                </p>
              ))}
            </article>
          ))}
        </div>
      )}

      {out.columns.length > 0 && rowList && (
        <div className="overflow-x-auto" role="region" aria-label={`${report.name} table`} tabIndex={0}>
          <table className="w-full min-w-[36rem] border-collapse text-sm">
            <caption className="sr-only">{report.name}</caption>
            <thead>
              <tr className="border-b border-line bg-surface-2 text-left">
                {out.columns.map((c, i) => (
                  <th key={c} scope="col" className={cn("px-4 py-2.5 font-semibold", out.numeric.includes(i) && "text-right")}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rowList.map((r, ri) =>
                r.header ? (
                  <tr key={ri} className="bg-brand-soft">
                    <th scope="colgroup" colSpan={out.columns.length} className="px-4 py-2 text-left font-semibold text-brand-soft-fg">
                      {r.header}
                    </th>
                  </tr>
                ) : (
                  <tr key={ri} className={cn("border-b border-line last:border-0", r.total && "bg-surface-2 font-semibold")}>
                    {r.cells.map((c, ci) => (
                      <td key={ci} className={cn("whitespace-nowrap px-4 py-2", out.numeric.includes(ci) && "text-right tabular-nums")}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Preview({
  report,
  out,
  applied,
  count,
  missing,
  noPayrollHistory,
  page,
  setPage,
  companyId,
  periodKey,
  companyName,
  companyCode,
  noEmployees,
  onReset,
  onExport,
  hasError,
}: {
  report: (typeof reports)[number];
  out: ReportOutput | null;
  applied: { f: Filters; label: string } | null;
  count: number;
  missing: { text: string; cta: string; href: string } | null;
  noPayrollHistory: boolean;
  page: number;
  setPage: (n: number) => void;
  companyId: string;
  periodKey: string;
  companyName: string;
  companyCode: string;
  noEmployees: boolean;
  onReset: () => void;
  onExport: () => void;
  hasError: boolean;
}) {
  const [docPreview, setDocPreview] = useState(false);
  if (missing)
    return (
      <Card>
        <EmptyState
          icon={CircleAlert}
          title="Set up needed before this report"
          description={missing.text}
          action={
            <Link href={missing.href}>
              <Button variant="primary">{missing.cta}</Button>
            </Link>
          }
        />
      </Card>
    );
  if (noEmployees)
    return (
      <Card>
        <EmptyState icon={FileSearch} title="This company has no employees" description="Add employees first, then reports will have data." action={<Link href="/employees/new"><Button variant="primary">Add employee</Button></Link>} />
      </Card>
    );
  if (applied && noPayrollHistory)
    return (
      <Card>
        <EmptyState
          icon={CircleAlert}
          title={
            report.id === "epf-biannual" || report.id === "epf-as-at" || report.id === "etf-biannual" || report.id === "tax-bi-annual"
              ? "No year ledger history for this company/year"
              : "No payroll history for this company/month"
          }
          description={
            report.id === "epf-biannual" || report.id === "epf-as-at" || report.id === "etf-biannual" || report.id === "tax-bi-annual"
              ? `There is no ReadyPay year ledger (YEPFETF / YTax) for ${companyCode} / ${periodKey.slice(0, 4)} in the database. Sussex PMS will not invent half-year or YTD figures from today's Active staff. Import a newer Readypay.mdb if this year should exist.`
              : `There is no ReadyPay payroll (TRNSALA) for ${companyCode} / ${periodKey} in the database. The old system only listed employees paid that month — Sussex PMS will not invent figures from today's Active staff. Import a newer Readypay.mdb if this month should exist.`
          }
          action={<Button onClick={onReset}>Reset filters</Button>}
        />
      </Card>
    );
  if (!applied || !out)
    return (
      <Card>
        <EmptyState
          icon={FileSearch}
          title={hasError ? "One filter needs your attention" : "Choose filters, then preview"}
          description={hasError ? "Fix the highlighted filter on the right and preview again." : "Nothing runs until you press Preview report, so you always see what you are about to print."}
        />
      </Card>
    );
  if (count === 0)
    return (
      <Card>
        <EmptyState
          icon={FileSearch}
          title="No records for these filters"
          description="The report ran fine, but nothing matched. Try another month, all departments or all employees."
          action={<Button onClick={onReset}>Reset filters</Button>}
        />
      </Card>
    );

  const rowsPaged = out.rows.slice(page * PAGE, page * PAGE + PAGE);
  const pages = Math.max(1, Math.ceil(out.rows.length / PAGE));
  const slipPages = out.slips ? Math.max(1, Math.ceil(out.slips.length / 4)) : 1;
  const slipsPaged = out.slips ? out.slips.slice(page * 4, page * 4 + 4) : undefined;

  function doPrint() {
    window.print();
  }

  const docHeader = (
    <div className="border-b border-line px-5 py-4">
      <p className="text-sm text-muted">{companyName}</p>
      <h2 className="text-lg font-semibold">{report.name}</h2>
      <p className="text-sm text-muted">
        {applied.label} — {count} record{count === 1 ? "" : "s"} · Period {periodKey}
      </p>
      <p className="mt-1 text-xs text-muted">Company code {companyCode}</p>
    </div>
  );

  return (
    <>
      <Card className="print-doc">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="text-sm text-muted">{companyName}</p>
            <h2 className="text-lg font-semibold">{report.name}</h2>
            <p className="text-sm text-muted">
              {applied.label} - <span aria-live="polite">{count} record{count === 1 ? "" : "s"}</span>
            </p>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            {(report.id === "bank-salary-listing" || report.id === "bank-summary" || report.id === "bank-letters" || report.id === "bank-salary-letter") && (
              <a href={`/api/exports?type=slips&companyId=${companyId}&periodKey=${periodKey}`} download>
                <Button>
                  <Download aria-hidden className="size-4" /> SLIPS (.txt)
                </Button>
              </a>
            )}
            {report.id.startsWith("epf-") && (
              <a href={`/api/exports?type=epf&companyId=${companyId}&periodKey=${periodKey}`} download>
                <Button>
                  <Download aria-hidden className="size-4" /> EPF C-Form (.xlsx)
                </Button>
              </a>
            )}
            {report.id.startsWith("etf-") && (
              <a href={`/api/exports?type=etf&companyId=${companyId}&periodKey=${periodKey}`} download>
                <Button>
                  <Download aria-hidden className="size-4" /> ETF Return (.xlsx)
                </Button>
              </a>
            )}
            <Button variant="primary" onClick={() => setDocPreview(true)}>
              <Eye aria-hidden className="size-4" /> Print preview
            </Button>
            <Button onClick={doPrint}>
              <Printer aria-hidden className="size-4" /> Print
            </Button>
            <Button onClick={onExport}>
              <Download aria-hidden className="size-4" /> Export Excel
            </Button>
          </div>
        </div>

        {/* Screen: paginated browse (old "quick look") */}
        <div className="screen-only">
          <ReportDocumentBody
            report={report}
            out={out}
            slips={slipsPaged}
            rows={out.columns.length > 0 ? rowsPaged : undefined}
          />
          {((out.columns.length > 0 && pages > 1) || (out.slips && slipPages > 1)) && (
            <Pager page={page} pages={out.slips ? slipPages : pages} setPage={setPage} />
          )}
        </div>

        {/* Print: full document (all records), like Crystal To Printer */}
        <div className="print-only">
          {docHeader}
          <ReportDocumentBody report={report} out={out} dense />
          <p className="border-t border-line px-5 py-3 text-xs text-muted">
            Generated from local SQLite payroll data · {companyCode} · {periodKey}
          </p>
        </div>

        <p className="no-print border-t border-line px-5 py-3 text-xs text-muted">
          Screen shows pages for browsing. <strong>Print preview</strong> opens the full document (old To Screen).{" "}
          <strong>Print</strong> sends every record to the printer.
        </p>
      </Card>

      <Dialog
        open={docPreview}
        onClose={() => setDocPreview(false)}
        title="Print preview"
        description={`${report.name} · ${applied.label} · ${count} records — full document (like ReadyPay To Screen)`}
        className="no-print max-w-5xl"
        footer={
          <>
            <Button onClick={() => setDocPreview(false)}>Close</Button>
            <Button
              variant="primary"
              onClick={() => {
                doPrint();
              }}
            >
              <Printer aria-hidden className="size-4" /> Print
            </Button>
          </>
        }
      >
        <div className="print-doc rounded border border-line bg-white text-black">
          {docHeader}
          <ReportDocumentBody report={report} out={out} dense />
          <p className="border-t border-line px-5 py-3 text-xs text-muted">
            Full document preview · {companyCode} · {periodKey} · {count} records
          </p>
        </div>
      </Dialog>
    </>
  );
}

function Pager({ page, pages, setPage }: { page: number; pages: number; setPage: (n: number) => void }) {
  return (
    <div className="no-print flex items-center justify-between border-t border-line px-4 py-2.5 text-sm text-muted">
      <span>
        Page {page + 1} of {pages}
      </span>
      <div className="flex gap-1">
        <Button size="sm" variant="ghost" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}>
          <ChevronLeft aria-hidden className="size-4" />
        </Button>
        <Button size="sm" variant="ghost" aria-label="Next page" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
          <ChevronRight aria-hidden className="size-4" />
        </Button>
      </div>
    </div>
  );
}
