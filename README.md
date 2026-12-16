# Sussex_Onit - ONIT PMS (ReadyPay) payroll system

Compiled **Visual Basic 6** payroll application (ONIT PMS, built on ReadyPay, vendor: Onit Technologies) used by the
Sussex / Ceylinco educational group in Sri Lanka (EPF, ETF, PAYE, bank transfers, payslips, Crystal Reports 8 reports).
The repository holds the **binaries and data only - there is no VB6 source code**.

> **PRIVACY WARNING:** this repo contains real employee, salary and bank data. Keep the GitHub repository **private**.

## Repository layout

| Path | What it is |
|---|---|
| `ONIT1/` | The runnable application folder. Keep its contents together: the exe finds reports, `Reports.mdb` and `Support/` relative to itself. |
| `ONIT1/ONITPMS.exe` | Newest build (file version 1.00.0265). |
| `ONIT1/*.rpt` | Crystal Reports 8 report files. |
| `ONIT1/Reports.mdb` | Temporary reporting tables (not password protected). |
| `ONIT1/Support/` | ActiveX controls / DLLs the app needs (ProtoView OCX, Crystal runtime, MS controls). |
| `ONIT1/Bats/`, `ONIT1/DiskettTransfer/` | Print batch files and bank-transfer text files written by the app. |
| `ONIT1/Bonus/`, `ONIT1/TEMPLATES/`, `ONIT1/Images/` | Bonus tool, Word templates, images. |
| `DB/` | Payroll databases (stored with **Git LFS**), see below. |
| `tools/` | Helper scripts: register controls, launch, choose database. |
| `archive/` | Old exe builds, old/duplicate reports, VSS `.topi` leftovers, scratch files. Not needed to run the app. |
| `docs/ANALYSIS.md` | Findings from the analysis of the files. |

## Databases (`DB/`)

| File | Companies | Notes |
|---|---|---|
| `Readypay_49companies.mdb` | 001 - 049 | Last company: 049 JS PRINTERS & PUBLISHERS. |
| `Readypay_50companies_with_050.mdb` | 001 - 050 | Also has 050 SUSSEX COLLEGE (added 21/07/2020). Activity log runs to 28/01/2022. |

Both are Jet 4 `.mdb` files protected with a database password that the application supplies itself. The app expects a
file called exactly `Readypay.mdb`. Use `tools\Use-Database.bat 49` or `50` to copy one into `ONIT1\Readypay.mdb`.
Never commit `ONIT1\Readypay.mdb` (it is git-ignored) - the master copies are the ones in `DB/`.

## Running it on Windows 10/11

The app is **32-bit**, so it needs the 32-bit ActiveX controls registered.

1. Install Git LFS and clone, or run `git lfs pull`, so the `.mdb` files are real files and not pointers.
2. Right-click `tools\Register-Admin.bat` -> **Run as administrator** (once per PC).
3. Run `tools\Use-Database.bat 50` (or `49`).
4. Run `tools\Launch-ONIT.bat`.
5. First start shows **Configure Database**: choose *Use Microsoft Access*, enter the folder that contains `Readypay.mdb`
   (for example the full path of `ONIT1`), click *Test Connection*, then *Apply*. The app then shows the login screen.
6. Log in with your ONIT PMS user. Credentials are not stored in this repo.

## Notes

- The Xceed Zip library used for the in-app backup feature is **not** in `Support/` (the app still starts without it).
- Updating `ONITPMS.exe`: put the new vendor build in `ONIT1/` and move the previous one to `archive/old-builds/`.
- Vendor builds are issued roughly once a year (see file names in `archive/old-builds/`). No expiry check was found in the
  strings or database; if a newer build is needed, request it from the vendor.
- Four 2018 database backups and a 170 MB `.topi` copy are kept only on the original PC in `archive/local-only/`
  (git-ignored) because of GitHub's 100 MB file limit.
