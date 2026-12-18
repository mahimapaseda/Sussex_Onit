#!/usr/bin/env python3
"""
Direct Jet 3 (.mdb) -> SQLite migration script for ReadyPay / ONIT PMS.
Reads real companies, master lookups, pay codes, employees, bank details (from SalaPay),
and salary increments from DB/Readypay.mdb into webui/data/payroll.db.

Usage:
  python scripts/migrate_mdb.py [path/to/Readypay.mdb]
"""
import datetime
import json
import os
import sqlite3
import struct
import sys

JET_EPOCH = datetime.datetime(1899, 12, 30)
PAGE_SIZE = 2048


class Jet3Reader:
    def __init__(self, path: str):
        with open(path, "rb") as f:
            self.data = f.read()
        self.npages = len(self.data) // PAGE_SIZE
        self.tdef_pages = {}
        self.data_pages_by_tdef = {}
        for pg in range(self.npages):
            off = pg * PAGE_SIZE
            if self.data[off : off + 2] == b"\x01\x01":
                tdef = struct.unpack_from("<I", self.data, off + 4)[0]
                self.data_pages_by_tdef.setdefault(tdef, []).append(pg)

    def _read_tdef_bytes(self, pg: int) -> bytes:
        chunks = []
        cur = pg
        seen = set()
        while cur and cur not in seen and cur < self.npages:
            seen.add(cur)
            off = cur * PAGE_SIZE
            if self.data[off : off + 2] != b"\x02\x01":
                break
            nxt = struct.unpack_from("<I", self.data, off + 4)[0]
            chunks.append(self.data[off + 8 : off + PAGE_SIZE])
            cur = nxt
        return b"".join(chunks)

    def parse_tdef(self, pg: int):
        if pg in self.tdef_pages:
            return self.tdef_pages[pg]
        raw = self._read_tdef_bytes(pg)
        row_count = struct.unpack_from("<I", raw, 4)[0]
        num_var_cols = struct.unpack_from("<H", raw, 15)[0]
        num_cols = struct.unpack_from("<H", raw, 17)[0]
        num_real_idx = struct.unpack_from("<I", raw, 23)[0]
        pos = 35 + num_real_idx * 8
        cols = []
        for _ in range(num_cols):
            ctype = raw[pos]
            col_id = struct.unpack_from("<H", raw, pos + 1)[0]
            var_off = struct.unpack_from("<H", raw, pos + 3)[0]
            flags = raw[pos + 13]
            fixed_off = struct.unpack_from("<H", raw, pos + 14)[0]
            col_len = struct.unpack_from("<H", raw, pos + 16)[0]
            cols.append(
                {
                    "type": ctype,
                    "col_id": col_id,
                    "var_off": var_off,
                    "fixed": bool(flags & 0x01),
                    "fixed_off": fixed_off,
                    "len": col_len,
                    "name": "",
                }
            )
            pos += 18
        for c in cols:
            nlen = raw[pos]
            pos += 1
            c["name"] = raw[pos : pos + nlen].decode("latin-1", errors="replace")
            pos += nlen
        res = {"row_count": row_count, "num_cols": num_cols, "num_var_cols": num_var_cols, "cols": cols}
        self.tdef_pages[pg] = res
        return res

    def iter_rows(self, tdef_pg: int):
        td = self.parse_tdef(tdef_pg)
        cols = td["cols"]
        for pg in self.data_pages_by_tdef.get(tdef_pg, []):
            base = pg * PAGE_SIZE
            nrow = struct.unpack_from("<H", self.data, base + 8)[0]
            offs = [struct.unpack_from("<H", self.data, base + 10 + r * 2)[0] for r in range(nrow)]
            for r, raw_off in enumerate(offs):
                if raw_off & 0xC000:
                    continue
                start = raw_off & 0x0FFF
                end = PAGE_SIZE if r == 0 else (offs[r - 1] & 0x0FFF)
                if end <= start + 2:
                    continue
                rec = self.data[base + start : base + end]
                if len(rec) < 2:
                    continue
                ncol = rec[0]
                null_bytes = (ncol + 7) // 8
                if len(rec) < 1 + null_bytes:
                    continue
                null_map = rec[-null_bytes:]

                def is_null(col_idx: int) -> bool:
                    byte_i = col_idx // 8
                    bit_i = col_idx % 8
                    if byte_i >= len(null_map):
                        return True
                    return not bool(null_map[byte_i] & (1 << bit_i))

                vmap = {}
                if td["num_var_cols"] > 0 and len(rec) > null_bytes + 2:
                    vcount = rec[-null_bytes - 1]
                    num_jumps = (len(rec) - 1) // 256
                    if 0 < vcount <= td["num_var_cols"] + 2 and null_bytes + 2 + num_jumps + vcount <= len(rec):
                        jumps = [rec[-null_bytes - 2 - j] for j in range(num_jumps)]
                        voffs = [rec[-null_bytes - 2 - num_jumps - i] for i in range(vcount + 1)]
                        adj = [vo + sum(256 for jb in jumps if vi >= jb) for vi, vo in enumerate(voffs)]
                        for vi in range(vcount):
                            s0, e0 = adj[vi], adj[vi + 1]
                            if 0 <= s0 <= e0 <= len(rec):
                                vmap[vi] = rec[s0:e0]

                row = {}
                for idx, c in enumerate(cols):
                    name = c["name"]
                    ctype = c["type"]
                    if ctype == 1:
                        row[name] = not is_null(idx)
                        continue
                    if is_null(idx):
                        row[name] = None
                        continue
                    if c["fixed"]:
                        fo = 1 + c["fixed_off"]
                        if fo + c["len"] > len(rec):
                            row[name] = None
                            continue
                        raw_v = rec[fo : fo + c["len"]]
                        if ctype == 2:
                            row[name] = raw_v[0]
                        elif ctype == 3:
                            row[name] = struct.unpack_from("<h", raw_v, 0)[0]
                        elif ctype == 4:
                            row[name] = struct.unpack_from("<i", raw_v, 0)[0]
                        elif ctype == 5:
                            row[name] = struct.unpack_from("<q", raw_v, 0)[0] / 10000.0
                        elif ctype == 6:
                            row[name] = struct.unpack_from("<f", raw_v, 0)[0]
                        elif ctype == 7:
                            row[name] = struct.unpack_from("<d", raw_v, 0)[0]
                        elif ctype == 8:
                            days = struct.unpack_from("<d", raw_v, 0)[0]
                            try:
                                row[name] = (JET_EPOCH + datetime.timedelta(days=days)).strftime("%Y-%m-%d")
                            except Exception:
                                row[name] = None
                        else:
                            row[name] = raw_v.hex()
                    else:
                        vb = vmap.get(c["var_off"], b"")
                        if ctype in (10, 12):
                            row[name] = vb.decode("latin-1", errors="replace").rstrip("\x00").strip()
                        else:
                            row[name] = vb
                yield row


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    webui_dir = os.path.dirname(script_dir)
    repo_dir = os.path.dirname(webui_dir)
    mdb_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(repo_dir, "DB", "Readypay.mdb")
    sqlite_path = os.path.join(webui_dir, "data", "payroll.db")

    if not os.path.exists(mdb_path):
        print(f"MDB not found: {mdb_path}")
        sys.exit(1)
    if not os.path.exists(sqlite_path):
        print(f"SQLite DB not found: {sqlite_path} (start webui once first)")
        sys.exit(1)

    print(f"Reading Jet 3 database: {mdb_path}")
    r = Jet3Reader(mdb_path)
    table_map = {}
    for o in r.iter_rows(2):
        if o.get("Type") == 1 and o.get("Name") and not str(o["Name"]).startswith("MSys"):
            table_map[str(o["Name"])] = int(o["Id"])

    # 1. Companies
    reg_by_comp = {}
    for row in r.iter_rows(table_map["CompRegistDetails"]):
        cc = str(row.get("CompCode") or "").strip().zfill(3)
        if cc:
            reg_by_comp[cc] = row

    aldd_rows = list(r.iter_rows(table_map["ALDDMF00"]))
    ot_rows = list(r.iter_rows(table_map["OTIMMF00"]))
    ot_comps = {str(x.get("COMPCODE") or x.get("CompCode") or "").strip().zfill(3) for x in ot_rows}
    loan_comps = {
        str(x.get("CompCode") or "").strip().zfill(3)
        for x in aldd_rows
        if "LOAN" in str(x.get("ALDDNAME") or "").upper()
    }

    companies = []
    for row in r.iter_rows(table_map["COMPMF00"]):
        code = str(row.get("COMPCODE") or "").strip().zfill(3)
        if not code.isdigit():
            continue
        reg = reg_by_comp.get(code, {})
        addr = ", ".join(
            p for p in [row.get("COMPADD1"), row.get("COMPADD2"), row.get("COMPADD3")] if p and str(p).strip()
        )
        companies.append(
            (
                f"c{code}",
                code,
                str(row.get("COMPNAME") or f"Company {code}").strip(),
                addr or "Sri Lanka",
                str(row.get("COMEPFNO") or "N/A").strip(),
                str(row.get("COMETFNO") or "N/A").strip(),
                1 if code in ot_comps or code == "001" else 0,
                1 if code in loan_comps or code == "001" else 0,
                1,
                1 if row.get("boolStampDuty", True) else 0,
                str(reg.get("BankCode") or "7010").strip(),
                str(reg.get("BranchCode") or "001").strip(),
                str(reg.get("AccNo") or "").strip(),
                str(reg.get("szSignatory") or "Director - Finance").strip(),
                str(reg.get("szDesignation") or "Authorised Signatory").strip(),
            )
        )

    # 2. MASTER lookups (departments, designations, grades, cost_centres)
    master_lookup = {}  # (comp_code, trnstype, code) -> desc
    depts_by_code = {}
    grades_by_code = {}
    costs_by_code = {}
    for row in r.iter_rows(table_map["MASTER"]):
        cc = str(row.get("CompCode") or "").strip().zfill(3)
        tt = str(row.get("TRNSTYPE") or "").strip().upper()
        cd = str(row.get("CODE") or "").strip()
        desc = str(row.get("DESC") or "").strip()
        if not cd or not desc:
            continue
        master_lookup[(cc, tt, cd)] = desc
        if tt == "DEPT" and cd not in depts_by_code:
            depts_by_code[cd] = desc
        elif tt == "GRAD" and cd not in grades_by_code:
            grades_by_code[cd] = desc
        elif tt == "COST" and cd not in costs_by_code:
            costs_by_code[cd] = desc

    # 3. Latest bank details per employee from SalaPay
    emp_bank = {}  # (comp_code, emp_code) -> (ym, bank_code, brch_code, acct, tr_type)
    for row in r.iter_rows(table_map["SalaPay"]):
        cc = str(row.get("CompCode") or "").strip().zfill(3)
        ec = str(row.get("EmpCode") or "").strip()
        ym = f"{str(row.get('SYear') or '0000').zfill(4)}-{str(row.get('SMonth') or '00').zfill(2)}"
        key = (cc, ec)
        prev = emp_bank.get(key)
        if not prev or ym >= prev[0]:
            emp_bank[key] = (
                ym,
                str(row.get("BankCode") or "").strip(),
                str(row.get("BrchCode") or "").strip(),
                str(row.get("AccountNo") or "").strip(),
                "Cash" if str(row.get("TrType") or "").upper() == "CASH" else "Bank",
            )

    # Connect SQLite
    conn = sqlite3.connect(sqlite_path)
    cur = conn.cursor()
    bank_code_to_id = {str(code): str(bid) for bid, code in cur.execute("SELECT id, code FROM banks").fetchall()}

    # 4. Pay codes from ALDDMF00 (deduplicated)
    pay_codes = {}
    for row in aldd_rows:
        code = str(row.get("ALDDCODE") or "").strip()
        name = str(row.get("ALDDNAME") or "").strip()
        if not code or not name or code in pay_codes:
            continue
        ptype = "Deduction" if str(row.get("ALDDTYPE") or "").upper() == "D" else "Earning"
        pay_codes[code] = (
            f"k-{code}",
            code,
            name,
            ptype,
            1 if row.get("ALDDTAX") else 0,
            1 if row.get("ALDDEPF") else 0,
            1 if row.get("ALDDEPF") else 0,
            len(pay_codes) + 1,
        )

    # 5. Employees from PMASMF00
    employees = []
    seen_emp_ids = set()
    for row in r.iter_rows(table_map["PMASMF00"]):
        cc = str(row.get("COMPCODE") or "").strip().zfill(3)
        ec = str(row.get("EMPCODE") or "").strip()
        if not cc.isdigit() or not ec:
            continue
        comp_id = f"c{cc}"
        emp_id = f"{comp_id}-e{ec}"
        if emp_id in seen_emp_ids:
            continue
        seen_emp_ids.add(emp_id)

        surname = str(row.get("SURNAME") or "").strip()
        fstname = str(row.get("FSTNAME") or "").strip()
        full_name = f"{fstname} {surname}".strip() or f"Employee {ec}"
        addr = ", ".join(p for p in [row.get("ADD1"), row.get("ADD2"), row.get("ADD3")] if p and str(p).strip())

        dept_cd = str(row.get("DEPTCODE") or "").strip()
        desg_cd = str(row.get("DESGCODE") or "").strip()
        grad_cd = str(row.get("GRADCODE") or "").strip()
        cat_cd = str(row.get("CATECODE") or "").strip()
        cost_cd = str(row.get("COSTCENTER") or "").strip()

        dept = master_lookup.get((cc, "DEPT", dept_cd)) or depts_by_code.get(dept_cd) or dept_cd or "General"
        desg = master_lookup.get((cc, "DESG", desg_cd)) or desg_cd or "Staff"
        grad = master_lookup.get((cc, "GRAD", grad_cd)) or grades_by_code.get(grad_cd) or grad_cd or "Standard"
        cat = master_lookup.get((cc, "CATE", cat_cd)) or (cat_cd if cat_cd and cat_cd != "N/A" else "Permanent")
        cost = master_lookup.get((cc, "COST", cost_cd)) or (cost_cd if cost_cd and cost_cd != "N/A" else "")

        flag = str(row.get("EMPFLAG") or "").strip().upper()
        status = "Active" if flag == "A" else ("New" if flag == "N" else "Resigned")

        tax_schm = str(row.get("TAXSCHM") or "").strip().upper()
        tax_dir = "Exempt" if tax_schm == "N" else ("Secondary" if tax_schm == "S" else "Primary")

        _, b_code, br_code, acct, pay_method = emp_bank.get((cc, ec), ("", "", "", "", "Bank"))
        bank_id = bank_code_to_id.get(b_code, "b1" if b_code else "")

        employees.append(
            (
                emp_id,
                comp_id,
                ec,
                full_name,
                str(row.get("IDENTY") or "N/A").strip(),
                str(row.get("TELE") or "").strip(),
                "",
                addr,
                dept,
                desg,
                grad,
                cat,
                cost,
                status,
                str(row.get("JOINED") or "2010-01-01"),
                float(row.get("BSAL") or 0.0),
                float(row.get("ALLEPF") or 0.0),
                bank_id,
                br_code,
                acct,
                pay_method,
                str(row.get("EPFNO") or ec).strip(),
                tax_dir,
            )
        )

    # 6. Increments
    increments = []
    emp_basic_map = {e[0]: e[15] for e in employees}
    for idx, row in enumerate(r.iter_rows(table_map["Increments"])):
        cc = str(row.get("COMPCODE") or "").strip().zfill(3)
        ec = str(row.get("EMPCODE") or "").strip()
        emp_id = f"c{cc}-e{ec}"
        if emp_id not in emp_basic_map:
            continue
        inc_amt = float(row.get("InCrement") or 0.0)
        cur_basic = emp_basic_map[emp_id]
        increments.append(
            (
                f"inc-{idx+1}",
                f"c{cc}",
                emp_id,
                max(0.0, cur_basic - inc_amt),
                cur_basic,
                str(row.get("EffDate") or "2010-01-01"),
                1 if row.get("Posted") else 0,
            )
        )

    # 7. Historical No-Pay (TRNNPAY)
    nopay_rows = []
    for idx, row in enumerate(r.iter_rows(table_map["TRNNPAY"])):
        cc = str(row.get("COMPCODE") or "").strip().zfill(3)
        ec = str(row.get("EMPCODE") or "").strip()
        emp_id = f"c{cc}-e{ec}"
        if emp_id not in emp_basic_map:
            continue
        yr = str(row.get("NYEAR") or "").strip().zfill(4)
        mo = str(row.get("NMONTH") or "").strip().zfill(2)
        days = float(row.get("NPAYDAYS") or 0.0)
        if not yr.isdigit() or not mo.isdigit() or days <= 0:
            continue
        nopay_rows.append((f"np-hist-{idx+1}", f"c{cc}", f"{yr}-{mo}", emp_id, days))

    # Period-specific basic from EmpHist (ReadyPay monthly employee snapshot)
    hist_basic = {}
    if "EmpHist" in table_map:
        for row in r.iter_rows(table_map["EmpHist"]):
            cc = str(row.get("CompCode") or row.get("COMPCODE") or "").strip().zfill(3)
            ec = str(row.get("EmpCode") or row.get("EMPCODE") or "").strip()
            yr = str(row.get("EYear") or row.get("EYEAR") or "").strip().zfill(4)
            mo = str(row.get("EMonth") or row.get("EMONTH") or "").strip().zfill(2)
            if not cc.isdigit() or not ec or not yr.isdigit() or not mo.isdigit():
                continue
            try:
                bsal = float(row.get("BasicSalary") or row.get("BSAL") or 0.0)
            except (TypeError, ValueError):
                bsal = 0.0
            if bsal > 0:
                hist_basic[(f"c{cc}-e{ec}", f"{yr}-{mo}")] = bsal

    # 8. Historical Processed Payroll (TRNSALA -> processed_payslips + payroll_periods)
    hist_periods = set()
    hist_payslips = []
    seen_slips = set()
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    for row in r.iter_rows(table_map["TRNSALA"]):
        cc = str(row.get("COMPCODE") or "").strip().zfill(3)
        ec = str(row.get("EMPCODE") or "").strip()
        yr = str(row.get("YEAR") or "").strip().zfill(4)
        mo = str(row.get("MONTH") or "").strip().zfill(2)
        emp_id = f"c{cc}-e{ec}"
        if emp_id not in emp_basic_map or not yr.isdigit() or not mo.isdigit():
            continue
        pkey = f"{yr}-{mo}"
        skey = (f"c{cc}", pkey, emp_id)
        if skey in seen_slips:
            continue
        seen_slips.add(skey)
        hist_periods.add((f"c{cc}", pkey))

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
        tax_tot = float(row.get("TAXTOT") or 0.0)
        bonus = float(row.get("BONUS") or 0.0)
        # Prefer EmpHist basic for that month; else EPF/OT/nopay base; else current master.
        basic = hist_basic.get((emp_id, pkey))
        if not basic or basic <= 0:
            basic = epf_tot or float(row.get("OTTOT") or 0.0) or float(row.get("NPAYTOT") or 0.0) or emp_basic_map[emp_id]
        allowance = max(0.0, gross - basic - ot_amt - bonus)
        nopay_ded = round((basic / 30.0) * np_days, 2) if np_days > 0 else 0.0
        other_ded = max(0.0, tot_ded - epf_em - paye - stamp)
        # Heuristic: remaining "other" deductions after known statutory items are treated as loan/other.
        loan_recovery = 0.0
        extra_deductions = other_ded

        lines = []
        if basic:
            lines.append({"code": "BASIC", "label": "Basic salary", "type": "Earning", "amount": basic})
        if allowance:
            lines.append({"code": "ALLOW", "label": "Allowances", "type": "Earning", "amount": allowance})
        if ot_amt:
            lines.append({"code": "OT", "label": "Overtime", "type": "Earning", "amount": ot_amt})
        if bonus:
            lines.append({"code": "BONUS", "label": "Bonus", "type": "Earning", "amount": bonus})
        lines.append({"code": "GROSS", "label": "Gross pay", "type": "Earning", "amount": gross})
        if nopay_ded:
            lines.append({"code": "NOPAY", "label": f"No-pay ({np_days} days)", "type": "Deduction", "amount": nopay_ded})
        if epf_em:
            lines.append({"code": "EPF8", "label": "EPF (8%)", "type": "Deduction", "amount": epf_em})
        if paye:
            lines.append({"code": "PAYE", "label": "PAYE", "type": "Deduction", "amount": paye})
        if stamp:
            lines.append({"code": "STAMP", "label": "Stamp duty", "type": "Deduction", "amount": stamp})
        if extra_deductions:
            lines.append({"code": "OTHER", "label": "Other deductions", "type": "Deduction", "amount": extra_deductions})
        lines.append({"code": "NET", "label": "Net pay", "type": "Earning", "amount": nett})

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
            "taxableGross": tax_tot,
            "epfEmployee": epf_em,
            "epfCompany": epf_co,
            "etf": etf,
            "paye": paye,
            "stampDuty": stamp,
            "loanRecovery": loan_recovery,
            "extraDeductions": extra_deductions,
            "deductions": tot_ded,
            "net": nett,
            "lines": lines,
        }
        hist_payslips.append((f"c{cc}", pkey, emp_id, json.dumps(payload), now_iso))

    # 9. Historical EPF/ETF & Tax ledgers (YEPFETF, YTaxSnc)
    hist_epf = []
    for row in r.iter_rows(table_map["YEPFETF"]):
        cc = str(row.get("COMPCODE") or "").strip().zfill(3)
        ec = str(row.get("EMPCODE") or "").strip()
        yr = str(row.get("TYEAR") or "").strip()
        if not cc.isdigit() or not ec or not yr:
            continue
        hist_epf.append((f"c{cc}", yr, f"c{cc}-e{ec}", str(row.get("EPFNO") or ""), json.dumps(row, default=str)))

    hist_tax = []
    for row in r.iter_rows(table_map["YTaxSnc"]):
        cc = str(row.get("COMPCODE") or "").strip().zfill(3)
        ec = str(row.get("EMPCODE") or "").strip()
        yr = str(row.get("FYEAR") or "").strip()
        if not cc.isdigit() or not ec or not yr:
            continue
        hist_tax.append((f"c{cc}", yr, f"c{cc}-e{ec}", json.dumps(row, default=str)))

    # 10. Payslip print sequence (PaySlipSeq)
    seq_labels = []
    seen_seq = set()
    seq_rows = sorted(
        [row for row in r.iter_rows(table_map["PaySlipSeq"]) if row.get("Print") and row.get("ALDDNAME")],
        key=lambda x: int(x.get("PrintOrder") or 999),
    )
    for row in seq_rows:
        lbl = str(row.get("ALDDNAME") or "").strip()
        if lbl and lbl not in seen_seq:
            seen_seq.add(lbl)
            seq_labels.append(lbl)
            if len(seq_labels) >= 20:
                break

    # Write to SQLite transactionally
    cur.execute(
        """CREATE TABLE IF NOT EXISTS historical_epf_etf (
            company_id TEXT NOT NULL,
            tax_year TEXT NOT NULL,
            emp_id TEXT NOT NULL,
            epf_no TEXT NOT NULL DEFAULT '',
            payload_json TEXT NOT NULL,
            PRIMARY KEY (company_id, tax_year, emp_id)
        )"""
    )
    cur.execute(
        """CREATE TABLE IF NOT EXISTS historical_tax (
            company_id TEXT NOT NULL,
            tax_year TEXT NOT NULL,
            emp_id TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            PRIMARY KEY (company_id, tax_year, emp_id)
        )"""
    )
    cur.execute("PRAGMA foreign_keys = OFF")
    cur.execute("BEGIN")
    try:
        for tbl in ["historical_tax", "historical_epf_etf", "processed_payslips", "payroll_periods", "increments", "loans", "nopay_postings", "overtime_postings", "period_postings", "employees", "pay_codes", "master_items", "companies"]:
            cur.execute(f"DELETE FROM {tbl}")

        if seq_labels:
            cur.execute("DELETE FROM payslip_order")
            cur.executemany(
                "INSERT INTO payslip_order (position, label) VALUES (?, ?)",
                [(i + 1, lbl) for i, lbl in enumerate(seq_labels)],
            )

        cur.executemany(
            """INSERT INTO companies (
                id, code, name, address, epf_no, etf_no,
                has_overtime_codes, has_loan_codes, payslip_configured,
                stamp_duty_enabled, bank_code, branch_code, account_no,
                signatory_name, signatory_designation
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            companies,
        )

        master_rows = []
        for cd, desc in depts_by_code.items():
            master_rows.append((f"d-{cd}", "department", cd[:12], desc[:40]))
        for cd, desc in grades_by_code.items():
            master_rows.append((f"g-{cd}", "grade", cd[:12], desc[:40]))
        for cd, desc in costs_by_code.items():
            master_rows.append((f"cc-{cd}", "cost_centre", cd[:12], desc[:40]))
        cur.executemany("INSERT OR IGNORE INTO master_items (id, kind, code, name) VALUES (?,?,?,?)", master_rows)

        cur.executemany(
            "INSERT OR IGNORE INTO pay_codes (id, code, name, type, taxable, epf_liable, etf_liable, sort_order) VALUES (?,?,?,?,?,?,?,?)",
            list(pay_codes.values()),
        )

        cur.executemany(
            """INSERT INTO employees (
                id, company_id, emp_no, name, nic, phone, email, address,
                department, designation, grade, category, cost_centre, status,
                joined, basic, allowance, bank_id, branch, account, payment_method,
                epf_no, tax_direction
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            employees,
        )

        cur.executemany(
            "INSERT INTO increments (id, company_id, emp_id, old_basic, new_basic, effective, applied) VALUES (?,?,?,?,?,?,?)",
            increments,
        )

        cur.executemany(
            "INSERT INTO nopay_postings (id, company_id, period_key, emp_id, days) VALUES (?,?,?,?,?)",
            nopay_rows,
        )

        cur.executemany(
            "INSERT INTO payroll_periods (company_id, period_key, done_steps_json, closed, processed_at, closed_at) VALUES (?,?,?,?,?,?)",
            [(cc, pk, '["postings","process","reports","monthend"]', 1, now_iso, now_iso) for cc, pk in hist_periods],
        )

        cur.executemany(
            "INSERT INTO processed_payslips (company_id, period_key, emp_id, payload_json, calculated_at) VALUES (?,?,?,?,?)",
            hist_payslips,
        )

        cur.executemany(
            "INSERT OR IGNORE INTO historical_epf_etf (company_id, tax_year, emp_id, epf_no, payload_json) VALUES (?,?,?,?,?)",
            hist_epf,
        )

        cur.executemany(
            "INSERT OR IGNORE INTO historical_tax (company_id, tax_year, emp_id, payload_json) VALUES (?,?,?,?)",
            hist_tax,
        )

        cur.execute(
            "INSERT INTO audit_logs (username, company_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)",
            (
                "SYSTEM",
                None,
                "MIGRATE_MDB",
                f"Cloned {len(companies)} companies, {len(employees)} employees, {len(hist_payslips)} historical payslips, {len(nopay_rows)} no-pay records, {len(hist_epf)} EPF/ETF ledgers, {len(hist_tax)} tax ledgers from {os.path.basename(mdb_path)}.",
                datetime.datetime.now(datetime.timezone.utc).isoformat(),
            ),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise

    # 11. Clone ALL remaining non-empty user tables into legacy_<TableName> for 100% data parity
    already_mapped = {
        "COMPMF00",
        "CompRegistDetails",
        "PMASMF00",
        "MASTER",
        "ALDDMF00",
        "Increments",
        "TRNNPAY",
        "TRNSALA",
        "YEPFETF",
        "YTaxSnc",
        "PaySlipSeq",
    }
    legacy_counts = {}
    cur.execute("BEGIN")
    try:
        for tname, tid in sorted(table_map.items()):
            if tname in already_mapped:
                continue
            safe_tbl = "legacy_" + "".join(ch if ch.isalnum() or ch == "_" else "_" for ch in tname)
            td = r.parse_tdef(tid)
            col_names = [c["name"] for c in td["cols"] if c["name"]]
            if not col_names:
                continue
            # Deduplicate column names if any
            seen_c = {}
            unique_cols = []
            for cn in col_names:
                cnt = seen_c.get(cn, 0) + 1
                seen_c[cn] = cnt
                unique_cols.append(cn if cnt == 1 else f"{cn}_{cnt}")

            cur.execute(f'DROP TABLE IF EXISTS "{safe_tbl}"')
            col_defs = ", ".join(f'"{cn}" TEXT' for cn in unique_cols)
            cur.execute(f'CREATE TABLE "{safe_tbl}" ({col_defs})')

            placeholders = ", ".join("?" for _ in unique_cols)
            ins_sql = f'INSERT INTO "{safe_tbl}" VALUES ({placeholders})'
            batch = []
            total_t = 0
            for row in r.iter_rows(tid):
                vals = []
                for orig_cn in col_names:
                    v = row.get(orig_cn)
                    if v is None:
                        vals.append(None)
                    elif isinstance(v, bytes):
                        vals.append(v.hex())
                    elif isinstance(v, bool):
                        vals.append("1" if v else "0")
                    else:
                        vals.append(str(v))
                batch.append(tuple(vals))
                if len(batch) >= 5000:
                    cur.executemany(ins_sql, batch)
                    total_t += len(batch)
                    batch.clear()
            if batch:
                cur.executemany(ins_sql, batch)
                total_t += len(batch)
            if total_t > 0:
                legacy_counts[tname] = total_t
            else:
                cur.execute(f'DROP TABLE IF EXISTS "{safe_tbl}"')

        cur.execute(
            "INSERT INTO audit_logs (username, company_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)",
            (
                "SYSTEM",
                None,
                "CLONE_ALL_LEGACY_TABLES",
                f"Cloned {len(legacy_counts)} additional legacy tables ({sum(legacy_counts.values())} total rows) from {os.path.basename(mdb_path)}.",
                datetime.datetime.now(datetime.timezone.utc).isoformat(),
            ),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cur.execute("PRAGMA foreign_keys = ON")
        conn.close()

    print(
        f"SUCCESS: Imported {len(companies)} companies, {len(employees)} employees, {len(hist_payslips)} historical payslips, "
        f"{len(nopay_rows)} no-pay rows, {len(hist_epf)} EPF/ETF ledgers, {len(hist_tax)} tax ledgers"
    )
    print(f"AND cloned {len(legacy_counts)} remaining legacy tables ({sum(legacy_counts.values())} rows):")
    for k, v in sorted(legacy_counts.items(), key=lambda x: -x[1])[:20]:
        print(f"  legacy_{k}: {v} rows")


if __name__ == "__main__":
    main()
