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

    # Write to SQLite transactionally
    cur.execute("PRAGMA foreign_keys = OFF")
    cur.execute("BEGIN")
    try:
        for tbl in ["processed_payslips", "payroll_periods", "increments", "loans", "nopay_postings", "overtime_postings", "period_postings", "employees", "pay_codes", "master_items", "companies"]:
            cur.execute(f"DELETE FROM {tbl}")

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

        cur.execute(
            "INSERT INTO audit_logs (username, company_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)",
            (
                "SYSTEM",
                None,
                "MIGRATE_MDB",
                f"Cloned {len(companies)} companies, {len(employees)} employees, {len(pay_codes)} pay codes, {len(increments)} increments from {os.path.basename(mdb_path)}.",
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

    print(f"SUCCESS: Imported {len(companies)} companies, {len(employees)} employees, {len(master_rows)} master items, {len(pay_codes)} pay codes, {len(increments)} increments into {sqlite_path}")


if __name__ == "__main__":
    main()
