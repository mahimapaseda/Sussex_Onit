import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  initialBanks,
  initialCodes,
  initialCostCentres,
  initialDepartments,
  initialEmployees,
  initialGrades,
} from "@/lib/demo-data";
import type { Company, StatutoryConfig } from "@/lib/types";

export function hashPassword(password: string, salt = randomBytes(16).toString("hex")): string {
  const derived = scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const derived = scryptSync(password, salt, 32);
  const keyBuf = Buffer.from(key, "hex");
  if (derived.length !== keyBuf.length) return false;
  return timingSafeEqual(derived, keyBuf);
}

const CAMPUS_LOCATIONS: [string, string, string][] = [
  ["001", "Sussex College - Kandy Campus", "12 Temple Road, Kandy"],
  ["002", "Sussex College - Primary Campus", "4 Garden Lane, Peradeniya"],
  ["003", "Sussex College - Colombo Central", "88 Marine Drive, Colombo 03"],
  ["004", "Sussex College - Nuwara Eliya", "UDA Pussellawa Road, Nuwara Eliya"],
  ["005", "Sussex College - Northern Campus", "20 Main Street, Jaffna"],
  ["006", "Sussex College - Galle Campus", "5 Beach Road, Galle"],
  ["007", "Sussex College - Nugegoda", "43 Walawuwatta Road, Nugegoda"],
  ["008", "Sussex College - Kiribathgoda", "Makola Road, Kiribathgoda"],
  ["009", "Sussex College - Malabe", "New Kandy Road, Malabe"],
  ["010", "Sussex College - Negombo", "Colombo Road, Negombo"],
  ["011", "Sussex College - Kurunegala", "Puttalam Road, Kurunegala"],
  ["012", "Tax & Financial Consultants (Pvt) Ltd", "147 Dharmapala Mawatha, Colombo 07"],
  ["013", "Profit Sharing Investment Corp. Ltd", "153 1/1 Dharmapala Mawatha, Colombo 07"],
  ["014", "Academy of Language Studies", "153 1/1 Dharmapala Mawatha, Colombo 07"],
  ["015", "Sussex College - Ratnapura", "Colombo Road, Ratnapura"],
  ["016", "Sussex College - Gampaha", "Yakkala Road, Gampaha"],
  ["017", "Sussex College - Kalutara", "Galle Road, Kalutara North"],
  ["018", "Sussex College - Panadura", "Old Road, Panadura"],
  ["019", "Sussex College - Wattala", "Negombo Road, Wattala"],
  ["020", "Sussex College - Moratuwa", "Galle Road, Moratuwa"],
  ["021", "Sussex College - Homagama", "High Level Road, Homagama"],
  ["022", "Sussex College - Maharagama", "Dehiwala Road, Maharagama"],
  ["023", "Sussex Educational Publishers (Pvt) Ltd", "153 1/1 Dharmapala Mawatha, Colombo 07"],
  ["024", "Sussex Educational Services - Corporate", "252 Galle Road, Colombo 03"],
  ["025", "HR & Administration Division", "153 1/1 Dharmapala Mawatha, Colombo 07"],
  ["026", "Printing & Publications Unit", "153 1/1 Dharmapala Mawatha, Colombo 07"],
  ["027", "Sussex College - Wennappuwa", "Chilaw Road, Wennappuwa"],
  ["028", "Sussex College - Kegalle", "157 Hettimulla Road, Kegalle"],
  ["029", "Sussex College - Bandarawela", "Welimada Road, Bandarawela"],
  ["030", "Sussex College - Badulla", "17 Behind Uva College, Badulla"],
  ["031", "Sussex College - Horana", "Ratnapura Road, Horana"],
  ["032", "Sussex College - Matara", "Walgama North, Matara"],
  ["033", "Sussex College - Ambalangoda", "473 Alpitiya Road, Ambalangoda"],
  ["034", "Sussex Educational Services - Hill Country", "Hawa Eliya, Nuwara Eliya"],
  ["035", "Sussex College - Anuradhapura", "Maithripala Senanayake Mawatha, Anuradhapura"],
  ["036", "Sussex College - Polonnaruwa", "Kaduruwela Road, Polonnaruwa"],
  ["037", "Sussex College - Kuliyapitiya", "Hettipola Road, Kuliyapitiya"],
  ["038", "Sussex College - Chilaw", "Puttalam Road, Chilaw"],
  ["039", "Sussex College - Avissawella", "Colombo Road, Avissawella"],
  ["040", "Sussex College - Matale", "Trincomalee Street, Matale"],
  ["041", "Sussex College - Trincomalee", "Inner Harbour Road, Trincomalee"],
  ["042", "Sussex College - Batticaloa", "Bar Road, Batticaloa"],
  ["043", "Sussex College - Monaragala", "Wellawaya Road, Monaragala"],
  ["044", "Sussex College - Embilipitiya", "New Town Road, Embilipitiya"],
  ["045", "Sussex Pre-School Network", "153 1/1 Dharmapala Mawatha, Colombo 07"],
  ["046", "Sussex College - Head Office ASD", "153 1/1 Dharmapala Mawatha, Colombo 07"],
  ["047", "Sussex Educational Services - Ampara", "595/B Uhana Road, Ampara"],
  ["048", "Sussex English Teacher Trainee Programme", "43 Walawuwatta Road, Nugegoda"],
  ["049", "JS Printers & Publishers", "153 1/1 Dharmapala Mawatha, Colombo 07"],
  ["050", "Sussex College", "153 1/1 Dharmapala Mawatha, Colombo 07"],
];

