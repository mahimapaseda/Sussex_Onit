# Analysis of the Sussex_Onit files (December 2026)

## What the project is
- Compiled VB6 (32-bit, `msvbvm60`) payroll application "ONIT PMS" / "ReadyPay", Onit Technologies (Pvt.) Ltd.
- Data store: Microsoft Jet 4.0 (`.mdb`) or SQL Server (`UseSQLServer` registry flag, database name `READYPAYSL`).
- Reports: 72 Crystal Reports 8 `.rpt` files (payslip, PAYE, EPF/ETF, bank letters, disk transfer, T9/T10, SNC and others).
- Settings are stored in `HKCU\Software\VB and VBA Program Settings\ONITPMS` (`Settings\Path`, `EXEPath`, `UseSQLServer`,
  `Configured`, `LastLogin`).

## Executable versions
Newest is `ONIT1/ONITPMS.exe` (1.00.0265). Older builds are in `archive/old-builds/` (1.00.0242 ... 1.00.0264, with dated
names from 30-09-2019 to 05-03-2026). `ReadyPay`, `ReadyBonus`, `ReadyPay1.exe` are much older programs (2002-2018).

## Databases
- `archive/old-databases/Readypay_49companies.mdb` (189 MB): companies 001-049 (older copy, formerly `DB/Readypay.mdb`).
- `DB/Readypay.mdb` (187 MB, master): companies 001-050; log entry "Add New Company - SUSSEX COLLEGE" on 21/07/2020.
- The two files diverge: activity per year differs (the 49-company file has more rows for 2018-2021), but the 50-company
  file's log ends one day later (28/01/2022 vs 27/01/2022). Neither is guaranteed to be the client's live database; get the
  current `Readypay.mdb` from the client if exact figures matter.
- `ONIT1/Reports.mdb` has 71 temporary reporting tables and is not password protected.
- Main databases are password protected; this analysis read company names and the activity log from the raw file only.

## Runtime dependencies (32-bit)
- ProtoView ActiveX Suite 8 (`pv*.ocx`, `PVCalendar`, `PVCombo`, `PVOutlookBar`, `PVTaskPad`, `PVList` ...), `Header.ocx`,
  `MenuHeader.ocx`, `THREED32.OCX`.
- Crystal Reports 8 runtime (`crviewer.dll`, `craxdrt.dll`, `craxddt.dll`, `Crystl32.OCX`, `crpe32.dll`, ...).
- Microsoft controls already on Windows (`MSCOMCTL`, `MSCOMCT2`, `TABCTL32`, `RICHTX32`, `COMDLG32`, `MSMAPI32`, `MSMASK32`,
  `MSDATGRD`, `MSSTDFMT`), Jet 4.0 (`msjet40.dll` in SysWOW64), ADO.
- Missing from the repo: `XceedZip.dll` (backup/zip feature).
- Controls must be registered with the 32-bit `regsvr32` as administrator (`tools/Register-Admin.bat`). A per-user
  registration is not possible because their type libraries cannot be registered without admin rights.

## Expiry / licence
- No expiry or licence-check messages exist in `ONITPMS.exe` strings, and the database has no licence table.
- The only "License Number" strings belong to ProtoView controls.
- A date check, if present, would be compiled code that is not visible in the strings. The newest build opened to the login
  screen with the system date in December 2026. Nothing in this repository modifies or bypasses any vendor licensing.

## Issues and recommendations
1. **Hard-coded SQL Server login**: `ONITPMS.exe` contains the connection string for `READYPAYSL` with user `sa` and a
   plaintext password. If that SQL Server exists, change the password and stop using `sa`.
2. **Sensitive data in git**: real payroll databases, salary advice/pay register text files (`ONIT1/Bats`) and bank transfer
   files (`ONIT1/DiskettTransfer`). Keep the repo private and restrict access.
3. **No source code**: the project cannot be rebuilt. Ask the vendor for the source or at least keep the exact build used in
   production.
4. **Two diverging databases**: decide which is the system of record and archive the other.
5. **Repository size**: `.mdb` files use Git LFS (about 1.2 GB in total including the 2018 backups). GitHub's free LFS quota is
   1 GB, so a data pack is required, and new versions of the databases should not be committed often.
