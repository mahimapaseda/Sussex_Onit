# ONIT PMS - UI redesign prototype (`webui/`)

A **clickable prototype** of a friendlier ONIT PMS interface. It is for reviewing screens and flows with users, not for running payroll.

> **Demo data only.** Every employee, bank account, salary and company in this app is invented. It does **not** read or write `DB/Readypay.mdb`,
> does not calculate real EPF/ETF/PAYE, and does not replace `ONITPMS.exe`. Nothing you enter is saved: it lives in the browser tab.

## Run it

Requires Node.js 20+.

```bash
cd webui
npm install
npm run dev          # http://localhost:3000
```

Sign in with **any** user name and password (the prototype has no accounts).

Other commands:

```bash
npm run build && npm run start   # production build
npm run lint
npx playwright install chromium  # once
npm run test:e2e                 # smoke + accessibility tests (builds and serves on port 3100)
```

## What is in it

| Area | Screens |
|---|---|
| Shell | Same arrangement as the old window so current users feel at home: menu bar (Setup, Postings, Process, Reports, View / Edit, Tools, Help), Company and Month & Year row, and a left **Shortcuts** strip (Company, Employee, Loans, Nopay, Overtime, Reports, Exit). Also login, searchable company switcher, always-set month, `Ctrl+K` command palette, `?` help, light/dark theme |
| Dashboard | Month checklist (Postings, Process, Reports, Month End) with confirm dialogs; Month End needs typing `MONTH END`; key figures |
| Employees | Sortable and filterable list, 5-step add/edit form with inline validation and a safe Cancel that never quits the app |
| Postings | Tabs: Earnings and deductions, Overtime, No pay, Loans, Increments; editable grid, batch total vs entered total, "set up codes" empty states |
| Reports | 40 reports in 6 groups with search and favourites; filter panel with upfront validation; preview, print, CSV; "no records" and "set up needed" states |
| Setup | Company, codes, banks, departments, grades, cost centres, payslip order |

Try company **002 Primary Campus** (no overtime/loan codes, no payslip layout, no employees) and **005/006** to see the empty and set-up states.

## Problems from the old system this is designed to avoid

See `docs/TEST-REPORT.md`. Examples: a blank month that silently fails, reports that print nothing without saying why, a wizard whose Cancel quits the whole app,
and irreversible steps (Month End) with no confirmation.

## Structure

- `app/` - Next.js App Router pages (`(app)` is the signed-in area)
- `components/` - shell, UI kit (`ui/`), employee form, setup editor
- `lib/demo-data.ts` - the invented dataset and report catalogue
- `lib/payroll-demo.ts` - deliberately simple demo calculation
- `lib/report-builder.ts` - mock report layouts
- `lib/store.tsx` - in-memory state (React context)
- `e2e/` - Playwright tests (including axe accessibility checks, light and dark)

Text is English; labels are kept in the components in a way that makes a Sinhala translation straightforward later.
