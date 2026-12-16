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
5. **Repository size**: `.mdb` files use Git LFS. GitHub's free LFS quota is 1 GB, so avoid committing new versions of the
   databases often. Old 2018 backups were kept out of the repo for that reason.

## Repository clean-up done on the `development` branch
- Added `.gitattributes` (LFS for `.mdb`, binary rules, CRLF for `.bat`), `.gitignore`, README and helper scripts.
- Kept `ONIT1/` runnable; moved 13 old exe builds, older ReadyPay programs, 10 duplicate/dated/OLD reports, 37 `.topi`
  files and scratch files (TeamViewer, PSD, JPG, setup log) into `archive/`.
- Reports that the newest exe does not reference by name, but which may be loaded through sub-reports or built-up names
  (for example `RptSncQSub`, `RptT9Report`, `RptTimeInOut`), were left in `ONIT1/` on purpose.
- Made the 50-company database the single master `DB/Readypay.mdb` and moved the 49-company copy to `archive/old-databases/` (not merged: the files are diverging copies of the same DB).