6. **Reports reported as missing**: seven of the eight report templates listed in `docs/TEST-REPORT.md` (B2) exist as
   `archive/vss-topi/*.rpt.topi` (valid Crystal Reports files, older versions). They have not been tested in the application.
   Only `RptBankSalaryACLNew.rpt` is absent.
7. **Report count**: `ONIT1/` contains 62 `.rpt` files (72 including `archive/old-reports`).

## Repository clean-up done on the `development` branch
- Added `.gitattributes` (LFS for `.mdb`, binary rules, CRLF for `.bat`), `.gitignore`, README and helper scripts.
- Kept `ONIT1/` runnable; moved 13 old exe builds, older ReadyPay programs, 10 duplicate/dated/OLD reports, 37 `.topi`
  files and scratch files (TeamViewer, PSD, JPG, setup log) into `archive/`.
- Reports that the newest exe does not reference by name, but which may be loaded through sub-reports or built-up names
  (for example `RptSncQSub`, `RptT9Report`, `RptTimeInOut`), were left in `ONIT1/` on purpose.
- Merged the original `main` branch (one commit, the unorganised copy of the folder) into `development`. All its files exist in
  `development` with identical content except:
  - the four 2018 `.mdb` backups and `New Tax Updates 23042018/Readypay.mdb.topi`, now stored in `archive/` via Git LFS;
  - `ONIT1/Support/setup.rpt` (275 bytes on `main`, 283 bytes on `development`; `development`'s version was kept);
  - `ReadyPay.PDM`, `ReadyPay.TXT`, `ST6UNST.LOG`, `ONIT1/Bats/BIMAL.txt` and `ONIT1/DiskettTransfer/*` differ from `main` only in line
    endings (`development` keeps the byte-exact originals).
  - On `main`, `DB/Readypay.mdb` was the 49-company file and `DB/New folder/Readypay.mdb` the 50-company file; the same two files
    are here as `archive/old-databases/Readypay_49companies.mdb` and `DB/Readypay.mdb`.
- Made the 50-company database the single master `DB/Readypay.mdb` and moved the 49-company copy to `archive/old-databases/` (not merged: the files are diverging copies of the same DB).


## Full repository inventory (v1.1.0 review, December 2026)
| Area | Files | Notes |
|---|---|---|
| ONIT1/ | 217 | 66 DLL, 63 RPT, 32 OCX, 11 OCA, 24 TXT, 6 BAT, templates; runnable legacy app |
| rchive/ | 76 | old exe builds, old DB backups (LFS), duplicate reports, VSS .topi leftovers |
| webui/ | ~68 | Next.js 16 / React 19 / TypeScript + 
ode:sqlite payroll system |
| docs/ | 10 | analysis, functional test report, screenshots |
| 	ools/, DB/ | 3 + 1 | Windows helper scripts; master Readypay.mdb (LFS) |

Checks run for this release: 	sc --noEmit (clean), eslint app lib components (clean), py_compile migrate_mdb.py (OK).
The GitHub repository is **private** (it contains real payroll data); webui/data/ (SQLite DB) is git-ignored.

## Web UI (webui/) status
- Real SQLite backend (webui/data/payroll.db, git-ignored) with auth (scrypt hashes), audit log, effective-dated statutory rates,
  and a payroll engine (EPF/ETF, APIT, stamp duty, overtime, no-pay, loans).
- **New in v1.1.0 - legacy history migration:** scripts/migrate_mdb.py now imports historical no-pay (TRNNPAY), processed
  payroll (TRNSALA -> processed_payslips/periods), EPF/ETF ledgers (YEPFETF -> historical_epf_etf), tax ledgers
  (YTaxSnc -> historical_tax), and clones every other non-empty legacy table into legacy_<Table> for full data parity.
- **New:** GET /api/history?companyId=&periodKey= (authenticated) lazy-loads one period's payslips/no-pay; bootstrap only
  ships data from 2024-01 onward to keep the initial payload small. Reports call loadPeriodHistory before generating, and the
  report year selector now covers 2002-2027.
- Known caveats: default seeded accounts (ADMIN/admin123, DEMO/demo) must be changed before any real use; historical
  payslip asic is estimated from the current employee master, and llowance is derived as gross - basic - overtime.
