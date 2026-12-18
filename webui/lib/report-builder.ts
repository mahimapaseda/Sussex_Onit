import type { Bank, Company, Employee, Report } from "./demo-data";
import { calcPay, sum } from "./payroll-demo";
import type { Increment, Loan, NoPay } from "./store";
import type { PayslipCalc } from "./types";
import { money } from "./utils";

/**
 * Builds mock report output from the demo data. Layouts are simplified examples,
 * NOT the real ONIT report layouts or calculations.
 */

export type Cell = string | number;
export type Row = { cells: Cell[]; header?: string; total?: boolean };
export type Letter = { title: string; lines: string[] };

export type ReportOutput = {
  columns: string[];
  /** indexes of columns that hold money / numbers (right aligned) */
  numeric: number[];
  rows: Row[];
  letters?: Letter[];
  slips?: { emp: Employee; pay: ReturnType<typeof calcPay> }[];
};

export type Filters = {
  employeeId: string;
  department: string;
  grouping: "none" | "department" | "grade";
  sorting: "empNo" | "name" | "net";
};

export type YearLedgerBundle = {
  epfEtf: {
    empId: string;
    epfNo: string;
    epfEmployee: number[];
    epfCompany: number[];
    etf: number[];
    epfBase: number[];
  }[];
  tax: {
    empId: string;
    gross: number[];
    taxable: number[];
    tax: number[];
  }[];
};

export type IndividualMonthRow = {
  periodKey: string;
  label: string;
  pay: PayslipCalc;
};

export type PeriodTotals = {
  headcount: number;
  gross: number;
  epfEmployee: number;
  paye: number;
  net: number;
};

export type BuildInput = {
  report: Report;
  company: Company;
  periodLabel: string;
  employees: Employee[];
  banks: Bank[];
  nopay: NoPay[];
  loans: Loan[];
  increments: Increment[];
  overtimeHours?: Record<string, { n: number; d: number }>;
  calcForEmployee?: (e: Employee) => PayslipCalc;
  filters: Filters;
  /** YYYY-MM of the selected report period */
  periodKey?: string;
  /** ReadyPay year ledgers (YEPFETF / YTaxSnc) for annual reports */
  yearLedgers?: YearLedgerBundle | null;
  /** When true, use inp.employees as-is (already filtered to paid-that-month slip holders). */
  paidMonthRoster?: boolean;
  /** Real monthly slips for Individual Pay (no invented Jul–Dec rows). */
  individualMonths?: IndividualMonthRow[];
  /** Prior month totals for Reconciliation (no invented 97% previous). */
  previousPeriodTotals?: PeriodTotals | null;
};

/** Month indexes 0-11 for first half (Jan-Jun) or second half (Jul-Dec). */
function halfMonthIndexes(periodKey?: string): number[] {
  const month = periodKey ? Number(periodKey.slice(5, 7)) : 12;
  return month <= 6 ? [0, 1, 2, 3, 4, 5] : [6, 7, 8, 9, 10, 11];
}

function sumMonths(arr: number[] | undefined, idxs: number[]) {
  if (!arr) return 0;
  return idxs.reduce((s, i) => s + (arr[i] ?? 0), 0);
}

const noResigned = new Set(["employee-listing", "employee-bank-details", "gratuity-listing"]);

function yearsSince(joined: string) {
  return Math.max(0, Math.floor((Date.UTC(2026, 11, 1) - new Date(joined).getTime()) / (365.25 * 86400000)));
}

const isCash = (e: Employee, i: number) => (e.paymentMethod ? e.paymentMethod === "Cash" : i % 5 === 4);

