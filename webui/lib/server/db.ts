import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ensureSeeded } from "./seed";
import type {
  AuditLogEntry,
  Bank,
  BootstrapPayload,
  Code,
  Company,
  Employee,
  Increment,
  Loan,
  ManagedUser,
  NoPay,
  PayslipCalc,
  PeriodState,
  Simple,
  StatutoryConfig,
  StepId,
  TaxSlab,
} from "@/lib/types";

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Admin',
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  epf_no TEXT NOT NULL,
  etf_no TEXT NOT NULL,
  has_overtime_codes INTEGER NOT NULL DEFAULT 1,
  has_loan_codes INTEGER NOT NULL DEFAULT 1,
  payslip_configured INTEGER NOT NULL DEFAULT 1,
  stamp_duty_enabled INTEGER NOT NULL DEFAULT 1,
  bank_code TEXT NOT NULL DEFAULT '7010',
  branch_code TEXT NOT NULL DEFAULT '001',
  account_no TEXT NOT NULL DEFAULT '',
  signatory_name TEXT NOT NULL DEFAULT 'Director - Finance',
  signatory_designation TEXT NOT NULL DEFAULT 'Authorised Signatory'
);

CREATE TABLE IF NOT EXISTS banks (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  branches TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS pay_codes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('Earning', 'Deduction')),
  taxable INTEGER NOT NULL DEFAULT 0,
  epf_liable INTEGER NOT NULL DEFAULT 0,
  etf_liable INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS master_items (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('department', 'grade', 'cost_centre')),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  UNIQUE(kind, code)
);

CREATE TABLE IF NOT EXISTS payslip_order (
  position INTEGER PRIMARY KEY,
  label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS statutory_configs (
  id TEXT PRIMARY KEY,
  effective_from TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  epf_employee_rate REAL NOT NULL DEFAULT 8,
  epf_employer_rate REAL NOT NULL DEFAULT 12,
  etf_employer_rate REAL NOT NULL DEFAULT 3,
  monthly_tax_relief REAL NOT NULL DEFAULT 150000,
  secondary_flat_tax_rate REAL NOT NULL DEFAULT 18,
  stamp_duty_amount REAL NOT NULL DEFAULT 25,
  stamp_duty_threshold REAL NOT NULL DEFAULT 25000,
  overtime_divisor_hours REAL NOT NULL DEFAULT 200,
  nopay_divisor_days REAL NOT NULL DEFAULT 30,
  slabs_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS employees (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  emp_no TEXT NOT NULL,
  name TEXT NOT NULL,
  nic TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL,
  designation TEXT NOT NULL,
  grade TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Permanent',
  cost_centre TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('Active', 'New', 'Resigned')),
  joined TEXT NOT NULL,
  basic REAL NOT NULL DEFAULT 0,
  allowance REAL NOT NULL DEFAULT 0,
  bank_id TEXT NOT NULL DEFAULT '',
  branch TEXT NOT NULL DEFAULT '',
  account TEXT NOT NULL DEFAULT '',
  payment_method TEXT NOT NULL DEFAULT 'Bank' CHECK (payment_method IN ('Bank', 'Cash')),
  epf_no TEXT NOT NULL,
  tax_direction TEXT NOT NULL DEFAULT 'Primary' CHECK (tax_direction IN ('Primary', 'Secondary', 'Exempt')),
  UNIQUE(company_id, emp_no)
);

CREATE TABLE IF NOT EXISTS period_postings (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  code TEXT NOT NULL,
  emp_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  amount REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, period_key, code, emp_id)
);

CREATE TABLE IF NOT EXISTS overtime_postings (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  emp_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  normal_hours REAL NOT NULL DEFAULT 0,
  double_hours REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, period_key, emp_id)
);

