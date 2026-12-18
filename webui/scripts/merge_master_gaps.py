#!/usr/bin/env python3
"""
Fill SQLite gaps where master_50 has TRNSALA periods that archive_49 (current base) lacks.
Targets companies like 004/008/017/024/027/039/041/047 (2018-12 .. 2021-12).
"""
from __future__ import annotations

import datetime
import json
import os
import sqlite3
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from migrate_mdb import Jet3Reader

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MASTER = os.path.join(REPO, "DB", "Readypay.mdb")
SQLITE = os.path.join(REPO, "webui", "data", "payroll.db")
SHORT = {"004", "008", "017", "024", "027", "039", "041", "047"}


def tables(r: Jet3Reader):
    m = {}
    for o in r.iter_rows(2):
        if o.get("Type") == 1 and o.get("Name") and not str(o["Name"]).startswith("MSys"):
            m[str(o["Name"])] = int(o["Id"])
    return m


def ym(yr, mo):
    try:
        return f"{int(float(str(yr).strip())):04d}-{int(float(str(mo).strip())):02d}"
    except (TypeError, ValueError):
        return None


def payload_from_row(row, emp_id, basic):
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
    if not basic or basic <= 0:
        basic = epf_tot or float(row.get("OTTOT") or 0.0) or float(row.get("NPAYTOT") or 0.0) or 0.0
    allowance = max(0.0, gross - basic - ot_amt - bonus)
    nopay_ded = round((basic / 30.0) * np_days, 2) if np_days > 0 and basic else 0.0
    other_ded = max(0.0, tot_ded - epf_em - paye - stamp)
    return {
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


def main():
    if not os.path.exists(SQLITE):
        raise SystemExit(f"Missing {SQLITE}")
    print("Reading master", MASTER)
    r = Jet3Reader(MASTER)
    tmap = tables(r)

    db = sqlite3.connect(SQLITE)
    cur = db.cursor()
    existing = {
        (cid, pk): n
        for cid, pk, n in cur.execute(
            "SELECT company_id, period_key, COUNT(*) FROM processed_payslips GROUP BY 1,2"
        )
    }
    emp_basic = {eid: float(b or 0) for eid, b in cur.execute("SELECT id, basic FROM employees")}
    known_emps = set(emp_basic)

    # EmpHist basics from master for short companies
    hist_basic = {}
    if "EmpHist" in tmap:
        for row in r.iter_rows(tmap["EmpHist"]):
            cc = str(row.get("CompCode") or row.get("COMPCODE") or "").strip().zfill(3)
            if cc not in SHORT:
                continue
            ec = str(row.get("EmpCode") or row.get("EMPCODE") or "").strip()
            pk = ym(row.get("EYear") or row.get("EYEAR"), row.get("EMonth") or row.get("EMONTH"))
            if not ec or not pk:
                continue
            try:
                bsal = float(row.get("BasicSalary") or row.get("BSAL") or 0.0)
            except (TypeError, ValueError):
                bsal = 0.0
            if bsal > 0:
                hist_basic[(f"c{cc}-e{ec}", pk)] = bsal

    # Collect master slips for short companies
    master_by_period = defaultdict(list)  # (cc, pk) -> [row]
    for row in r.iter_rows(tmap["TRNSALA"]):
        cc = str(row.get("COMPCODE") or "").strip().zfill(3)
        if cc not in SHORT:
            continue
        pk = ym(row.get("YEAR"), row.get("MONTH"))
        if not pk:
            continue
        master_by_period[(cc, pk)].append(row)

    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    filled = 0
    periods_filled = 0
    stub_emps = 0

    for (cc, pk), rows in sorted(master_by_period.items()):
        cid = f"c{cc}"
        have = existing.get((cid, pk), 0)
        if have >= len(rows):
            continue
        # Replace period with master rows
        cur.execute(
            "DELETE FROM processed_payslips WHERE company_id = ? AND period_key = ?",
            (cid, pk),
        )
        for row in rows:
            ec = str(row.get("EMPCODE") or "").strip()
            emp_id = f"{cid}-e{ec}"
            if emp_id not in known_emps:
                # Stub resigned employee so slip FK / reports can resolve
                cur.execute(
                    """INSERT OR IGNORE INTO employees (
                        id, company_id, emp_no, name, nic, phone, email, address,
                        department, designation, grade, category, cost_centre, status,
                        joined, basic, allowance, bank_id, branch, account, payment_method,
                        epf_no, tax_direction
                    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                    (
                        emp_id,
                        cid,
                        ec,
                        f"Employee {ec}",
                        "N/A",
                        "",
                        "",
                        "",
                        "General",
                        "Staff",
                        "Standard",
                        "Permanent",
                        "",
                        "Resigned",
                        "2010-01-01",
                        float(row.get("EPFTOT") or 0.0),
                        0.0,
                        "",
                        "",
                        "",
                        "Bank",
                        ec,
                        "Primary",
                    ),
                )
                known_emps.add(emp_id)
                emp_basic[emp_id] = float(row.get("EPFTOT") or 0.0)
                stub_emps += 1
            basic = hist_basic.get((emp_id, pk), emp_basic.get(emp_id, 0.0))
            payload = payload_from_row(row, emp_id, basic)
            cur.execute(
                "INSERT INTO processed_payslips (company_id, period_key, emp_id, payload_json, calculated_at) VALUES (?,?,?,?,?)",
                (cid, pk, emp_id, json.dumps(payload), now_iso),
            )
            filled += 1
        cur.execute(
            """INSERT OR IGNORE INTO payroll_periods
               (company_id, period_key, done_steps_json, closed, processed_at, closed_at)
               VALUES (?,?,?,?,?,?)""",
            (cid, pk, '["postings","process","reports","monthend"]', 1, now_iso, now_iso),
        )
        periods_filled += 1
        print(f"  filled {cid} {pk}: {len(rows)} slips (was {have})")

    db.commit()

    # Verify short companies max period
    print("\n=== After merge ===")
    for cc in sorted(SHORT):
        mx = cur.execute(
            "SELECT MAX(period_key), COUNT(*) FROM processed_payslips WHERE company_id=?",
            (f"c{cc}",),
        ).fetchone()
        d21 = cur.execute(
            "SELECT COUNT(*) FROM processed_payslips WHERE company_id=? AND period_key='2021-12'",
            (f"c{cc}",),
        ).fetchone()[0]
        print(f"  c{cc}: max={mx[0]} total_slips={mx[1]} 2021-12={d21}")

    c028 = cur.execute(
        "SELECT COUNT(*) FROM processed_payslips WHERE company_id='c028' AND period_key='2021-12'"
    ).fetchone()[0]
    print(f"  c028/2021-12 still {c028} (expect 23)")
    print(f"Done: {periods_filled} periods, {filled} slips, {stub_emps} stub employees")
    db.close()


if __name__ == "__main__":
    main()
