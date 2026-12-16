export type Company = {
  id: string;
  code: string;
  name: string;
  address: string;
  epfNo: string;
  etfNo: string;
  hasOvertimeCodes: boolean;
  hasLoanCodes: boolean;
  payslipConfigured: boolean;
  stampDutyEnabled?: boolean;
  bankCode?: string;
  branchCode?: string;
  accountNo?: string;
  signatoryName?: string;
  signatoryDesignation?: string;
};

export type Bank = {
  id: string;
  code: string;
  name: string;
  branches: string;
};

export type Code = {
  id: string;
  code: string;
  name: string;
  type: "Earning" | "Deduction";
  taxable: boolean;
  epf: boolean;
  etf?: boolean;
};

export type Simple = {
  id: string;
  code: string;
  name: string;
};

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
  costCentre?: string;
  status: "Active" | "New" | "Resigned";
  joined: string;
  basic: number;
  allowance: number;
  bankId: string;
  branch: string;
  account: string;
  paymentMethod?: "Bank" | "Cash";
  epfNo: string;
  taxDirection: "Primary" | "Secondary" | "Exempt";
};

export type Period = { year: number; month: number }; // month 0-11

export type Loan = {
  id: string;
  companyId: string;
  empId: string;
  code: string;
  amount: number;
  instalments: number;
  recovered: number;
  start: string;
  paused?: boolean;
};

export type NoPay = {
  id: string;
  companyId: string;
  empId: string;
  days: number;
  periodKey: string;
};

export type Increment = {
  id: string;
  companyId: string;
  empId: string;
  oldBasic: number;
  newBasic: number;
  effective: string;
  applied?: boolean;
};

export type OvertimeEntry = {
  empId: string;
  normalHours: number;
  doubleHours: number;
};

export type StepId = "postings" | "process" | "reports" | "monthend";
export type PeriodState = { done: StepId[]; closed: boolean; processedAt?: string | null; closedAt?: string | null };

export type TaxSlab = {
  /** Monthly taxable band width in Rs., or null for unlimited top bracket */
  bandWidth: number | null;
  /** Percentage rate, e.g. 6 for 6% */
  rate: number;
};

export type StatutoryConfig = {
  id: string;
  effectiveFrom: string; // YYYY-MM-DD
  label: string;
  epfEmployeeRate: number; // e.g. 8
  epfEmployerRate: number; // e.g. 12
  etfEmployerRate: number; // e.g. 3
  monthlyTaxRelief: number; // e.g. 150000
  secondaryFlatTaxRate: number; // e.g. 18
  stampDutyAmount: number; // e.g. 25
  stampDutyThreshold: number; // e.g. 25000
  overtimeDivisorHours: number; // e.g. 200
  noPayDivisorDays: number; // e.g. 30
  slabs: TaxSlab[];
};

export type PayslipCalc = {
  empId: string;
  basic: number;
  allowance: number;
  extraEarnings: number;
  overtimeAmount: number;
  nopayDays: number;
  nopayDeduction: number;
  gross: number;
  epfBase: number;
  taxableGross: number;
  epfEmployee: number;
  epfCompany: number;
  etf: number;
  paye: number;
  stampDuty: number;
  loanRecovery: number;
  extraDeductions: number;
  deductions: number;
  net: number;
  lines: { code: string; label: string; type: "Earning" | "Deduction"; amount: number }[];
};

export type ManagedUser = {
  id: string;
  username: string;
  role: "Admin" | "Clerk" | "Viewer";
  active: boolean;
};

export type AuditLogEntry = {
  id: number;
  username: string;
  companyId: string | null;
  action: string;
  details: string;
  createdAt: string;
};

export type BootstrapPayload = {
  user: { username: string; role: string } | null;
  companies: Company[];
  employees: Employee[];
  banks: Bank[];
  codes: Code[];
  departments: Simple[];
  grades: Simple[];
  costCentres: Simple[];
  payslipOrder: string[];
  statutoryConfigs: StatutoryConfig[];
  postings: Record<string, Record<string, number>>;
  overtime: Record<string, Record<string, { n: number; d: number }>>;
  loans: Loan[];
  nopay: NoPay[];
  increments: Increment[];
  periodStates: Record<string, PeriodState>;
  processedPayslips: Record<string, Record<string, PayslipCalc>>;
  managedUsers: ManagedUser[];
  auditLogs: AuditLogEntry[];
};