CREATE TABLE IF NOT EXISTS nopay_postings (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  emp_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  days REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS loans (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  emp_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  code TEXT NOT NULL DEFAULT 'LOAN',
  amount REAL NOT NULL,
  instalments INTEGER NOT NULL,
  recovered INTEGER NOT NULL DEFAULT 0,
  start_month TEXT NOT NULL,
  paused INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS increments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  emp_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  old_basic REAL NOT NULL,
  new_basic REAL NOT NULL,
  effective TEXT NOT NULL,
  applied INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payroll_periods (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  done_steps_json TEXT NOT NULL DEFAULT '[]',
  closed INTEGER NOT NULL DEFAULT 0,
  processed_at TEXT,
  closed_at TEXT,
  PRIMARY KEY (company_id, period_key)
);

CREATE TABLE IF NOT EXISTS processed_payslips (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  emp_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  payload_json TEXT NOT NULL,
  calculated_at TEXT NOT NULL,
  PRIMARY KEY (company_id, period_key, emp_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  company_id TEXT,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_employees_company ON employees(company_id);
CREATE INDEX IF NOT EXISTS idx_nopay_company_period ON nopay_postings(company_id, period_key);
CREATE INDEX IF NOT EXISTS idx_loans_company ON loans(company_id);
CREATE INDEX IF NOT EXISTS idx_payslips_company_period ON processed_payslips(company_id, period_key);

CREATE TABLE IF NOT EXISTS historical_epf_etf (
  company_id TEXT NOT NULL,
  tax_year TEXT NOT NULL,
  emp_id TEXT NOT NULL,
  epf_no TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL,
  PRIMARY KEY (company_id, tax_year, emp_id)
);

CREATE TABLE IF NOT EXISTS historical_tax (
  company_id TEXT NOT NULL,
  tax_year TEXT NOT NULL,
  emp_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  PRIMARY KEY (company_id, tax_year, emp_id)
);
`;

declare global {
  var __onitSqliteDb: DatabaseSync | undefined;
}

export function getDbPath(): string {
  if (process.env.PAYROLL_DB_PATH) return path.resolve(process.env.PAYROLL_DB_PATH);
  return path.join(process.cwd(), "data", "payroll.db");
}

export function getDb(): DatabaseSync {
  if (globalThis.__onitSqliteDb) return globalThis.__onitSqliteDb;
  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA_SQL);
  ensureSeeded(db);
  globalThis.__onitSqliteDb = db;
  return db;
}

export function writeAudit(username: string, companyId: string | null, action: string, details: string): void {
  const db = getDb();
  db.prepare(
    "INSERT INTO audit_logs (username, company_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(username || "SYSTEM", companyId, action, details, new Date().toISOString());
}

export function createDatabaseBackup(username = "SYSTEM"): { filename: string; fullPath: string; sizeBytes: number } {
  const db = getDb();
  const dbPath = getDbPath();
  const backupDir = path.join(path.dirname(dbPath), "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `payroll-backup-${stamp}.db`;
  const fullPath = path.join(backupDir, filename);
  const escaped = fullPath.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);
  const sizeBytes = fs.statSync(fullPath).size;
  writeAudit(username, null, "BACKUP_DATABASE", `Created SQLite snapshot ${filename} (${sizeBytes} bytes)`);
  return { filename, fullPath, sizeBytes };
}

export function getBootstrapData(user: { username: string; role: string } | null): BootstrapPayload {
  const db = getDb();

  const companies: Company[] = db
    .prepare("SELECT * FROM companies ORDER BY code ASC")
    .all()
    .map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      address: String(r.address),
      epfNo: String(r.epf_no),
      etfNo: String(r.etf_no),
      hasOvertimeCodes: Boolean(r.has_overtime_codes),
      hasLoanCodes: Boolean(r.has_loan_codes),
      payslipConfigured: Boolean(r.payslip_configured),
      stampDutyEnabled: Boolean(r.stamp_duty_enabled),
      bankCode: String(r.bank_code ?? "7010"),
      branchCode: String(r.branch_code ?? "001"),
      accountNo: String(r.account_no ?? ""),
      signatoryName: String(r.signatory_name ?? "Director - Finance"),
      signatoryDesignation: String(r.signatory_designation ?? "Authorised Signatory"),
    }));

  const employees: Employee[] = db
    .prepare("SELECT * FROM employees ORDER BY company_id ASC, emp_no ASC")
    .all()
    .map((r) => ({
      id: String(r.id),
      companyId: String(r.company_id),
      empNo: String(r.emp_no),
      name: String(r.name),
      nic: String(r.nic),
      phone: String(r.phone ?? ""),
      email: String(r.email ?? ""),
      address: String(r.address ?? ""),
      department: String(r.department),
      designation: String(r.designation),
      grade: String(r.grade),
      category: String(r.category ?? "Permanent"),
      costCentre: String(r.cost_centre ?? ""),
      status: r.status as Employee["status"],
      joined: String(r.joined),
      basic: Number(r.basic),
      allowance: Number(r.allowance),
      bankId: String(r.bank_id ?? ""),
      branch: String(r.branch ?? ""),
      account: String(r.account ?? ""),
      paymentMethod: (r.payment_method as Employee["paymentMethod"]) ?? "Bank",
      epfNo: String(r.epf_no),
      taxDirection: (r.tax_direction as Employee["taxDirection"]) ?? "Primary",
    }));

  const banks: Bank[] = db
    .prepare("SELECT * FROM banks ORDER BY code ASC")
    .all()
    .map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      branches: String(r.branches ?? ""),
    }));

  const codes: Code[] = db
    .prepare("SELECT * FROM pay_codes ORDER BY sort_order ASC, code ASC")
    .all()
    .map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      type: r.type as Code["type"],
      taxable: Boolean(r.taxable),
      epf: Boolean(r.epf_liable),
      etf: Boolean(r.etf_liable),
    }));

  const masterRows = db.prepare("SELECT * FROM master_items ORDER BY code ASC").all();
  const toSimple = (kind: string): Simple[] =>
    masterRows
      .filter((r) => r.kind === kind)
      .map((r) => ({ id: String(r.id), code: String(r.code), name: String(r.name) }));

  const departments = toSimple("department");
  const grades = toSimple("grade");
  const costCentres = toSimple("cost_centre");

  const payslipOrder = db
    .prepare("SELECT label FROM payslip_order ORDER BY position ASC")
    .all()
    .map((r) => String(r.label));

  const statutoryConfigs: StatutoryConfig[] = db
    .prepare("SELECT * FROM statutory_configs ORDER BY effective_from DESC")
    .all()
    .map((r) => ({
      id: String(r.id),
      effectiveFrom: String(r.effective_from),
      label: String(r.label),
      epfEmployeeRate: Number(r.epf_employee_rate),
      epfEmployerRate: Number(r.epf_employer_rate),
      etfEmployerRate: Number(r.etf_employer_rate),
      monthlyTaxRelief: Number(r.monthly_tax_relief),
      secondaryFlatTaxRate: Number(r.secondary_flat_tax_rate),
      stampDutyAmount: Number(r.stamp_duty_amount),
      stampDutyThreshold: Number(r.stamp_duty_threshold),
      overtimeDivisorHours: Number(r.overtime_divisor_hours),
      noPayDivisorDays: Number(r.nopay_divisor_days),
      slabs: JSON.parse(String(r.slabs_json)) as TaxSlab[],
    }));

  const postings: Record<string, Record<string, number>> = {};
  for (const r of db.prepare("SELECT * FROM period_postings").all()) {
    const key = `${r.company_id}|${r.period_key}|${r.code}`;
    if (!postings[key]) postings[key] = {};
    postings[key][String(r.emp_id)] = Number(r.amount);
  }

  const overtime: Record<string, Record<string, { n: number; d: number }>> = {};
  for (const r of db.prepare("SELECT * FROM overtime_postings").all()) {
    const key = `${r.company_id}|${r.period_key}`;
    if (!overtime[key]) overtime[key] = {};
    overtime[key][String(r.emp_id)] = {
      n: Number(r.normal_hours),
      d: Number(r.double_hours),
    };
  }

  const loans: Loan[] = db
    .prepare("SELECT * FROM loans ORDER BY start_month DESC, id DESC")
    .all()
    .map((r) => ({
      id: String(r.id),
      companyId: String(r.company_id),
      empId: String(r.emp_id),
      code: String(r.code),
      amount: Number(r.amount),
      instalments: Number(r.instalments),
      recovered: Number(r.recovered),
      start: String(r.start_month),
      paused: Boolean(r.paused),
    }));

  const nopay: NoPay[] = db
    .prepare("SELECT * FROM nopay_postings WHERE period_key >= '2024-01' ORDER BY id DESC")
    .all()
    .map((r) => ({
      id: String(r.id),
      companyId: String(r.company_id),
      empId: String(r.emp_id),
      days: Number(r.days),
      periodKey: String(r.period_key),
    }));

  const increments: Increment[] = db
    .prepare("SELECT * FROM increments ORDER BY effective DESC, id DESC")
    .all()
    .map((r) => ({
      id: String(r.id),
      companyId: String(r.company_id),
      empId: String(r.emp_id),
      oldBasic: Number(r.old_basic),
      newBasic: Number(r.new_basic),
      effective: String(r.effective),
      applied: Boolean(r.applied),
    }));

  const periodStates: Record<string, PeriodState> = {};
  for (const r of db.prepare("SELECT * FROM payroll_periods").all()) {
    const key = `${r.company_id}|${r.period_key}`;
    periodStates[key] = {
      done: JSON.parse(String(r.done_steps_json)) as StepId[],
      closed: Boolean(r.closed),
      processedAt: r.processed_at ? String(r.processed_at) : null,
      closedAt: r.closed_at ? String(r.closed_at) : null,
    };
  }

  const processedPayslips: Record<string, Record<string, PayslipCalc>> = {};
  for (const r of db.prepare("SELECT * FROM processed_payslips WHERE period_key >= '2024-01'").all()) {
    const key = `${r.company_id}|${r.period_key}`;
    if (!processedPayslips[key]) processedPayslips[key] = {};
    processedPayslips[key][String(r.emp_id)] = JSON.parse(String(r.payload_json)) as PayslipCalc;
  }

  const managedUsers: ManagedUser[] = db
    .prepare("SELECT id, username, role, active FROM users ORDER BY username ASC")
    .all()
    .map((r) => ({
      id: String(r.id),
      username: String(r.username),
      role: (r.role as ManagedUser["role"]) ?? "Admin",
      active: Boolean(r.active),
    }));

  const auditLogs: AuditLogEntry[] = db
    .prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100")
    .all()
    .map((r) => ({
      id: Number(r.id),
      username: String(r.username),
      companyId: r.company_id ? String(r.company_id) : null,
      action: String(r.action),
      details: String(r.details),
      createdAt: String(r.created_at),
    }));

  return {
    user,
    companies,
    employees,
    banks,
    codes,
    departments,
    grades,
    costCentres,
    payslipOrder,
    statutoryConfigs,
    postings,
    overtime,
    loans,
    nopay,
    increments,
    periodStates,
    processedPayslips,
    managedUsers,
    auditLogs,
  };
}

export function getPeriodHistory(companyId: string, periodKey: string): {
  payslips: Record<string, PayslipCalc>;
  nopay: NoPay[];
} {
  const db = getDb();
  const payslips: Record<string, PayslipCalc> = {};
  for (const r of db
    .prepare("SELECT emp_id, payload_json FROM processed_payslips WHERE company_id = ? AND period_key = ?")
    .all(companyId, periodKey)) {
    payslips[String(r.emp_id)] = JSON.parse(String(r.payload_json)) as PayslipCalc;
  }
  const nopay: NoPay[] = db
    .prepare("SELECT * FROM nopay_postings WHERE company_id = ? AND period_key = ?")
    .all(companyId, periodKey)
    .map((r) => ({
      id: String(r.id),
      companyId: String(r.company_id),
      empId: String(r.emp_id),
      days: Number(r.days),
      periodKey: String(r.period_key),
    }));
  return { payslips, nopay };
}

export type YearEpfEtfLedger = {
  empId: string;
  epfNo: string;
  /** months 1-12 employee EPF */
  epfEmployee: number[];
  /** months 1-12 employer EPF */
  epfCompany: number[];
  /** months 1-12 ETF */
  etf: number[];
  /** months 1-12 EPF contribution base */
  epfBase: number[];
};

export type YearTaxLedger = {
  empId: string;
  gross: number[];
  taxable: number[];
  tax: number[];
};

function monthSeries(payload: Record<string, unknown>, prefix: string): number[] {
  return Array.from({ length: 12 }, (_, i) => {
    const v = payload[`${prefix}${i + 1}`];
    const n = typeof v === "number" ? v : Number(v ?? 0);
    return Number.isFinite(n) ? n : 0;
  });
}

/** Stored slips for one employee across a calendar year (ReadyPay history). */
export function getEmployeeYearPayslips(
  companyId: string,
  empId: string,
  year: string,
): { periodKey: string; pay: PayslipCalc }[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT period_key, payload_json FROM processed_payslips
       WHERE company_id = ? AND emp_id = ? AND period_key LIKE ?
       ORDER BY period_key`,
    )
    .all(companyId, empId, `${year}-%`)
    .map((r) => ({
      periodKey: String(r.period_key),
      pay: JSON.parse(String(r.payload_json)) as PayslipCalc,
    }));
}

export function getYearLedgers(
  companyId: string,
  taxYear: string,
): { epfEtf: YearEpfEtfLedger[]; tax: YearTaxLedger[] } {
  const db = getDb();
  const epfEtf: YearEpfEtfLedger[] = db
    .prepare("SELECT emp_id, epf_no, payload_json FROM historical_epf_etf WHERE company_id = ? AND tax_year = ?")
    .all(companyId, taxYear)
    .map((r) => {
      const payload = JSON.parse(String(r.payload_json)) as Record<string, unknown>;
      return {
        empId: String(r.emp_id),
        epfNo: String(r.epf_no || payload.EPFNO || ""),
        epfEmployee: monthSeries(payload, "EPFE"),
        epfCompany: monthSeries(payload, "EPFC"),
        etf: monthSeries(payload, "ETF"),
        epfBase: monthSeries(payload, "EPFTOT"),
      };
    });
  const tax: YearTaxLedger[] = db
    .prepare("SELECT emp_id, payload_json FROM historical_tax WHERE company_id = ? AND tax_year = ?")
    .all(companyId, taxYear)
    .map((r) => {
      const payload = JSON.parse(String(r.payload_json)) as Record<string, unknown>;
      return {
        empId: String(r.emp_id),
        gross: monthSeries(payload, "Gross"),
        taxable: monthSeries(payload, "Taxable"),
        tax: monthSeries(payload, "Tax"),
      };
    });
  return { epfEtf, tax };
}