export function buildInitialCompanies(): Company[] {
  return CAMPUS_LOCATIONS.map(([code, name, address], idx) => {
    const id = `c${code}`;
    const hasOvertimeCodes = code !== "002" && code !== "005";
    const hasLoanCodes = code !== "002" && code !== "003";
    const payslipConfigured = code !== "002" && code !== "006";
    return {
      id,
      code,
      name,
      address,
      epfNo: `B/${41000 + idx + 1}`,
      etfNo: `E/${51000 + idx + 1}`,
      hasOvertimeCodes,
      hasLoanCodes,
      payslipConfigured,
      stampDutyEnabled: true,
      bankCode: "7010",
      branchCode: "001",
      accountNo: String(1000200000 + (idx + 1) * 137),
      signatoryName: "Director - Finance",
      signatoryDesignation: "Authorised Signatory",
    };
  });
}

export const DEFAULT_STATUTORY_CONFIGS: StatutoryConfig[] = [
  {
    id: "stat-2023-01",
    effectiveFrom: "2023-01-01",
    label: "IRD APIT Regime (Jan 2023 - Mar 2025, Rs. 100k relief)",
    epfEmployeeRate: 8,
    epfEmployerRate: 12,
    etfEmployerRate: 3,
    monthlyTaxRelief: 100000,
    secondaryFlatTaxRate: 18,
    stampDutyAmount: 25,
    stampDutyThreshold: 25000,
    overtimeDivisorHours: 200,
    noPayDivisorDays: 30,
    slabs: [
      { bandWidth: 41667, rate: 6 },
      { bandWidth: 41667, rate: 12 },
      { bandWidth: 41667, rate: 18 },
      { bandWidth: 41667, rate: 24 },
      { bandWidth: 41667, rate: 30 },
      { bandWidth: null, rate: 36 },
    ],
  },
  {
    id: "stat-2025-04",
    effectiveFrom: "2025-04-01",
    label: "IRD APIT Regime (Apr 2025+, Rs. 150k relief)",
    epfEmployeeRate: 8,
    epfEmployerRate: 12,
    etfEmployerRate: 3,
    monthlyTaxRelief: 150000,
    secondaryFlatTaxRate: 18,
    stampDutyAmount: 25,
    stampDutyThreshold: 25000,
    overtimeDivisorHours: 200,
    noPayDivisorDays: 30,
    slabs: [
      { bandWidth: 83333, rate: 6 },
      { bandWidth: 41667, rate: 18 },
      { bandWidth: 41667, rate: 24 },
      { bandWidth: 41667, rate: 30 },
      { bandWidth: null, rate: 36 },
    ],
  },
];

const DEFAULT_PAYSLIP_ORDER = [
  "Basic salary",
  "Cost of living allowance",
  "Special allowance",
  "Travelling allowance",
  "Overtime",
  "Salary advance",
  "Welfare society",
  "Loan recovery",
];

