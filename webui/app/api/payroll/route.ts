import { NextResponse } from "next/server";
import { calculateEmployeePayslip, pickStatutoryConfig } from "@/lib/payroll-engine";
import { getSessionUser } from "@/lib/server/auth";
import { createDatabaseBackup, getBootstrapData, getDb, writeAudit } from "@/lib/server/db";
import { hashPassword } from "@/lib/server/seed";
import type {
  Bank,
  Code,
  Company,
  Employee,
  Increment,
  Loan,
  NoPay,
  Simple,
  StatutoryConfig,
  StepId,
} from "@/lib/types";

export const runtime = "nodejs";

function isPeriodClosed(companyId: string, periodKey: string): boolean {
  const db = getDb();
  const row = db
    .prepare("SELECT closed FROM payroll_periods WHERE company_id = ? AND period_key = ?")
    .get(companyId, periodKey) as { closed?: number } | undefined;
  return Boolean(row?.closed);
}

export async function POST(req: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized. Please sign in." }, { status: 401 });
  }
  const actor = session.username;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "");
  const db = getDb();

  try {
    switch (action) {
      case "save_employee": {
        const e = body.employee as Employee;
        db.prepare(`
          INSERT INTO employees (
            id, company_id, emp_no, name, nic, phone, email, address,
            department, designation, grade, category, cost_centre, status,
            joined, basic, allowance, bank_id, branch, account, payment_method,
            epf_no, tax_direction
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            emp_no = excluded.emp_no,
            name = excluded.name,
            nic = excluded.nic,
            phone = excluded.phone,
            email = excluded.email,
            address = excluded.address,
            department = excluded.department,
            designation = excluded.designation,
            grade = excluded.grade,
            category = excluded.category,
            cost_centre = excluded.cost_centre,
            status = excluded.status,
            joined = excluded.joined,
            basic = excluded.basic,
            allowance = excluded.allowance,
            bank_id = excluded.bank_id,
            branch = excluded.branch,
            account = excluded.account,
            payment_method = excluded.payment_method,
            epf_no = excluded.epf_no,
            tax_direction = excluded.tax_direction
        `).run(
          e.id,
          e.companyId,
          e.empNo,
          e.name,
          e.nic,
          e.phone ?? "",
          e.email ?? "",
          e.address ?? "",
          e.department,
          e.designation,
          e.grade,
          e.category ?? "Permanent",
          e.costCentre ?? "",
          e.status,
          e.joined,
          Number(e.basic || 0),
          Number(e.allowance || 0),
          e.bankId ?? "",
          e.branch ?? "",
          e.account ?? "",
          e.paymentMethod ?? "Bank",
          e.epfNo,
          e.taxDirection ?? "Primary",
        );
        writeAudit(actor, e.companyId, "SAVE_EMPLOYEE", `Saved employee ${e.empNo} (${e.name})`);
        return NextResponse.json({ ok: true });
      }

      case "update_company": {
        const c = body.company as Company;
        db.prepare(`
          UPDATE companies SET
            name = ?, address = ?, epf_no = ?, etf_no = ?,
            has_overtime_codes = ?, has_loan_codes = ?, payslip_configured = ?,
            stamp_duty_enabled = ?, bank_code = ?, branch_code = ?, account_no = ?,
            signatory_name = ?, signatory_designation = ?
          WHERE id = ?
        `).run(
          c.name,
          c.address,
          c.epfNo,
          c.etfNo,
          c.hasOvertimeCodes ? 1 : 0,
          c.hasLoanCodes ? 1 : 0,
          c.payslipConfigured ? 1 : 0,
          c.stampDutyEnabled === false ? 0 : 1,
          c.bankCode ?? "7010",
          c.branchCode ?? "001",
          c.accountNo ?? "",
          c.signatoryName ?? "Director - Finance",
          c.signatoryDesignation ?? "Authorised Signatory",
          c.id,
        );
        writeAudit(actor, c.id, "UPDATE_COMPANY", `Updated company ${c.code} ${c.name}`);
        return NextResponse.json({ ok: true });
      }

      case "set_banks": {
        const rows = (body.rows as Bank[]) ?? [];
        db.exec("BEGIN");
        try {
          db.prepare("DELETE FROM banks").run();
          const ins = db.prepare("INSERT INTO banks (id, code, name, branches) VALUES (?, ?, ?, ?)");
          for (const b of rows) ins.run(b.id, b.code, b.name, b.branches ?? "");
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        writeAudit(actor, null, "UPDATE_BANKS", `Saved ${rows.length} banks`);
        return NextResponse.json({ ok: true });
      }

      case "set_codes": {
        const rows = (body.rows as Code[]) ?? [];
        db.exec("BEGIN");
        try {
          db.prepare("DELETE FROM pay_codes").run();
          const ins = db.prepare(
            "INSERT INTO pay_codes (id, code, name, type, taxable, epf_liable, etf_liable, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          );
          rows.forEach((c, idx) =>
            ins.run(c.id, c.code, c.name, c.type, c.taxable ? 1 : 0, c.epf ? 1 : 0, (c.etf ?? c.epf) ? 1 : 0, idx + 1),
          );
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        writeAudit(actor, null, "UPDATE_CODES", `Saved ${rows.length} earning/deduction codes`);
        return NextResponse.json({ ok: true });
      }

      case "set_master": {
        const kind = String(body.kind) as "department" | "grade" | "cost_centre";
        const rows = (body.rows as Simple[]) ?? [];
        db.exec("BEGIN");
        try {
          db.prepare("DELETE FROM master_items WHERE kind = ?").run(kind);
          const ins = db.prepare("INSERT INTO master_items (id, kind, code, name) VALUES (?, ?, ?, ?)");
          for (const r of rows) ins.run(r.id, kind, r.code, r.name);
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        writeAudit(actor, null, "UPDATE_MASTER", `Saved ${rows.length} ${kind} entries`);
        return NextResponse.json({ ok: true });
      }

      case "set_payslip_order": {
        const order = (body.order as string[]) ?? [];
        const companyId = body.companyId ? String(body.companyId) : null;
        db.exec("BEGIN");
        try {
          db.prepare("DELETE FROM payslip_order").run();
          const ins = db.prepare("INSERT INTO payslip_order (position, label) VALUES (?, ?)");
          order.forEach((label, idx) => ins.run(idx + 1, label));
          if (companyId) {
            db.prepare("UPDATE companies SET payslip_configured = 1 WHERE id = ?").run(companyId);
          }
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        writeAudit(actor, companyId, "UPDATE_PAYSLIP_ORDER", `Saved ${order.length} payslip lines`);
        return NextResponse.json({ ok: true });
      }

      case "save_statutory_config": {
        const sc = body.config as StatutoryConfig;
        db.prepare(`
          INSERT INTO statutory_configs (
            id, effective_from, label, epf_employee_rate, epf_employer_rate, etf_employer_rate,
            monthly_tax_relief, secondary_flat_tax_rate, stamp_duty_amount, stamp_duty_threshold,
            overtime_divisor_hours, nopay_divisor_days, slabs_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            effective_from = excluded.effective_from,
            label = excluded.label,
            epf_employee_rate = excluded.epf_employee_rate,
            epf_employer_rate = excluded.epf_employer_rate,
            etf_employer_rate = excluded.etf_employer_rate,
            monthly_tax_relief = excluded.monthly_tax_relief,
            secondary_flat_tax_rate = excluded.secondary_flat_tax_rate,
            stamp_duty_amount = excluded.stamp_duty_amount,
            stamp_duty_threshold = excluded.stamp_duty_threshold,
            overtime_divisor_hours = excluded.overtime_divisor_hours,
            nopay_divisor_days = excluded.nopay_divisor_days,
            slabs_json = excluded.slabs_json
        `).run(
          sc.id,
          sc.effectiveFrom,
          sc.label,
          Number(sc.epfEmployeeRate),
          Number(sc.epfEmployerRate),
          Number(sc.etfEmployerRate),
          Number(sc.monthlyTaxRelief),
          Number(sc.secondaryFlatTaxRate),
          Number(sc.stampDutyAmount),
          Number(sc.stampDutyThreshold),
          Number(sc.overtimeDivisorHours),
          Number(sc.noPayDivisorDays),
          JSON.stringify(sc.slabs),
        );
        writeAudit(actor, null, "SAVE_STATUTORY_CONFIG", `Saved statutory tax/EPF rule effective ${sc.effectiveFrom}`);
        return NextResponse.json({ ok: true });
      }

      case "save_posting": {
        const companyId = String(body.companyId);
        const periodKey = String(body.periodKey);
        const code = String(body.code);
        const values = (body.values as Record<string, number>) ?? {};
        if (isPeriodClosed(companyId, periodKey)) {
          return NextResponse.json({ ok: false, error: "This month is closed." }, { status: 400 });
        }
        db.exec("BEGIN");
        try {
          db.prepare("DELETE FROM period_postings WHERE company_id = ? AND period_key = ? AND code = ?").run(
            companyId,
            periodKey,
            code,
          );
          const ins = db.prepare(
            "INSERT INTO period_postings (company_id, period_key, code, emp_id, amount) VALUES (?, ?, ?, ?, ?)",
          );
          for (const [empId, amt] of Object.entries(values)) {
            if (Number(amt) > 0) ins.run(companyId, periodKey, code, empId, Number(amt));
          }
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        writeAudit(actor, companyId, "SAVE_POSTING", `Saved ${code} postings for ${periodKey}`);
        return NextResponse.json({ ok: true });
      }

      case "save_overtime": {
        const companyId = String(body.companyId);
        const periodKey = String(body.periodKey);
        const hours = (body.hours as Record<string, { n: number; d: number }>) ?? {};
        if (isPeriodClosed(companyId, periodKey)) {
          return NextResponse.json({ ok: false, error: "This month is closed." }, { status: 400 });
        }
        db.exec("BEGIN");
        try {
          db.prepare("DELETE FROM overtime_postings WHERE company_id = ? AND period_key = ?").run(companyId, periodKey);
          const ins = db.prepare(
            "INSERT INTO overtime_postings (company_id, period_key, emp_id, normal_hours, double_hours) VALUES (?, ?, ?, ?, ?)",
          );
          for (const [empId, h] of Object.entries(hours)) {
            const n = Number(h?.n || 0);
            const d = Number(h?.d || 0);
            if (n > 0 || d > 0) ins.run(companyId, periodKey, empId, n, d);
          }
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        writeAudit(actor, companyId, "SAVE_OVERTIME", `Saved overtime hours for ${periodKey}`);
        return NextResponse.json({ ok: true });
      }

      case "add_nopay": {
        const entry = body.entry as NoPay;
        if (isPeriodClosed(entry.companyId, entry.periodKey)) {
          return NextResponse.json({ ok: false, error: "This month is closed." }, { status: 400 });
        }
        db.prepare(
          "INSERT INTO nopay_postings (id, company_id, period_key, emp_id, days) VALUES (?, ?, ?, ?, ?)",
        ).run(entry.id, entry.companyId, entry.periodKey, entry.empId, Number(entry.days));
        writeAudit(actor, entry.companyId, "ADD_NOPAY", `Recorded ${entry.days} no-pay days for ${entry.empId}`);
        return NextResponse.json({ ok: true });
      }

      case "add_loan": {
        const loan = body.loan as Loan;
        db.prepare(
          "INSERT INTO loans (id, company_id, emp_id, code, amount, instalments, recovered, start_month, paused) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)",
        ).run(
          loan.id,
          loan.companyId,
          loan.empId,
          loan.code ?? "LOAN",
          Number(loan.amount),
          Number(loan.instalments),
          Number(loan.recovered || 0),
          loan.start,
        );
        writeAudit(actor, loan.companyId, "ADD_LOAN", `Recorded loan Rs. ${loan.amount} for ${loan.empId}`);
        return NextResponse.json({ ok: true });
      }

      case "add_increment": {
        const inc = body.increment as Increment;
        db.prepare(
          "INSERT INTO increments (id, company_id, emp_id, old_basic, new_basic, effective, applied) VALUES (?, ?, ?, ?, ?, ?, 0)",
        ).run(inc.id, inc.companyId, inc.empId, Number(inc.oldBasic), Number(inc.newBasic), inc.effective);
        writeAudit(actor, inc.companyId, "ADD_INCREMENT", `Recorded increment for ${inc.empId} -> Rs. ${inc.newBasic}`);
        return NextResponse.json({ ok: true });
      }

      case "apply_increments": {
        const companyId = String(body.companyId);
        const pending = db
          .prepare("SELECT id, emp_id, new_basic FROM increments WHERE company_id = ? AND applied = 0")
          .all(companyId) as { id: string; emp_id: string; new_basic: number }[];
        db.exec("BEGIN");
        try {
          const updEmp = db.prepare("UPDATE employees SET basic = ? WHERE id = ?");
          const updInc = db.prepare("UPDATE increments SET applied = 1 WHERE id = ?");
          for (const row of pending) {
            updEmp.run(Number(row.new_basic), String(row.emp_id));
            updInc.run(String(row.id));
          }
          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
        writeAudit(actor, companyId, "APPLY_INCREMENTS", `Applied ${pending.length} salary increments to basic salary`);
        return NextResponse.json({ ok: true, appliedCount: pending.length });
      }

      case "complete_step": {
        const companyId = String(body.companyId);
        const periodKey = String(body.periodKey);
        const step = String(body.step) as StepId;

        const existing = db
          .prepare("SELECT done_steps_json, closed, processed_at, closed_at FROM payroll_periods WHERE company_id = ? AND period_key = ?")
          .get(companyId, periodKey) as
          | { done_steps_json: string; closed: number; processed_at: string | null; closed_at: string | null }
          | undefined;

        const doneSteps: StepId[] = existing ? (JSON.parse(existing.done_steps_json) as StepId[]) : [];
        if (!doneSteps.includes(step)) doneSteps.push(step);
        const now = new Date().toISOString();

        const snap = getBootstrapData(session);
        const company = snap.companies.find((c) => c.id === companyId);
        const cfg = pickStatutoryConfig(snap.statutoryConfigs, periodKey);

        db.exec("BEGIN");
        try {
          if (step === "process" || step === "monthend") {
            const activeEmps = snap.employees.filter((e) => e.companyId === companyId && e.status !== "Resigned");
            const codePostings: Record<string, Record<string, number>> = {};
            for (const c of snap.codes) {
              const p = snap.postings[`${companyId}|${periodKey}|${c.code}`];
              if (p) codePostings[c.code] = p;
            }
            const otMap = snap.overtime[`${companyId}|${periodKey}`] ?? {};
            const nopayEntries = snap.nopay.filter((n) => n.companyId === companyId && n.periodKey === periodKey);
            const compLoans = snap.loans.filter((l) => l.companyId === companyId);

            db.prepare("DELETE FROM processed_payslips WHERE company_id = ? AND period_key = ?").run(companyId, periodKey);
            const insSlip = db.prepare(
              "INSERT INTO processed_payslips (company_id, period_key, emp_id, payload_json, calculated_at) VALUES (?, ?, ?, ?, ?)",
            );
            for (const emp of activeEmps) {
              const calc = calculateEmployeePayslip(emp, {
                company,
                periodKey,
                config: cfg,
                codes: snap.codes,
                codePostings,
                overtimeHours: otMap[emp.id],
                nopayEntries,
                loans: compLoans,
              });
              insSlip.run(companyId, periodKey, emp.id, JSON.stringify(calc), now);
            }

            if (step === "monthend" && !existing?.closed) {
              // Advance recovered loan instalments by 1 for active loans
              db.prepare(`
                UPDATE loans
                SET recovered = recovered + 1
                WHERE company_id = ? AND paused = 0 AND recovered < instalments AND start_month <= ?
              `).run(companyId, periodKey);
            }
          }

          const closed = step === "monthend" ? 1 : (existing?.closed ?? 0);
          const processedAt = step === "process" ? now : (existing?.processed_at ?? null);
          const closedAt = step === "monthend" ? now : (existing?.closed_at ?? null);

          db.prepare(`
            INSERT INTO payroll_periods (company_id, period_key, done_steps_json, closed, processed_at, closed_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(company_id, period_key) DO UPDATE SET
              done_steps_json = excluded.done_steps_json,
              closed = excluded.closed,
              processed_at = excluded.processed_at,
              closed_at = excluded.closed_at
          `).run(companyId, periodKey, JSON.stringify(doneSteps), closed, processedAt, closedAt);

          db.exec("COMMIT");
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }

        writeAudit(actor, companyId, `STEP_${step.toUpperCase()}`, `Completed step '${step}' for ${periodKey}`);
        if (step === "monthend") {
          try {
            createDatabaseBackup(actor);
          } catch {
            /* non-fatal backup */
          }
        }
        return NextResponse.json({ ok: true });
      }

      case "reopen_period": {
        const companyId = String(body.companyId);
        const periodKey = String(body.periodKey);
        const existing = db
          .prepare("SELECT done_steps_json FROM payroll_periods WHERE company_id = ? AND period_key = ?")
          .get(companyId, periodKey) as { done_steps_json?: string } | undefined;
        const done = existing?.done_steps_json
          ? (JSON.parse(existing.done_steps_json) as StepId[]).filter((s) => s !== "monthend")
          : [];
        db.prepare(
          "UPDATE payroll_periods SET closed = 0, closed_at = NULL, done_steps_json = ? WHERE company_id = ? AND period_key = ?",
        ).run(JSON.stringify(done), companyId, periodKey);
        writeAudit(actor, companyId, "REOPEN_PERIOD", `Reopened closed month ${periodKey}`);
        return NextResponse.json({ ok: true });
      }

      case "backup_database": {
        const info = createDatabaseBackup(actor);
        return NextResponse.json({ ok: true, backup: info });
      }

      case "create_user": {
        if (session.role !== "Admin") {
          return NextResponse.json({ ok: false, error: "Admin role required." }, { status: 403 });
        }
        const username = String(body.username ?? "").trim().toUpperCase();
        const password = String(body.password ?? "");
        const role = String(body.role ?? "Clerk");
        if (!/^[A-Z0-9_.-]{3,24}$/.test(username)) {
          return NextResponse.json({ ok: false, error: "Username must be 3-24 letters/numbers." }, { status: 400 });
        }
        if (password.length < 4) {
          return NextResponse.json({ ok: false, error: "Password must be at least 4 characters." }, { status: 400 });
        }
        const exists = db.prepare("SELECT id FROM users WHERE UPPER(username) = ?").get(username);
        if (exists) {
          return NextResponse.json({ ok: false, error: `User '${username}' already exists.` }, { status: 400 });
        }
        db.prepare("INSERT INTO users (id, username, password_hash, role, active) VALUES (?, ?, ?, ?, 1)").run(
          `u-${Date.now()}`,
          username,
          hashPassword(password),
          role,
        );
        writeAudit(actor, null, "CREATE_USER", `Created user '${username}' (${role})`);
        return NextResponse.json({ ok: true });
      }

      case "reset_user_password": {
        if (session.role !== "Admin") {
          return NextResponse.json({ ok: false, error: "Admin role required." }, { status: 403 });
        }
        const userId = String(body.userId ?? "");
        const password = String(body.password ?? "");
        if (password.length < 4) {
          return NextResponse.json({ ok: false, error: "Password must be at least 4 characters." }, { status: 400 });
        }
        const row = db.prepare("SELECT username FROM users WHERE id = ?").get(userId) as { username?: string } | undefined;
        if (!row) {
          return NextResponse.json({ ok: false, error: "User not found." }, { status: 404 });
        }
        db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), userId);
        db.prepare("DELETE FROM sessions WHERE username = ?").run(String(row.username));
        writeAudit(actor, null, "RESET_PASSWORD", `Updated password for '${row.username}'`);
        return NextResponse.json({ ok: true });
      }

      case "toggle_user_active": {
        if (session.role !== "Admin") {
          return NextResponse.json({ ok: false, error: "Admin role required." }, { status: 403 });
        }
        const userId = String(body.userId ?? "");
        const active = body.active ? 1 : 0;
        const row = db.prepare("SELECT username FROM users WHERE id = ?").get(userId) as { username?: string } | undefined;
        if (!row) {
          return NextResponse.json({ ok: false, error: "User not found." }, { status: 404 });
        }
        if (!active && String(row.username) === actor) {
          return NextResponse.json({ ok: false, error: "You cannot disable your own active account." }, { status: 400 });
        }
        db.prepare("UPDATE users SET active = ? WHERE id = ?").run(active, userId);
        if (!active) db.prepare("DELETE FROM sessions WHERE username = ?").run(String(row.username));
        writeAudit(actor, null, "TOGGLE_USER", `${active ? "Enabled" : "Disabled"} user '${row.username}'`);
        return NextResponse.json({ ok: true });
      }

      default:
        return NextResponse.json({ ok: false, error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
