# Sussex PMS - payroll management system (built on ONIT PMS / ReadyPay)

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
| `DB/` | The master payroll database `Readypay.mdb` (stored with **Git LFS**), see below. |
| `tools/` | Helper scripts: register controls, launch, choose database. |
| `archive/` | Old exe builds, old/duplicate reports, VSS `.topi` leftovers, scratch files. Not needed to run the app. |
| `docs/ANALYSIS.md` | Findings from the analysis of the files. |
| `webui/` | Self-owned replacement: **Next.js 16 + SQLite** payroll web app (statutory engine, postings, process, month end, 40 reports, exports) with a `.mdb` -> SQLite migration script (`webui/scripts/migrate_mdb.py`). See `webui/README.md`. |

## Database (`DB/`)

There is now **one master database**: `DB/Readypay.mdb` (stored with **Git LFS**). It has companies 001 - 050, including
050 SUSSEX COLLEGE (added 21/07/2020); its activity log runs to 28/01/2022.

The older copy with only companies 001 - 049 is kept in `archive/old-databases/Readypay_49companies.mdb`.
**Important:** the two MDBs diverge by company. Archive_49 has fuller 2019–2021 history for many companies
(e.g. Kegalle 028 / Dec 2021 = 23 paid, EPF 20% = 74,965.33). Master_50 has fuller 2019–2021 for others
(004, 008, 017, 024, 027, 039, 041, 047) plus company 050. Sussex PMS remigrates from archive_49, merges
master gaps (`webui/scripts/merge_master_gaps.py`), then appends 050
(`webui/scripts/remigrate_with_history.py`). If you get the client's live `Readypay.mdb`, replace
`DB/Readypay.mdb` with it and remigrate.

### Desktop auto-update
The Electron app checks GitHub Releases (WishSync-style): **Help → Check for Updates**, or
**Setup → Database & audit log → Check for updates**. It downloads `Sussex-PMS-Setup-*.exe`, verifies
SHA-256 when published, runs the installer, and quits so files can be replaced. Private releases need a
GitHub token (embedded at build time from `gh auth token` / `GITHUB_TOKEN`).

The file is a Jet 4 `.mdb` protected with a database password that the application supplies itself. The app expects a file
called exactly `Readypay.mdb`: `tools\Use-Database.bat` copies the master into `ONIT1\Readypay.mdb` (git-ignored, never commit it).
## Sussex PMS desktop app (Electron) - current version

`desktop/` wraps the new web app (`webui/`) in an Electron shell and builds a single Windows installer,
**`Sussex-PMS-Setup-<version>.exe`**: one click, no admin rights, installs per user, Desktop + Start Menu shortcut.
It bundles the production server and the full migrated database (all 50 companies, 159,862 historical payslips); the first start
copies it to `%APPDATA%\Sussex PMS\data\payroll.db` (never overwritten, kept on uninstall).
Build: `cd desktop && npm install && npm run dist` (builds `webui`, snapshots `webui/data/payroll.db`, packs the installer into `desktop/dist`).

## Legacy VB6 installer (old software, no longer released)

Download **`Sussex-PMS-Setup-1.5.0.exe`** from the GitHub release and run it as administrator. It installs the app to `C:\ONIT1` with
all support controls, registers the 32-bit ActiveX controls, installs the full master database (`Readypay.mdb`, all 50 companies,
real data) and creates Desktop / Start Menu shortcuts that start the app already configured. An existing `Readypay.mdb` in the
install folder is never overwritten and is kept on uninstall. Rebuild with Inno Setup: `ISCC installer\ONITPMS.iss`.

### Web UI one-file installer

`Sussex-PMS-Web-Setup-1.5.0.exe` installs the new web app (bundled Node 22 + production build) to `C:\ONIT-Web` together with the full
migrated `payroll.db` (all 50 companies, 159,862 historical payslips, all legacy tables). The shortcut starts it on
http://localhost:3000 (this PC only). Existing `data\payroll.db` is never overwritten. Build script: `installer-web\ONITWeb.iss`.

## Running it on Windows 10/11 (manual)

The app is **32-bit**, so it needs the 32-bit ActiveX controls registered.

1. Install Git LFS and clone, or run `git lfs pull`, so the `.mdb` files are real files and not pointers.
2. Right-click `tools\Register-Admin.bat` -> **Run as administrator** (once per PC).
3. Run `tools\Use-Database.bat` (copies the master database into `ONIT1`).
4. Run `tools\Launch-ONIT.bat`.
5. First start shows **Configure Database**: choose *Use Microsoft Access*, enter the folder that contains `Readypay.mdb`
   (for example the full path of `ONIT1`), click *Test Connection*, then *Apply*. The app then shows the login screen.
6. Log in with your ONIT PMS user. Credentials are not stored in this repo.

## Notes

- The Xceed Zip library used for the in-app backup feature is **not** in `Support/` (the app still starts without it).
- Updating `ONITPMS.exe`: put the new vendor build in `ONIT1/` and move the previous one to `archive/old-builds/`.
- Vendor builds are issued roughly once a year (see file names in `archive/old-builds/`). No expiry check was found in the
  strings or database; if a newer build is needed, request it from the vendor.
- The older 2018 database backups (`archive/old-databases/Readypay02102018.mdb`, `Readypay24042018.mdb`,
  `Readypay28022018.mdb`, `Reports10042018.mdb`) and the 170 MB `archive/vss-topi/New Tax Updates 23042018/Readypay.mdb.topi`
  are now tracked with **Git LFS** (they came from the original `main` branch). Together they add about 677 MB of LFS storage,
  so a GitHub LFS data pack is needed (the free quota is 1 GB).
- The `main` branch was merged into `development`. The files on `main` were the original, unorganised copy of this folder; they
  are in `archive/` and `ONIT1/` here with the same content (verified by hash).