export function ensureSeeded(db: DatabaseSync): void {
  const existing = db.prepare("SELECT COUNT(*) as cnt FROM companies").get() as { cnt: number };
  if (Number(existing?.cnt ?? 0) > 0) return;

  db.exec("BEGIN");
  try {
    // Users
    const insUser = db.prepare(
      "INSERT INTO users (id, username, password_hash, role, active) VALUES (?, ?, ?, ?, 1)",
    );
    insUser.run("u-admin", "ADMIN", hashPassword("admin123"), "Admin");
    insUser.run("u-demo", "DEMO", hashPassword("demo"), "Admin");

    // 50 Companies (001 - 050)
    const insComp = db.prepare(`
      INSERT INTO companies (
        id, code, name, address, epf_no, etf_no,
        has_overtime_codes, has_loan_codes, payslip_configured,
        stamp_duty_enabled, bank_code, branch_code, account_no,
        signatory_name, signatory_designation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of buildInitialCompanies()) {
      insComp.run(
        c.id,
        c.code,
        c.name,
        c.address,
        c.epfNo,
        c.etfNo,
        c.hasOvertimeCodes ? 1 : 0,
        c.hasLoanCodes ? 1 : 0,
        c.payslipConfigured ? 1 : 0,
        c.stampDutyEnabled ? 1 : 0,
        c.bankCode ?? "7010",
        c.branchCode ?? "001",
        c.accountNo ?? "",
        c.signatoryName ?? "Director - Finance",
        c.signatoryDesignation ?? "Authorised Signatory",
      );
    }

    // Banks
    const insBank = db.prepare("INSERT INTO banks (id, code, name, branches) VALUES (?, ?, ?, ?)");
    for (const b of initialBanks) {
      insBank.run(b.id, b.code, b.name, b.branches);
    }
    insBank.run("b7", "7287", "Seylan Bank", "Colombo Fort, Kandy, Nugegoda");

    // Pay codes
    const insCode = db.prepare(
      "INSERT INTO pay_codes (id, code, name, type, taxable, epf_liable, etf_liable, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    );
    initialCodes.forEach((c, idx) => {
      insCode.run(c.id, c.code, c.name, c.type, c.taxable ? 1 : 0, c.epf ? 1 : 0, c.epf ? 1 : 0, idx + 1);
    });

    // Master items
    const insMaster = db.prepare("INSERT INTO master_items (id, kind, code, name) VALUES (?, ?, ?, ?)");
    for (const d of initialDepartments) insMaster.run(d.id, "department", d.code, d.name);
    for (const g of initialGrades) insMaster.run(g.id, "grade", g.code, g.name);
    for (const cc of initialCostCentres) insMaster.run(cc.id, "cost_centre", cc.code, cc.name);

    // Payslip order
    const insOrder = db.prepare("INSERT INTO payslip_order (position, label) VALUES (?, ?)");
    DEFAULT_PAYSLIP_ORDER.forEach((label, idx) => insOrder.run(idx + 1, label));

    // Statutory configs
    const insStat = db.prepare(`
      INSERT INTO statutory_configs (
        id, effective_from, label, epf_employee_rate, epf_employer_rate, etf_employer_rate,
        monthly_tax_relief, secondary_flat_tax_rate, stamp_duty_amount, stamp_duty_threshold,
        overtime_divisor_hours, nopay_divisor_days, slabs_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const sc of DEFAULT_STATUTORY_CONFIGS) {
      insStat.run(
        sc.id,
        sc.effectiveFrom,
        sc.label,
        sc.epfEmployeeRate,
        sc.epfEmployerRate,
        sc.etfEmployerRate,
        sc.monthlyTaxRelief,
        sc.secondaryFlatTaxRate,
        sc.stampDutyAmount,
        sc.stampDutyThreshold,
        sc.overtimeDivisorHours,
        sc.noPayDivisorDays,
        JSON.stringify(sc.slabs),
      );
    }

    // Employees: initialEmployees (c001, c003, c004) + Head Office c046 & Sussex College c050
    const insEmp = db.prepare(`
      INSERT INTO employees (
        id, company_id, emp_no, name, nic, phone, email, address,
        department, designation, grade, category, cost_centre, status,
        joined, basic, allowance, bank_id, branch, account, payment_method,
        epf_no, tax_direction
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const extraHeadOffice = initialEmployees.slice(0, 10).map((e, i) => ({
      ...e,
      id: `c046-e${String(i + 1).padStart(3, "0")}`,
      companyId: "c046",
      empNo: String(i + 1).padStart(3, "0"),
    }));
    const extraSussex50 = initialEmployees.slice(10, 18).map((e, i) => ({
      ...e,
      id: `c050-e${String(i + 1).padStart(3, "0")}`,
      companyId: "c050",
      empNo: String(i + 1).padStart(3, "0"),
    }));

    for (const [idx, e] of [...initialEmployees, ...extraHeadOffice, ...extraSussex50].entries()) {
      insEmp.run(
        e.id,
        e.companyId,
        e.empNo,
        e.name,
        e.nic,
        e.phone,
        e.email,
        e.address,
        e.department,
        e.designation,
        e.grade,
        e.category,
        "CC10",
        e.status,
        e.joined,
        e.basic,
        e.allowance,
        e.bankId,
        e.branch,
        e.account,
        idx % 5 === 4 ? "Cash" : "Bank",
        e.epfNo,
        e.taxDirection,
      );
    }

    db.prepare(
      "INSERT INTO audit_logs (username, company_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)",
    ).run("SYSTEM", "c001", "SEED_DATABASE", "Initialized SQLite payroll database with 50 companies and statutory rules.", new Date().toISOString());

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
