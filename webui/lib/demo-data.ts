/**
 * DEMO DATA ONLY. Every name, number and account below is invented.
 * No real employee, salary or bank data from the ONIT database is used here.
 */

export type Company = {
  id: string;
  code: string;
  name: string;
  address: string;
  epfNo: string;
  etfNo: string;
  /** false -> Postings > Overtime shows the "set up overtime codes" empty state */
  hasOvertimeCodes: boolean;
  hasLoanCodes: boolean;
  payslipConfigured: boolean;
};

export const companies: Company[] = [
  { id: "c001", code: "001", name: "Lakeview Academy - Head Office", address: "12 Temple Road, Kandy", epfNo: "A/10001", etfNo: "E/20001", hasOvertimeCodes: true, hasLoanCodes: true, payslipConfigured: true },
  { id: "c002", code: "002", name: "Lakeview Academy - Primary Campus", address: "4 Garden Lane, Peradeniya", epfNo: "A/10002", etfNo: "E/20002", hasOvertimeCodes: false, hasLoanCodes: false, payslipConfigured: false },
  { id: "c003", code: "003", name: "Harbour Trading (Pvt) Ltd", address: "88 Marine Drive, Colombo 03", epfNo: "B/30311", etfNo: "E/40311", hasOvertimeCodes: true, hasLoanCodes: false, payslipConfigured: true },
  { id: "c004", code: "004", name: "Green Valley Tea Estates", address: "Hill Road, Nuwara Eliya", epfNo: "B/30412", etfNo: "E/40412", hasOvertimeCodes: true, hasLoanCodes: true, payslipConfigured: true },
  { id: "c005", code: "005", name: "Northern Clinic Services", address: "20 Main Street, Jaffna", epfNo: "C/50513", etfNo: "E/60513", hasOvertimeCodes: false, hasLoanCodes: true, payslipConfigured: true },
  { id: "c006", code: "006", name: "Southern Auto Parts", address: "5 Beach Road, Galle", epfNo: "C/50614", etfNo: "E/60614", hasOvertimeCodes: true, hasLoanCodes: true, payslipConfigured: false },
];

export type Bank = { id: string; code: string; name: string; branches: string };
export const initialBanks: Bank[] = [
  { id: "b1", code: "7010", name: "Bank of Ceylon", branches: "Kandy, Colombo Main, Galle" },
  { id: "b2", code: "7056", name: "Commercial Bank", branches: "Kandy City, Peradeniya, Colombo Fort" },
  { id: "b3", code: "7083", name: "Hatton National Bank", branches: "Kandy, Nuwara Eliya, Jaffna" },
  { id: "b4", code: "7278", name: "Sampath Bank", branches: "Kandy, Galle Fort" },
  { id: "b5", code: "7719", name: "National Savings Bank", branches: "Kandy, Colombo" },
  { id: "b6", code: "7135", name: "People's Bank", branches: "Kandy, Jaffna, Galle" },
];

export type Code = { id: string; code: string; name: string; type: "Earning" | "Deduction"; taxable: boolean; epf: boolean };
export const initialCodes: Code[] = [
  { id: "k1", code: "BASIC", name: "Basic salary", type: "Earning", taxable: true, epf: true },
  { id: "k2", code: "ALLOW", name: "Cost of living allowance", type: "Earning", taxable: true, epf: false },
  { id: "k3", code: "SPALL", name: "Special allowance", type: "Earning", taxable: true, epf: false },
  { id: "k4", code: "TRAVEL", name: "Travelling allowance", type: "Earning", taxable: false, epf: false },
  { id: "k5", code: "OT", name: "Overtime", type: "Earning", taxable: true, epf: false },
  { id: "k6", code: "ADVANCE", name: "Salary advance", type: "Deduction", taxable: false, epf: false },
  { id: "k7", code: "WELFARE", name: "Welfare society", type: "Deduction", taxable: false, epf: false },
  { id: "k8", code: "LOAN", name: "Loan recovery", type: "Deduction", taxable: false, epf: false },
];

export type Simple = { id: string; code: string; name: string };
export const initialDepartments: Simple[] = [
  { id: "d1", code: "ACAD", name: "Academic" },
  { id: "d2", code: "ADMIN", name: "Administration" },
  { id: "d3", code: "ACCTS", name: "Accounts" },
  { id: "d4", code: "SUPP", name: "Support Services" },
];
export const initialGrades: Simple[] = [
  { id: "g1", code: "G1", name: "Executive" },
  { id: "g2", code: "G2", name: "Senior" },
  { id: "g3", code: "G3", name: "Junior" },
  { id: "g4", code: "G4", name: "Trainee" },
];
export const initialCostCentres: Simple[] = [
  { id: "cc1", code: "CC10", name: "Teaching" },
  { id: "cc2", code: "CC20", name: "Operations" },
  { id: "cc3", code: "CC30", name: "Finance" },
];
export const designations = ["Teacher", "Senior Teacher", "Clerk", "Accountant", "Driver", "Office Assistant", "Principal", "Counsellor"];
export const categories = ["Permanent", "Contract", "Probation"];

