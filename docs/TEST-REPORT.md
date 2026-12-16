# ONIT PMS - functional test report (read-only)

| | |
|---|---|
| Date | 16 Dec 2026 |
| Application | ONITPMS.exe v1.00.0265 (VB6, Crystal Reports 8, ProtoView OCX suite) |
| OS | Windows 11 (10.0.26300), 32-bit app on 64-bit Windows |
| Data | `DB/Readypay.mdb` (single master, 50 companies), tested on a **working copy** outside the repo |
| Company / period | 046 CEYLINCO SUSSEX COLLEGE HEAD OFFICE ASD, December 2010 (the last month stored in the DB) |
| Login | an existing application user (credentials are not recorded in this repo) |
| Method | Black-box UI test: menus opened, report previews generated. **No data-changing function was run.** |

## 1. Scope and safety

Tested:
- Every non-destructive menu screen (Setup, Postings, Reports, View/Edit, Tools, Help).
- All 40 entries of **Reports > System Reports** (Preview only, default selection "All", Dec 2010).

**Not tested on purpose** (they change data or the machine): Payroll Process, Month End, Auto Post, Update Basic (salary), Delete Registry, Backup/Restore Database, Setup > Exit, adding/editing/deleting employees or codes, creating diskette/EPF/ETF files, printing to a physical printer.

Integrity check: after the test, the working DB was compared with the backup taken before the test. 7 of 47,923 pages differ (header, system and 4 pages at the end of the file, which is the login / activity log). No business table was changed.

**Calculation correctness (PAYE, EPF 8% / 12%, ETF 3%, net pay) was NOT verified.** The reports render, but that is not the same as the numbers being right. That needs a reference payslip or tax computation from the client.

## 2. Summary

| Result | Count |
|---|---|
| Menu screens OK | 26 |
| Menu screens with a problem | 4 (needs setup / access denied: 3 more) |
| Reports that produced output | 26 |
| Reports that failed with a run-time error | 3 |
| Reports that did nothing (no viewer, no message) | 10 |
| Reports that need setup first | 1 |

Most important findings:

1. **No error handling: any run-time error kills the whole application** (B1).
2. **8 report templates (.rpt) that the program refers to do not exist** in any build in the repo (B2).
3. **`Crystal.CRPE.Application` was not registered by the old setup**; every report died with error 429 until `cpeaut32.dll` was registered (B3, fixed in `tools/Register-Admin.bat`).
4. **Employee Setup Wizard: answering Yes to "exit the wizard" terminates the application** (B4).
5. **Payee Tax Part2 fails**: INSERT into a temp table with a field `TYEAR` that is not in `Reports.mdb` (B5).

Source code is not available, so everything marked "needs vendor / source" can only be fixed by the original developer (ONIT) or by rebuilding the program. Items marked "repo fix" can be fixed in this repo.

## 3. Defects

Severity: **High** = blocks a business function or loses the session. **Medium** = wrong behaviour with a workaround. **Low** = cosmetic / informational.