export function buildReport(inp: BuildInput): ReportOutput {
  const { report, company, periodLabel, banks, filters } = inp;
  const payOf = inp.calcForEmployee ?? ((e: Employee) => calcPay(e));
  const bankName = (id: string) => banks.find((b) => b.id === id)?.name ?? "-";

  // Paid-month rosters already include whoever was paid (including later-resigned).
  // Listing reports keep resigned; other callers still drop current Resigned when inventing live pay.
  let emps = inp.paidMonthRoster
    ? [...inp.employees]
    : inp.employees.filter((e) => noResigned.has(report.id) || e.status !== "Resigned");
  if (filters.department !== "all") emps = emps.filter((e) => e.department === filters.department);
  if (filters.employeeId !== "all") emps = emps.filter((e) => e.id === filters.employeeId);

  const byId = (id: string) => inp.employees.find((e) => e.id === id);
  const perEmployee = (columns: string[], numeric: number[], cells: (e: Employee, i: number) => Cell[], totalCols: number[] = []): ReportOutput => {
    const sorted = [...emps].sort((a, b) =>
      filters.sorting === "name" ? a.name.localeCompare(b.name) : filters.sorting === "net" ? payOf(b).net - payOf(a).net : a.empNo.localeCompare(b.empNo),
    );
    const key = (e: Employee) => (filters.grouping === "department" ? e.department : filters.grouping === "grade" ? e.grade : "");
    if (filters.grouping !== "none") sorted.sort((a, b) => key(a).localeCompare(key(b)));
    const rows: Row[] = [];
    let last: string | null = null;
    sorted.forEach((e, i) => {
      if (filters.grouping !== "none" && key(e) !== last) {
        last = key(e);
        rows.push({ cells: [], header: `${filters.grouping === "department" ? "Department" : "Grade"}: ${last}` });
      }
      rows.push({ cells: cells(e, i) });
    });
    if (totalCols.length && sorted.length) {
      const body = rows.filter((r) => !r.header);
      rows.push({ total: true, cells: columns.map((_, c) => (c === 0 ? "Total" : totalCols.includes(c) ? money(sum(body.map((r) => Number(String(r.cells[c]).replace(/,/g, "")) || 0))) : "")) });
    }
    return { columns, numeric, rows };
  };

  const simple = (columns: string[], numeric: number[], data: Cell[][], total = false): ReportOutput => ({
    columns,
    numeric,
    rows: [...data.map((cells) => ({ cells })), ...(total && data.length ? [{ total: true, cells: columns.map((_, c) => (c === 0 ? "Total" : numeric.includes(c) ? money(sum(data.map((r) => Number(String(r[c]).replace(/,/g, "")) || 0))) : "")) }] : [])],
  });

  const pays = emps.map((e) => ({ e, p: payOf(e) }));
  const totalOf = (f: (p: ReturnType<typeof calcPay>) => number) => sum(pays.map((x) => f(x.p)));

  switch (report.id) {
    case "employee-listing":
      return perEmployee(["No.", "Name", "Department", "Designation", "Grade", "Joined"], [], (e) => [e.empNo, e.name, e.department, e.designation, e.grade, e.joined]);
    case "employee-bank-details":
      return perEmployee(["No.", "Name", "Bank", "Branch", "Account"], [], (e) => [e.empNo, e.name, bankName(e.bankId), e.branch, e.account]);
    case "gratuity-listing":
      return perEmployee(["No.", "Name", "Joined", "Years", "Gratuity (Rs.)"], [3, 4], (e) => {
        const y = yearsSince(e.joined);
        return [e.empNo, e.name, e.joined, y, money(y >= 5 ? Math.round((e.basic / 2) * y) : 0)];
      }, [4]);
    case "individual-pay": {
      const e = emps[0];
      if (!e) return simple(["Month"], [], []);
      const hist = inp.individualMonths ?? [];
      // Prefer stored year slips; otherwise one selected month only — never invent Jul–Dec.
      const rows = hist.length
        ? hist.map((m) => [m.label, money(m.pay.basic), money(m.pay.allowance), money(m.pay.gross), money(m.pay.epfEmployee), money(m.pay.paye), money(m.pay.net)] as Cell[])
        : (() => {
            const p = payOf(e);
            return [[periodLabel, money(p.basic), money(p.allowance), money(p.gross), money(p.epfEmployee), money(p.paye), money(p.net)] as Cell[]];
          })();
      return simple(["Month", "Basic", "Allowance", "Gross", "EPF (8%)", "PAYE", "Net"], [1, 2, 3, 4, 5, 6], rows);
    }
    case "salary-particulars": {
      const e = emps[0];
      if (!e) return simple(["Item"], [], []);
      const p = payOf(e);
      return simple(["Item", "Amount (Rs.)"], [1], [["Basic salary", money(p.basic)], ["Allowance", money(p.allowance)], ["Overtime & extra earnings", money(p.overtimeAmount + p.extraEarnings)], ["No-pay deduction", money(p.nopayDeduction)], ["Gross", money(p.gross)], ["EPF employee", money(p.epfEmployee)], ["APIT / PAYE", money(p.paye)], ["Loan & other deductions", money(p.loanRecovery + p.extraDeductions + p.stampDuty)], ["Net pay", money(p.net)], ["EPF employer", money(p.epfCompany)], ["ETF", money(p.etf)]]);
    }
    case "increment-letter": {
      const e = emps[0];
      const inc = e ? inp.increments.find((i) => i.empId === e.id) : undefined;
      if (!e) return { columns: [], numeric: [], rows: [], letters: [] };
      const newBasic = inc?.newBasic ?? Math.round((e.basic * 1.08) / 500) * 500;
      return {
        columns: [],
        numeric: [],
        rows: [],
        letters: [{ title: `Salary increment - ${e.name}`, lines: [`Dear ${e.name},`, `We are pleased to inform you that your basic salary will increase from Rs. ${money(e.basic)} to Rs. ${money(newBasic)}, effective ${inc?.effective ?? "01 January 2027"}.`, "Thank you for your service.", "", "Yours faithfully,", `Human Resources, ${company.name}`] }],
      };
    }
    case "overtime-listing": {
      const ot = inp.overtimeHours ?? {};
      const rows = pays
        .map(({ e, p }) => {
          const entry = ot[e.id];
          const hrs = (entry?.n ?? 0) + (entry?.d ?? 0);
          return { e, hrs, amt: p.overtimeAmount };
        })
        .filter((x) => x.hrs > 0 || x.amt > 0);
      return simple(["No.", "Name", "Hours", "Amount (Rs.)"], [2, 3], rows.map(({ e, hrs, amt }) => [e.empNo, e.name, hrs, money(amt)]), true);
    }
    case "nopay-listing": {
      // Prefer stored slip nopay figures when available; fall back to postings list.
      const fromSlips = pays
        .filter((x) => x.p.nopayDays > 0)
        .map(({ e, p }) => [e.empNo, e.name, p.nopayDays, money(p.nopayDeduction)] as Cell[]);
      if (fromSlips.length) return simple(["No.", "Name", "Days", "Deduction (Rs.)"], [2, 3], fromSlips, true);
      return simple(
        ["No.", "Name", "Days", "Deduction (Rs.)"],
        [2, 3],
        inp.nopay.flatMap((n) => {
          const e = byId(n.empId);
          return e && emps.includes(e)
            ? [[e.empNo, e.name, n.days, money(Math.round((e.basic / 30) * n.days))]]
            : [];
        }),
        true,
      );
    }
    case "loan-schedule":
      return simple(["No.", "Name", "Loan (Rs.)", "Instalment (Rs.)", "Paid", "Balance (Rs.)"], [2, 3, 5], inp.loans.flatMap((l) => { const e = byId(l.empId); return e && emps.includes(e) ? [[e.empNo, e.name, money(l.amount), money(l.amount / l.instalments), `${l.recovered}/${l.instalments}`, money(l.amount - (l.amount / l.instalments) * l.recovered)]] : []; }));
    case "negative-salary": {
      emps = emps.filter((e) => payOf(e).net < 0);
      return perEmployee(["No.", "Name", "Gross", "Deductions", "Net"], [2, 3, 4], (e) => { const p = payOf(e); return [e.empNo, e.name, money(p.gross), money(p.deductions), money(p.net)]; });
    }
    case "less-than-40": {
      emps = emps.filter((e) => payOf(e).net < payOf(e).gross * 0.4);
      return perEmployee(["No.", "Name", "Gross", "Net", "Net %"], [2, 3, 4], (e) => { const p = payOf(e); return [e.empNo, e.name, money(p.gross), money(p.net), `${Math.round((p.net / Math.max(1, p.gross)) * 100)}%`]; });
    }
    case "bank-salary-listing":
      return perEmployee(["No.", "Name", "Bank", "Account", "Net (Rs.)"], [4], (e) => [e.empNo, e.name, bankName(e.bankId), e.account, money(payOf(e).net)], [4]);
    case "payroll-register":
      return perEmployee(["No.", "Name", "Basic", "Allowance", "Gross", "EPF 8%", "PAYE", "Net"], [2, 3, 4, 5, 6, 7], (e) => { const p = payOf(e); return [e.empNo, e.name, money(p.basic), money(p.allowance + p.overtimeAmount + p.extraEarnings), money(p.gross), money(p.epfEmployee), money(p.paye), money(p.net)]; }, [2, 3, 4, 5, 6, 7]);
    case "pay-slips":
      return { columns: [], numeric: [], rows: [], slips: [...emps].sort((a, b) => a.empNo.localeCompare(b.empNo)).map((e) => ({ emp: e, pay: payOf(e) })) };
    case "department-summary": {
      const depts = [...new Set(emps.map((e) => e.department))].sort();
      return simple(["Department", "Employees", "Gross", "Deductions", "Net"], [1, 2, 3, 4], depts.map((d) => { const g = pays.filter((x) => x.e.department === d); return [d, g.length, money(sum(g.map((x) => x.p.gross))), money(sum(g.map((x) => x.p.deductions))), money(sum(g.map((x) => x.p.net)))]; }));
    }
    case "reconciliation": {
      const cur: PeriodTotals = {
        headcount: emps.length,
        gross: totalOf((p) => p.gross),
        epfEmployee: totalOf((p) => p.epfEmployee),
        paye: totalOf((p) => p.paye),
        net: totalOf((p) => p.net),
      };
      const prev = inp.previousPeriodTotals;
      const rows: [string, number | null, number][] = [
        ["Headcount", prev ? prev.headcount : null, cur.headcount],
        ["Gross pay", prev ? prev.gross : null, cur.gross],
        ["EPF (employee)", prev ? prev.epfEmployee : null, cur.epfEmployee],
        ["PAYE", prev ? prev.paye : null, cur.paye],
        ["Net pay", prev ? prev.net : null, cur.net],
      ];
      return simple(
        ["Item", "Previous month", periodLabel, "Change"],
        [1, 2, 3],
        rows.map(([n, p, v]) => [
          n,
          p == null ? "—" : n === "Headcount" ? p : money(p),
          n === "Headcount" ? v : money(v),
          p == null ? "—" : n === "Headcount" ? v - p : money(v - p),
        ]),
      );
    }
    case "company-summary":
      return simple(["Item", "Amount (Rs.)"], [1], [["Employees paid", emps.length], ["Total basic", money(totalOf((p) => p.basic))], ["Total allowances", money(totalOf((p) => p.allowance))], ["Gross pay", money(totalOf((p) => p.gross))], ["EPF employee", money(totalOf((p) => p.epfEmployee))], ["EPF employer", money(totalOf((p) => p.epfCompany))], ["ETF", money(totalOf((p) => p.etf))], ["PAYE", money(totalOf((p) => p.paye))], ["Net pay", money(totalOf((p) => p.net))]]);
    case "summary-reports":
      return simple(["Code", "Description", "Type", "Total (Rs.)"], [3], [["BASIC", "Basic salary", "Earning", money(totalOf((p) => p.basic))], ["ALLOW", "Cost of living allowance", "Earning", money(totalOf((p) => p.allowance))], ["EPF", "EPF employee", "Deduction", money(totalOf((p) => p.epfEmployee))], ["PAYE", "Income tax", "Deduction", money(totalOf((p) => p.paye))]]);
    case "signature-list":
      return perEmployee(["No.", "Name", "Net (Rs.)", "Signature"], [2], (e) => [e.empNo, e.name, money(payOf(e).net), "______________"]);
    case "stamp-summary": {
      const cash = pays.filter((x, i) => isCash(x.e, i));
      const over = cash.filter((x) => x.p.net > 25000);
      return simple(["Item", "Value"], [1], [["Cash payments", cash.length], ["Payments above Rs. 25,000", over.length], ["Stamp duty (Rs. 25 each)", money(over.length * 25)]]);
    }
    case "coin-analysis": {
      let left = Math.round(sum(pays.filter((x, i) => isCash(x.e, i)).map((x) => x.p.net)));
      const out: Cell[][] = [];
      for (const d of [5000, 1000, 500, 100, 50, 20, 10]) { out.push([`Rs. ${d}`, Math.floor(left / d)]); left %= d; }
      return simple(["Note / coin", "Count"], [1], out);
    }
    case "bank-summary": {
      const used = [...new Set(emps.map((e) => e.bankId))];
      return simple(["Bank", "Employees", "Net total (Rs.)"], [1, 2], used.map((id) => { const g = pays.filter((x) => x.e.bankId === id); return [bankName(id), g.length, money(sum(g.map((x) => x.p.net)))]; }), false);
    }
    case "bank-letters": {
      const used = [...new Set(emps.map((e) => e.bankId))];
      return { columns: [], numeric: [], rows: [], letters: used.map((id) => { const g = pays.filter((x) => x.e.bankId === id); return { title: bankName(id), lines: ["The Manager,", bankName(id), "", `Salary payments - ${periodLabel}`, `Please credit ${g.length} accounts with a total of Rs. ${money(sum(g.map((x) => x.p.net)))} as per the attached list.`, "", `For ${company.name}`] }; }) };
    }
    case "bank-salary-letter":
      return { columns: [], numeric: [], rows: [], letters: emps.length ? [{ title: "Bank salary letter", lines: ["The Manager,", "", `Salary transfer - ${periodLabel}`, `Please transfer Rs. ${money(totalOf((p) => p.net))} to ${emps.length} employee accounts.`, "", `For ${company.name}`] }] : [] };
    case "cash-bank-summary": {
      const cash = pays.filter((x, i) => isCash(x.e, i));
      const bank = pays.filter((x, i) => !isCash(x.e, i));
      return simple(["Method", "Employees", "Net total (Rs.)"], [1, 2], [["Cash", cash.length, money(sum(cash.map((x) => x.p.net)))], ["Bank transfer", bank.length, money(sum(bank.map((x) => x.p.net)))]]);
    }
    case "increment-details":
      return simple(["No.", "Name", "Old basic", "New basic", "Effective"], [2, 3], inp.increments.flatMap((i) => { const e = byId(i.empId); return e && emps.includes(e) ? [[e.empNo, e.name, money(i.oldBasic), money(i.newBasic), i.effective]] : []; }));
    case "etf-monthly": {
      return perEmployee(["No.", "Name", "EPF No.", "ETF 3% (Rs.)"], [3], (e) => [e.empNo, e.name, e.epfNo, money(payOf(e).etf)], [3]);
    }
    case "etf-biannual": {
      const idxs = halfMonthIndexes(inp.periodKey);
      const byEmp = new Map((inp.yearLedgers?.epfEtf ?? []).map((r) => [r.empId, r]));
      // Never invent half-year totals from a single month × 6.
      if (!byEmp.size) return simple(["No.", "Name", "EPF No.", "ETF 3% (Rs.)"], [3], []);
      const list = emps.filter((e) => byEmp.has(e.id));
      const rows = list.map((e) => {
        const led = byEmp.get(e.id)!;
        return [e.empNo, e.name, led.epfNo || e.epfNo, money(sumMonths(led.etf, idxs))] as Cell[];
      });
      return simple(["No.", "Name", "EPF No.", "ETF 3% (Rs.)"], [3], rows, true);
    }
    case "epf-monthly": {
      return perEmployee(["No.", "Name", "EPF No.", "Employee 8%", "Employer 12%", "Total 20%"], [3, 4, 5], (e) => {
        const p = payOf(e);
        return [e.empNo, e.name, e.epfNo, money(p.epfEmployee), money(p.epfCompany), money(p.epfEmployee + p.epfCompany)];
      }, [3, 4, 5]);
    }
    case "epf-biannual":
    case "epf-as-at": {
      const idxs = report.id === "epf-as-at"
        ? Array.from({ length: Math.max(1, Number(inp.periodKey?.slice(5, 7) || 12)) }, (_, i) => i)
        : halfMonthIndexes(inp.periodKey);
      const byEmp = new Map((inp.yearLedgers?.epfEtf ?? []).map((r) => [r.empId, r]));
      // Never invent YTD / half-year from one month × N.
      if (!byEmp.size) {
        return simple(["No.", "Name", "EPF No.", "Employee 8%", "Employer 12%", "Total 20%"], [3, 4, 5], []);
      }
      const list = emps.filter((e) => byEmp.has(e.id));
      const rows = list.map((e) => {
        const led = byEmp.get(e.id)!;
        const em = sumMonths(led.epfEmployee, idxs);
        const co = sumMonths(led.epfCompany, idxs);
        return [e.empNo, e.name, led.epfNo || e.epfNo, money(em), money(co), money(em + co)] as Cell[];
      });
      return simple(["No.", "Name", "EPF No.", "Employee 8%", "Employer 12%", "Total 20%"], [3, 4, 5], rows, true);
    }
    default: {
      if (report.id === "tax-bi-annual") {
        const idxs = halfMonthIndexes(inp.periodKey);
        const byEmp = new Map((inp.yearLedgers?.tax ?? []).map((r) => [r.empId, r]));
        if (!byEmp.size) return simple(["No.", "Name", "Gross", "Taxable", "PAYE (Rs.)"], [2, 3, 4], []);
        const list = emps.filter((e) => byEmp.has(e.id));
        const rows = list.map((e) => {
          const led = byEmp.get(e.id)!;
          return [
            e.empNo,
            e.name,
            money(sumMonths(led.gross, idxs)),
            money(sumMonths(led.taxable, idxs)),
            money(sumMonths(led.tax, idxs)),
          ] as Cell[];
        });
        return simple(["No.", "Name", "Gross", "Taxable", "PAYE (Rs.)"], [2, 3, 4], rows, true);
      }
      return perEmployee(["No.", "Name", "Gross", "Taxable", "PAYE (Rs.)"], [2, 3, 4], (e) => {
        const p = payOf(e);
        return [e.empNo, e.name, money(p.gross), money(p.taxableGross), money(p.paye)];
      }, [2, 3, 4]);
    }
  }
}

export function reportRecordCount(o: ReportOutput) {
  return o.slips ? o.slips.length : o.letters && o.letters.length && !o.rows.length ? o.letters.length : o.rows.filter((r) => !r.header && !r.total).length;
}
