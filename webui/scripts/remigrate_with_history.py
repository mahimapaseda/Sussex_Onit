#!/usr/bin/env python3
"""
Remigrate payroll.db using archive_49 as primary (has 028/2021-12),
then append company 050 (+ its slips/ledgers) from master_50 if missing.
"""
import os
import sqlite3
import subprocess
import sys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WEBUI = os.path.join(REPO, "webui")
SQLITE = os.path.join(WEBUI, "data", "payroll.db")
ARCHIVE_49 = os.path.join(REPO, "archive", "old-databases", "Readypay_49companies.mdb")
MASTER_50 = os.path.join(REPO, "DB", "Readypay.mdb")
MIGRATE = os.path.join(WEBUI, "scripts", "migrate_mdb.py")


def main():
    print("=== Pass 1: migrate from archive_49 (includes 028/2021) ===")
    subprocess.check_call([sys.executable, MIGRATE, ARCHIVE_49], cwd=WEBUI)

    db = sqlite3.connect(SQLITE)
    c028 = db.execute(
        "SELECT COUNT(*) FROM processed_payslips WHERE company_id='c028' AND period_key='2021-12'"
    ).fetchone()[0]
    print(f"After archive migrate: c028/2021-12 slips = {c028}")
    if c028 != 23:
        print("WARNING: expected 23 slips for Dec 2021 Kegalle")

    has_050 = db.execute("SELECT COUNT(*) FROM companies WHERE id='c050'").fetchone()[0]
    db.close()

    print("=== Pass 1b: merge master_50 gaps for companies short in archive ===")
    subprocess.check_call([sys.executable, os.path.join(WEBUI, "scripts", "merge_master_gaps.py")], cwd=WEBUI)

    if has_050:
        print("Company 050 already present; skipping append.")
        return

    print("=== Pass 2: append company 050 from master_50 ===")
    # Run migrate into a temp copy, then copy c050 rows across.
    import tempfile
    import shutil

    tmp = tempfile.mkdtemp(prefix="sussex_mig_")
    try:
        tmp_db = os.path.join(tmp, "payroll.db")
        shutil.copy2(SQLITE, tmp_db)
        # migrate wipes target — point migrate at tmp by swapping
        # Instead: import Jet reader and only extract c050
        sys.path.insert(0, os.path.join(WEBUI, "scripts"))
        from migrate_mdb import Jet3Reader
        import datetime
        import json

        r = Jet3Reader(MASTER_50)
        tmap = {}
        for o in r.iter_rows(2):
            if o.get("Type") == 1 and o.get("Name") and not str(o["Name"]).startswith("MSys"):
                tmap[str(o["Name"])] = int(o["Id"])

        db = sqlite3.connect(SQLITE)
        cur = db.cursor()
        bank_code_to_id = {str(code): str(bid) for bid, code in cur.execute("SELECT id, code FROM banks").fetchall()}

        # company 050
        reg = {}
        for row in r.iter_rows(tmap["CompRegistDetails"]):
            cc = str(row.get("CompCode") or "").strip().zfill(3)
            if cc == "050":
                reg = row
                break
        comp_row = None
        for row in r.iter_rows(tmap["COMPMF00"]):
            if str(row.get("COMPCODE") or "").strip().zfill(3) == "050":
                comp_row = row
                break
        if not comp_row:
            print("No company 050 in master_50")
            db.close()
            return
        addr = ", ".join(
            p for p in [comp_row.get("COMPADD1"), comp_row.get("COMPADD2"), comp_row.get("COMPADD3")] if p and str(p).strip()
        )
        cur.execute(
            """INSERT OR IGNORE INTO companies (
                id, code, name, address, epf_no, etf_no,
                has_overtime_codes, has_loan_codes, payslip_configured,
                stamp_duty_enabled, bank_code, branch_code, account_no,
                signatory_name, signatory_designation
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                "c050",
                "050",
                str(comp_row.get("COMPNAME") or "Company 050").strip(),
                addr or "Sri Lanka",
                str(comp_row.get("COMEPFNO") or "N/A").strip(),
                str(comp_row.get("COMETFNO") or "N/A").strip(),
                0,
                0,
                1,
                1 if comp_row.get("boolStampDuty", True) else 0,
                str(reg.get("BankCode") or "7010").strip(),
                str(reg.get("BranchCode") or "001").strip(),
                str(reg.get("AccNo") or "").strip(),
                str(reg.get("szSignatory") or "Director - Finance").strip(),
                str(reg.get("szDesignation") or "Authorised Signatory").strip(),
            ),
        )

        emp_bank = {}
        for row in r.iter_rows(tmap["SalaPay"]):
            cc = str(row.get("CompCode") or "").strip().zfill(3)
            if cc != "050":
                continue
            ec = str(row.get("EmpCode") or "").strip()
            ym = f"{str(row.get('SYear') or '0000').zfill(4)}-{str(row.get('SMonth') or '00').zfill(2)}"
            prev = emp_bank.get(ec)
            if not prev or ym >= prev[0]:
                emp_bank[ec] = (
                    ym,
                    str(row.get("BankCode") or "").strip(),
                    str(row.get("BrchCode") or "").strip(),
                    str(row.get("AccountNo") or "").strip(),
                    "Cash" if str(row.get("TrType") or "").upper() == "CASH" else "Bank",
                )

        emp_basic = {}
        emps = []
        for row in r.iter_rows(tmap["PMASMF00"]):
            cc = str(row.get("COMPCODE") or "").strip().zfill(3)
            if cc != "050":
                continue
            ec = str(row.get("EMPCODE") or "").strip()
            emp_id = f"c050-e{ec}"
            flag = str(row.get("EMPFLAG") or "").strip().upper()
            status = "Active" if flag == "A" else ("New" if flag == "N" else "Resigned")
            _, b_code, br_code, acct, pay_method = emp_bank.get(ec, ("", "", "", "", "Bank"))
            bank_id = bank_code_to_id.get(b_code, "b1" if b_code else "")
            basic = float(row.get("BSAL") or 0.0)
            emp_basic[emp_id] = basic
            surname = str(row.get("SURNAME") or "").strip()
            fstname = str(row.get("FSTNAME") or "").strip()
            emps.append(
                (
                    emp_id,
                    "c050",
                    ec,
                    f"{fstname} {surname}".strip() or f"Employee {ec}",
                    str(row.get("IDENTY") or "N/A").strip(),
                    str(row.get("TELE") or "").strip(),
                    "",
                    "",
                    "General",
                    "Staff",
                    "Standard",
                    "Permanent",
                    "",
                    status,
                    str(row.get("JOINED") or "2010-01-01"),
                    basic,
                    float(row.get("ALLEPF") or 0.0),
                    bank_id,
                    br_code,
                    acct,
                    pay_method,
                    str(row.get("EPFNO") or ec).strip(),
                    "Primary",
                )
            )
        cur.executemany(
            """INSERT OR IGNORE INTO employees (
                id, company_id, emp_no, name, nic, phone, email, address,
                department, designation, grade, category, cost_centre, status,
                joined, basic, allowance, bank_id, branch, account, payment_method,
                epf_no, tax_direction
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            emps,
        )
        print(f"  inserted {len(emps)} employees for c050")

        # EmpHist basics
        hist_basic = {}
        if "EmpHist" in tmap:
            for row in r.iter_rows(tmap["EmpHist"]):
                cc = str(row.get("CompCode") or row.get("COMPCODE") or "").strip().zfill(3)
                if cc != "050":
                    continue
                ec = str(row.get("EmpCode") or row.get("EMPCODE") or "").strip()
                yr = str(row.get("EYear") or row.get("EYEAR") or "").strip().zfill(4)
                mo = str(int(float(row.get("EMonth") or row.get("EMONTH") or 0))).zfill(2) if row.get("EMonth") or row.get("EMONTH") else "00"
                try:
                    bsal = float(row.get("BasicSalary") or row.get("BSAL") or 0.0)
                except (TypeError, ValueError):
                    bsal = 0.0
                if bsal > 0 and yr.isdigit() and mo.isdigit():
                    hist_basic[(f"c050-e{ec}", f"{yr}-{mo}")] = bsal

        now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        slips = []
        periods = set()
        for row in r.iter_rows(tmap["TRNSALA"]):
            cc = str(row.get("COMPCODE") or "").strip().zfill(3)
            if cc != "050":
                continue
            ec = str(row.get("EMPCODE") or "").strip()
            emp_id = f"c050-e{ec}"
            if emp_id not in emp_basic:
                continue
            yr = str(row.get("YEAR") or "").strip().zfill(4)
            mo = str(row.get("MONTH") or "").strip().zfill(2)
            if not yr.isdigit() or not mo.isdigit():
                continue
            # normalize float months
            try:
                mo = f"{int(float(mo)):02d}"
                yr = f"{int(float(yr)):04d}"
            except ValueError:
                continue
            pkey = f"{yr}-{mo}"
            periods.add(pkey)
            gross = float(row.get("GROSS") or 0.0)
            nett = float(row.get("NETT") or 0.0)
            epf_em = float(row.get("EPFAMTEM") or 0.0)
            epf_co = float(row.get("EPFAMTCO") or 0.0)
            etf = float(row.get("ETFAMT") or 0.0)
            paye = float(row.get("PTAX") or 0.0) + float(row.get("LTAX") or 0.0)
            stamp = float(row.get("STAMP") or 0.0)
            tot_ded = float(row.get("TOTDED") or 0.0)
            ot_amt = float(row.get("OTAMT") or 0.0)
            np_days = float(row.get("NPAY") or 0.0)
            epf_tot = float(row.get("EPFTOT") or 0.0)
            bonus = float(row.get("BONUS") or 0.0)
            basic = hist_basic.get((emp_id, pkey)) or epf_tot or emp_basic[emp_id]
            allowance = max(0.0, gross - basic - ot_amt - bonus)
            nopay_ded = round((basic / 30.0) * np_days, 2) if np_days > 0 else 0.0
            other_ded = max(0.0, tot_ded - epf_em - paye - stamp)
            payload = {
                "empId": emp_id,
                "basic": basic,
                "allowance": allowance,
                "extraEarnings": bonus,
                "overtimeAmount": ot_amt,
                "nopayDays": np_days,
                "nopayDeduction": nopay_ded,
                "gross": gross,
                "epfBase": epf_tot or basic,
                "taxableGross": float(row.get("TAXTOT") or 0.0) or gross,
                "epfEmployee": epf_em,
                "epfCompany": epf_co,
                "etf": etf,
                "paye": paye,
                "stampDuty": stamp,
                "loanRecovery": 0.0,
                "extraDeductions": other_ded,
                "deductions": tot_ded,
                "net": nett,
                "lines": [],
            }
            slips.append(("c050", pkey, emp_id, json.dumps(payload), now_iso))

        cur.executemany(
            "INSERT OR IGNORE INTO payroll_periods (company_id, period_key, done_steps_json, closed, processed_at, closed_at) VALUES (?,?,?,?,?,?)",
            [("c050", pk, '["postings","process","reports","monthend"]', 1, now_iso, now_iso) for pk in periods],
        )
        cur.executemany(
            "INSERT OR IGNORE INTO processed_payslips (company_id, period_key, emp_id, payload_json, calculated_at) VALUES (?,?,?,?,?)",
            slips,
        )
        print(f"  inserted {len(slips)} payslips for c050 across {len(periods)} periods")

        if "YEPFETF" in tmap:
            epf_rows = []
            for row in r.iter_rows(tmap["YEPFETF"]):
                cc = str(row.get("COMPCODE") or "").strip().zfill(3)
                if cc != "050":
                    continue
                ec = str(row.get("EMPCODE") or "").strip()
                yr = str(row.get("NYEAR") or "").strip()
                if not ec or not yr:
                    continue
                epf_rows.append(("c050", yr, f"c050-e{ec}", str(row.get("EPFNO") or ""), json.dumps(row, default=str)))
            cur.executemany(
                "INSERT OR IGNORE INTO historical_epf_etf (company_id, tax_year, emp_id, epf_no, payload_json) VALUES (?,?,?,?,?)",
                epf_rows,
            )
            print(f"  inserted {len(epf_rows)} YEPFETF rows for c050")

        db.commit()
        db.close()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    db = sqlite3.connect(SQLITE)
    print(
        "FINAL c028/2021-12:",
        db.execute(
            "SELECT COUNT(*) FROM processed_payslips WHERE company_id='c028' AND period_key='2021-12'"
        ).fetchone()[0],
    )
    epf = db.execute(
        """SELECT emp_id, payload_json FROM processed_payslips
           WHERE company_id='c028' AND period_key='2021-12'"""
    ).fetchall()
    import json as _json

    total = 0.0
    for _, pj in epf:
        p = _json.loads(pj)
        total += float(p.get("epfEmployee") or 0) + float(p.get("epfCompany") or 0)
    print(f"FINAL c028/2021-12 EPF 20% total: {total:.2f} (expected 74965.33)")
    print("companies:", db.execute("SELECT COUNT(*) FROM companies").fetchone()[0])
    print("has c050:", db.execute("SELECT COUNT(*) FROM companies WHERE id='c050'").fetchone()[0])
    db.close()


if __name__ == "__main__":
    main()