| ID | Sev. | Defect | How to reproduce | Fix |
|---|---|---|---|---|
| B1 | High | Unhandled VB6 run-time errors show an "ONITPMS" error box. Clicking OK ends the program. Observed: `80040e07` (blank month), `20507`, `80040e14`, `5`, `429`. | See B2, B3, B5, B6, B7. | Needs vendor / source |
| B2 | High | Missing report files: `GratuityListing.rpt`, `LoanSchedule.rpt`, `NegSalary.rpt`, `NoPayListing.rpt`, `CashPaymentList.rpt`, `CoinAnalysisSummary.rpt`, `LoanMotorDocs.rpt`, `RptBankSalaryACLNew.rpt`. They are named in `ONITPMS.exe` but not found in `ONIT1/`, `archive/` or the working copy. Effect: Gratuity Listing gives "Run-time error 20507: Invalid file name" and the app exits. Loan Schedule, Negative Salary Report, Nopay Listing and Coin Analysis open nothing and show no message. | Reports > System Reports > Employee Gratuity Listing > Preview. | Get the files from the vendor / the original install, then copy them to `ONIT1/` |
| B3 | High | `Crystal.CRPE.Application` (`cpeaut32.dll`) is in `ONIT1/Support` but was not in the registration list. Every report preview gave "Run-time error 429: ActiveX component can't create object". | Fresh machine, Reports > System Reports > any report > Preview. | **Repo fix, done:** `cpeaut32.dll` added to `tools/Register-Admin.bat` |
| B4 | Medium | Setup > Employee Setup Wizard: pressing exit and answering **Yes** to "Are you sure you want to exit the Employee Setup wizard ?" closes the **entire** program, not just the wizard. Reproduced 2 times. Answering No keeps the wizard open. | Setup > Employee Setup Wizard, close the window (X), answer Yes. | Needs vendor / source |
| B5 | High | Payee Tax Part2 Report: "Run-time error -2147217900 (80040e14): The INSERT INTO statement contains the following unknown field name: 'TYEAR'". The report temp table in `Reports.mdb` has no column `TYEAR`. The app then exits. | Reports > System Reports > Tax Reports > Payee Tax Part2 Report > Preview. | Needs vendor (matching `Reports.mdb` schema or exe) |
| B6 | Medium | The Reports form starts with an empty **month** box. Preview then builds a date with month 00: "Syntax error in date in query expression ... `#28/00/2010#`" and the app exits. Should default to the working month or show a validation message. | Open Reports > System Reports, do not choose a month, Preview any report. | Needs vendor / source (workaround: always choose the month first) |
| B7 | Medium | Individual Pay Report with the default selection (All) gives "Run-time error 5: Invalid procedure call or argument". On a second try it opened nothing. Probably needs a single employee, but there is no validation message. | Reports > System Reports > Individual Pay Report > Preview. | Needs vendor / source |
| B8 | Medium | Reports that open nothing and say nothing: Salary Particulars, Salary Increment Letter, Overtime Listing, Less Than 40% Listing, Bank Salary Listing, Employee Increment Details (plus the 4 in B2: Nopay Listing, Loan Schedule, Negative Salary Report, Coin Analysis). Some may legitimately have no data for Dec 2010 (no overtime codes are set up for this company), and Salary Particulars / Increment Letter may need an employee selected. There is no "no records found" message in any case. | Preview each report with default selection. | Needs vendor / source. **Re-test with a company that has data and with an employee selected.** |
| B9 | Low | Menu items Setup > Grade Entitlement and Setup > Cost Centers do nothing (no form opens, no message). Both are enabled in the menu. | Click either item. | Needs vendor / source |
| B10 | Low | Help > Help Contents does nothing. The help is a WinHelp `.HLP` file; WinHelp is not part of Windows 10/11. | Help > Help Contents. | Convert to CHM, or install the WinHelp viewer |
| B11 | Low | Every login shows "This system does not support screen resolution you have setup. Please change your screen resolution to 800*600". The program still runs at 2880x1600. | Start and log in. | Needs vendor (remove the hard-coded check) |
| B12 | Low | `XceedZip.dll` (zip component) is in the old setup log but **not** in the repo. Features that zip files (diskette/EPF transfer archives, backup) were not exercised and may fail. | Not tested. | Get the DLL from the original installer |
| B13 | Info | Tools > Security, Reports > EPF Diskette Transfer Monthly: "You Don't Have Access Rights For This Facility. Please contact Onit IT". Looks like a user-right check for the test user, not a bug. | Open the item as the test user. | n/a |
| B14 | Info | Postings > Over time / Loans: "Overtime Codes / Loan Codes are not available for this company. Please setup ... to continue". This is a setup requirement of company 046. | Open the item. | n/a |
| B15 | Info | Reconciliation Report: "Please setup the payslip before printing Reconciliation". Needs a payslip configuration for the company. | Reports > Payroll Reports > Reconciliation Report. | n/a (setup) |
| B16 | Info | Cosmetic: "User Defined Reports" holds 12 placeholder entries named `Bn` / `bn`. Typos: "Diskette Tranfer", form title "EPF  ETF History"; Summary Reports opens a window titled "Payroll Register"; several viewer titles are empty or just "2". | See Reports form. | Needs vendor / source |

## 4. Menu screens

| Menu | Screen | Result | Notes |
|---|---|---|---|
| Setup | Company | OK | |
| Setup | Master Codes | OK | |
| Setup | Earnings And Deductions | OK | |
| Setup | Loans | OK | |
| Setup | Over Time | OK | |
| Setup | Banks | OK | |
| Setup | Employee Setup Wizard | Problem | B4 |
| Setup | Employee Bank Details | OK | |
| Setup | Employee Tax Directions | OK | |
| Setup | Grade Entitlement | Problem | B9 |
| Setup | Cost Centers | Problem | B9 |
| Setup | PaySlip Order | OK | form "Print Sequence Setup" |
| Postings | Earnings and Deductions | OK | ![](test-screenshots/postings-earnings-deductions.png) |
| Postings | Over time | Needs setup | B14 |
| Postings | No pay | OK | |
| Postings | Loans | Needs setup | B14 ![](test-screenshots/postings-loans.png) |
| Postings | Salary Increments > Increments | OK | ![](test-screenshots/postings-salary-increments.png) |
| Postings | Auto Post, Salary Increments > Update Basic | Not tested | writes data |
| Process | Payroll Process, Month End | Not tested | writes data |
| Reports | System Reports | OK | form opens; see section 5 ![](test-screenshots/reports-form.png) |
| Reports | Diskette Transfer | OK (form only) | ![](test-screenshots/reports-diskette-transfer.png) |
| Reports | ETF Transfer | OK (form only) | |
| Reports | Allowance Transfer | OK (form only) | opens as a separate window |
| Reports | Journal Entry | OK (form only) | opens as a separate window |
| Reports | EPF Transfer | OK (form only) | |
| Reports | EPF Diskette Transfer Monthly | Access denied | B13 |
| View / Edit | EPF and ETF | OK | ![](test-screenshots/viewedit-epf-etf-history.png) |
| View / Edit | Tax | OK | ![](test-screenshots/viewedit-tax-history.png) |
| View / Edit | SNC | OK | ![](test-screenshots/viewedit-snc-history.png) |
| View / Edit | Company Registration | OK | |
| Tools | Security (Manage Users) | OK (form opens) | B13 for some actions |
| Tools | Change Employee Number | OK (form only) | |
| Tools | User Login Information | OK | |
| Tools | Backup Database, Delete Registry | Not tested | writes data / machine |
| Help | Help Contents | Problem | B10 |
| Help | About ONIT PMS | OK | |

