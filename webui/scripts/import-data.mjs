#!/usr/bin/env node
/**
 * CLI tool to import exported CSV/JSON payroll records from legacy Readypay.mdb
 * or create a clean VACUUM INTO backup of the SQLite database.
 *
 * Usage:
 *   npm run db:import -- ./client-export.json
 *   npm run db:backup
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const mode = process.argv[2];
const dbPath = process.env.PAYROLL_DB_PATH
  ? path.resolve(process.env.PAYROLL_DB_PATH)
  : path.join(process.cwd(), "data", "payroll.db");

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

if (mode === "--backup") {
  const backupDir = path.join(path.dirname(dbPath), "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const out = path.join(backupDir, `payroll-backup-${stamp}.db`);
  db.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`);
  console.log(`Backup written: ${out} (${fs.statSync(out).size} bytes)`);
  process.exit(0);
}

if (!mode || !fs.existsSync(mode)) {
  console.log("Usage:");
  console.log("  npm run db:import -- <path-to-export.json>");
  console.log("  npm run db:backup");
  console.log("\nExpected JSON keys (all optional): { companies: [...], employees: [...], banks: [...], codes: [...] }");
  process.exit(mode ? 1 : 0);
}

const payload = JSON.parse(fs.readFileSync(mode, "utf8"));
let compCount = 0;
let empCount = 0;

db.exec("BEGIN");
try {
  if (Array.isArray(payload.companies)) {
    const stmt = db.prepare(`
      INSERT INTO companies (
        id, code, name, address, epf_no, etf_no,
        has_overtime_codes, has_loan_codes, payslip_configured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
        name = excluded.name,
        address = excluded.address,
        epf_no = excluded.epf_no,
        etf_no = excluded.etf_no
    `);
    for (const c of payload.companies) {
      const code = String(c.code).padStart(3, "0");
      stmt.run(
        c.id ?? `c${code}`,
        code,
        String(c.name ?? "").trim(),
        String(c.address ?? "").trim(),
        String(c.epfNo ?? "B/00000").trim(),
        String(c.etfNo ?? "E/00000").trim(),
        c.hasOvertimeCodes === false ? 0 : 1,
        c.hasLoanCodes === false ? 0 : 1,
        c.payslipConfigured === false ? 0 : 1,
      );
      compCount++;
    }
  }

  if (Array.isArray(payload.employees)) {
    const stmt = db.prepare(`
      INSERT INTO employees (
        id, company_id, emp_no, name, nic, phone, email, address,
        department, designation, grade, category, status,
        joined, basic, allowance, bank_id, branch, account, payment_method,
        epf_no, tax_direction
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(company_id, emp_no) DO UPDATE SET
        name = excluded.name,
        nic = excluded.nic,
        department = excluded.department,
        designation = excluded.designation,
        grade = excluded.grade,
        status = excluded.status,
        basic = excluded.basic,
        allowance = excluded.allowance,
        bank_id = excluded.bank_id,
        branch = excluded.branch,
        account = excluded.account,
        epf_no = excluded.epf_no,
        tax_direction = excluded.tax_direction
    `);
    for (const e of payload.employees) {
      const empNo = String(e.empNo).padStart(3, "0");
      const companyId = e.companyId ?? `c${String(e.companyCode ?? "001").padStart(3, "0")}`;
      stmt.run(
        e.id ?? `${companyId}-e${empNo}`,
        companyId,
        empNo,
        String(e.name ?? "").trim(),
        String(e.nic ?? "").trim(),
        String(e.phone ?? ""),
        String(e.email ?? ""),
        String(e.address ?? ""),
        String(e.department ?? "Administration"),
        String(e.designation ?? "Staff"),
        String(e.grade ?? "Junior"),
        String(e.category ?? "Permanent"),
        e.status ?? "Active",
        e.joined ?? "2020-01-01",
        Number(e.basic ?? 0),
        Number(e.allowance ?? 0),
        String(e.bankId ?? "b1"),
        String(e.branch ?? ""),
        String(e.account ?? ""),
        e.paymentMethod === "Cash" ? "Cash" : "Bank",
        String(e.epfNo ?? empNo),
        e.taxDirection ?? "Primary",
      );
      empCount++;
    }
  }

  db.exec("COMMIT");
  console.log(`Imported ${compCount} companies and ${empCount} employees into ${dbPath}`);
} catch (err) {
  db.exec("ROLLBACK");
  console.error("Import failed:", err);
  process.exit(1);
}