export type Employee = {
  id: string;
  companyId: string;
  empNo: string;
  name: string;
  nic: string;
  phone: string;
  email: string;
  address: string;
  department: string;
  designation: string;
  grade: string;
  category: string;
  status: "Active" | "New" | "Resigned";
  joined: string;
  basic: number;
  allowance: number;
  bankId: string;
  branch: string;
  account: string;
  epfNo: string;
  taxDirection: "Primary" | "Secondary" | "Exempt";
};

// small deterministic PRNG so the demo data is the same on every load
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const first = ["Nimal", "Kamala", "Ruwan", "Sanduni", "Tharindu", "Dilani", "Kasun", "Ishara", "Pradeep", "Nadeesha", "Chamara", "Hiruni", "Lakmal", "Sewwandi", "Asanka", "Dinesh", "Malsha", "Rajitha", "Thilini", "Janaka", "Anusha", "Buddhika", "Piumi", "Sampath", "Menaka"];
const last = ["Perera", "Fernando", "Silva", "Jayasinghe", "Wickramasinghe", "Gunawardena", "Bandara", "Rathnayake", "Herath", "Karunaratne", "Senanayake", "Dissanayake", "Weerasinghe", "Amarasekara", "Liyanage"];

function makeEmployees(companyId: string, count: number, seed: number, startNo: number): Employee[] {
  const r = rng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const depts = initialDepartments.map((d) => d.name);
  const grades = initialGrades.map((g) => g.name);
  return Array.from({ length: count }, (_, i) => {
    const n = startNo + i;
    const basic = Math.round((18000 + r() * 90000) / 500) * 500;
    const bank = pick(initialBanks);
    const statusRoll = r();
    const year = 2012 + Math.floor(r() * 14);
    const month = String(1 + Math.floor(r() * 12)).padStart(2, "0");
    const nameLast = pick(last);
    const nameFirst = pick(first);
    return {
      id: `${companyId}-e${String(n).padStart(3, "0")}`,
      companyId,
      empNo: String(n).padStart(3, "0"),
      name: `${nameFirst} ${nameLast}`,
      nic: `${1970 + Math.floor(r() * 25)}${String(Math.floor(r() * 89999999) + 10000000)}V`,
      phone: `07${Math.floor(r() * 9)}${String(Math.floor(r() * 9999999)).padStart(7, "0")}`,
      email: `${nameFirst}.${nameLast}@example.test`.toLowerCase(),
      address: `${Math.floor(r() * 90) + 1}, Sample Road, Kandy`,
      department: pick(depts),
      designation: pick(designations),
      grade: pick(grades),
      category: pick(categories),
      status: statusRoll < 0.08 ? "Resigned" : statusRoll < 0.2 ? "New" : "Active",
      joined: `${year}-${month}-01`,
      basic,
      allowance: Math.round((basic * (0.1 + r() * 0.3)) / 500) * 500,
      bankId: bank.id,
      branch: bank.branches.split(", ")[0],
      account: String(Math.floor(r() * 8999999999) + 1000000000),
      epfNo: `${n * 37 + 1000}`,
      taxDirection: r() < 0.85 ? "Primary" : "Secondary",
    };
  });
}

export const initialEmployees: Employee[] = [
  ...makeEmployees("c001", 25, 11, 1),
  ...makeEmployees("c003", 8, 23, 1),
  ...makeEmployees("c004", 12, 37, 1),
];

/* ------------------------------ Reports -------------------------------- */

export type ReportKind = "listing" | "payslip" | "register" | "summary" | "bank" | "statutory" | "tax" | "letter";
export type ReportGroup = "Personal" | "Validation" | "Payroll" | "Payments" | "EPF & ETF" | "Tax";

export type Report = {
  id: string;
  name: string;
  group: ReportGroup;
  kind: ReportKind;
  description: string;
  /** filter requirements */
  requiresEmployee?: boolean;
  /** needs overtime / loan codes of the company; otherwise "no data" */
  needs?: "overtime" | "loans" | "payslip";
  /** report only has data in some situations: demo of the "no records" state */
  usuallyEmpty?: boolean;
};

export const reportGroups: ReportGroup[] = ["Personal", "Validation", "Payroll", "Payments", "EPF & ETF", "Tax"];

const R = (id: string, name: string, group: ReportGroup, description: string, extra: Partial<Report> = {}): Report => ({
  id,
  name,
  group,
  kind: "listing",
  description,
  ...extra,
});