The company drop-down lists all 50 companies including 050 SUSSEX COLLEGE (which exists only in the master DB, not in the old 49-company file).

## 5. Reports (Reports > System Reports, Dec 2010, company 046, Preview)

"Rows" is the "Total" shown by the Crystal viewer.

| Group | Report | Result | Rows | Defect |
|---|---|---|---|---|
| Personal | Employee Listing | OK | 21 | |
| Personal | Employee Bank Details | OK | 9 | |
| Personal | Employee Gratuity Listing | **Error 20507, app exits** | - | B2 |
| Personal | Individual Pay Report | **Error 5, app exits** | - | B7 |
| Personal | Salary Particulars | Nothing opens | - | B8 |
| Personal | Salary Increment Letter | Nothing opens | - | B8 |
| Validation | Overtime Listing | Nothing opens | - | B8 |
| Validation | Nopay Listing | Nothing opens | - | B2 |
| Validation | Loan Schedule | Nothing opens | - | B2 |
| Validation | Negative Salary Report | Nothing opens | - | B2 |
| Validation | Less Than 40% Listing | Nothing opens | - | B8 |
| Validation | Bank Salary Listing | Nothing opens | - | B8 |
| Validation | Bank Salary Letter To Bank | OK | - | |
| Payroll | Payroll Register | OK | - | |
| Payroll | Pay Slips | OK | - | |
| Payroll | Department Summary Report | OK | 13 | |
| Payroll | Reconciliation Report | Needs setup | - | B15 |
| Payroll | Company Summary | OK | 11 | |
| Payroll | Summary Reports | OK | - | B16 (title) |
| Payroll | Pay Slips - (Win Xp) | OK | 47 | |
| Payroll | Payroll Register - (Win Xp) | OK | 12 | |
| Payments | Signature List | OK | 8 | |
| Payments | Stamp Summary | OK | 1 | |
| Payments | Coin Analysis | Nothing opens | - | B2 |
| Payments | Bank Summary | OK | 8 | |
| Payments | Bank Letters | OK | 8 | |
| Payments | Cash/Bank Summary | OK | 1 | |
| Payments | Employee Increment Details | Nothing opens | - | B8 |
| EPF & ETF | EPF Bi-Annual Report | OK | 10 | |
| EPF & ETF | ETF Monthly Report | OK | 8 | |
| EPF & ETF | ETF Bi-Annual Report | OK | 10 | |
| EPF & ETF | EPF Monthly Report | OK | 8 | |
| EPF & ETF | EPF Contribution As At Date | OK | 53 | |
| Tax | Payee Tax Part1 Report | OK | 8 | |
| Tax | Payee Tax Part2 Report | **Error 80040e14 (TYEAR), app exits** | - | B5 |
| Tax | Payee Tax Schedule1 Report | OK | 9 | |
| Tax | T10 Report | OK | 9 | |
| Tax | P.A.Y.E Monthly Listing | OK | 10 | |
| Tax | P.A.Y.E Annual Declaration (T9A) | OK | 3 | |
| Tax | Tax List - Bi Annual | OK | 20 | |

Row counts differ between reports (8, 9, 10, 21, 47). That can be legitimate (only employees with a salary, EPF, tax, a bank, and so on), but it was **not** reconciled against the employee list.

Report screenshots are not stored here because they show employee names and salaries.

## 6. Not verified / open questions

- Payroll **calculations** (PAYE, EPF, ETF, net pay). One sample line looked odd to the tester (a 28,000 gross with PAYE 38.00 in Dec 2010) but this cannot be judged without the tax rules for that period.
- All data-changing features (section 1).
- Print to printer, diskette/EPF/ETF file creation, backup and restore.
- Behaviour with a later month or a company that has overtime and loans.
- Whether the "does nothing" reports (B8) work with a proper selection.

## 7. Recommended next steps

1. Get the 8 missing `.rpt` files and the `XceedZip.dll` from the vendor or the original setup disks (B2, B12).
2. Run `tools/Register-Admin.bat` as Administrator on every machine (now includes `cpeaut32.dll`).
3. Ask the vendor about B1, B4, B5, B6 and B7 (crash on error, wizard exit, `TYEAR`, blank month, Individual Pay).
4. Give the tester a reference payslip and a PAYE sheet so the calculations can be checked in a second test round.
5. A write test (Payroll Process, Month End, Posting, Backup/Restore) on a throw-away copy of the DB.