export const reports: Report[] = [
  R("employee-listing", "Employee Listing", "Personal", "All employees with department, designation and join date.", {}),
  R("employee-bank-details", "Employee Bank Details", "Personal", "Bank, branch and account for each employee.", {}),
  R("gratuity-listing", "Employee Gratuity Listing", "Personal", "Gratuity liability by length of service.", {}),
  R("individual-pay", "Individual Pay Report", "Personal", "Pay history for one employee.", { requiresEmployee: true }),
  R("salary-particulars", "Salary Particulars", "Personal", "Salary breakdown for one employee.", { requiresEmployee: true }),
  R("increment-letter", "Salary Increment Letter", "Personal", "Letter to an employee about a salary increment.", { requiresEmployee: true, kind: "letter" }),
  R("overtime-listing", "Overtime Listing", "Validation", "Overtime hours and amounts for the period.", { needs: "overtime" }),
  R("nopay-listing", "Nopay Listing", "Validation", "Employees with no-pay days in the period.", { usuallyEmpty: true }),
  R("loan-schedule", "Loan Schedule", "Validation", "Active loans and instalments.", { needs: "loans" }),
  R("negative-salary", "Negative Salary Report", "Validation", "Employees whose deductions exceed earnings.", { usuallyEmpty: true }),
  R("less-than-40", "Less Than 40% Listing", "Validation", "Employees whose net pay is below 40% of gross.", { usuallyEmpty: true }),
  R("bank-salary-listing", "Bank Salary Listing", "Validation", "Net salary to be paid through banks.", {}),
  R("bank-salary-letter", "Bank Salary Letter To Bank", "Validation", "Covering letter for the bank salary transfer.", { kind: "letter" }),
  R("payroll-register", "Payroll Register", "Payroll", "Earnings, deductions and net pay for every employee.", {}),
  R("pay-slips", "Pay Slips", "Payroll", "One payslip per employee.", { kind: "payslip" }),
  R("department-summary", "Department Summary Report", "Payroll", "Payroll totals by department.", { kind: "summary" }),
  R("reconciliation", "Reconciliation Report", "Payroll", "Compares this month with last month.", { needs: "payslip", kind: "summary" }),
  R("company-summary", "Company Summary", "Payroll", "Whole-company payroll totals.", { kind: "summary" }),
  R("summary-reports", "Summary Reports", "Payroll", "Earnings and deductions summary by code.", { kind: "summary" }),
  R("signature-list", "Signature List", "Payments", "Cash payment sign-off sheet.", {}),
  R("stamp-summary", "Stamp Summary", "Payments", "Stamp duty on cash payments.", { kind: "summary" }),
  R("coin-analysis", "Coin Analysis", "Payments", "Notes and coins needed for cash payments.", { kind: "summary" }),
  R("bank-summary", "Bank Summary", "Payments", "Total per bank.", { kind: "bank" }),
  R("bank-letters", "Bank Letters", "Payments", "One letter per bank.", { kind: "letter" }),
  R("cash-bank-summary", "Cash/Bank Summary", "Payments", "Cash versus bank payments.", { kind: "summary" }),
  R("increment-details", "Employee Increment Details", "Payments", "Increments granted this year.", { usuallyEmpty: true }),
  R("epf-biannual", "EPF Bi-Annual Report", "EPF & ETF", "EPF contributions for six months.", { kind: "statutory" }),
  R("etf-monthly", "ETF Monthly Report", "EPF & ETF", "ETF contributions for the month.", { kind: "statutory" }),
  R("etf-biannual", "ETF Bi-Annual Report", "EPF & ETF", "ETF contributions for six months.", { kind: "statutory" }),
  R("epf-monthly", "EPF Monthly Report", "EPF & ETF", "EPF contributions for the month.", { kind: "statutory" }),
  R("epf-as-at", "EPF Contribution As At Date", "EPF & ETF", "Year-to-date EPF per employee.", { kind: "statutory" }),
  R("paye-part1", "Payee Tax Part1 Report", "Tax", "PAYE return, part 1.", { kind: "tax" }),
  R("paye-part2", "Payee Tax Part2 Report", "Tax", "PAYE return, part 2.", { kind: "tax" }),
  R("paye-schedule1", "Payee Tax Schedule1 Report", "Tax", "PAYE return, schedule 1.", { kind: "tax" }),
  R("t10", "T10 Report", "Tax", "Annual employer return (T10).", { kind: "tax" }),
  R("paye-monthly", "P.A.Y.E Monthly Listing", "Tax", "Tax deducted per employee this month.", { kind: "tax" }),
  R("paye-annual", "P.A.Y.E Annual Declaration (T9A)", "Tax", "Annual declaration per employee.", { kind: "tax" }),
  R("tax-bi-annual", "Tax List - Bi Annual", "Tax", "Tax deducted over six months.", { kind: "tax" }),
];

/* ------------------------------- Menu ---------------------------------- */

export const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
