# Sussex PMS — Self-Owned Web & SQLite Payroll System (`webui/`)

Full-stack replacement for the legacy VB6 `ONITPMS.exe` + `Readypay.mdb` + Crystal Reports 8 desktop application, built with **Next.js 16**, **React 19**, **TypeScript**, and Node's built-in **SQLite** (`node:sqlite`).

> **Zero Vendor Lock-In:** All Sri Lankan statutory rates and progressive IRD APIT / PAYE slabs are stored in effective-dated SQLite tables (`statutory_configs`) editable directly under **Setup > Tax & statutory rules**. Annual budget tax changes require zero code changes or vendor executables.

## Run Locally

Requires **Node.js 22.5+** (for built-in `node:sqlite`).

```bash
cd webui
npm install
npm run dev          # http://localhost:3000
```

Default seeded accounts:
- `ADMIN` / `admin123`
- `DEMO` / `demo`

The SQLite database is created automatically at `webui/data/payroll.db` (git-ignored) and seeded with **50 Sussex / group company slots (`001`–`050`)**, commercial banks, earning/deduction codes, and effective-dated Sri Lankan statutory tax regimes (`2023-01-01` Rs. 100k relief and `2025-04-01` Rs. 150k relief).

## Build, Test & Database Commands

```bash
npm run lint
npm run build && npm run start
npm run db:backup                          # creates VACUUM INTO snapshot in data/backups/
npm run db:import -- ./client-export.json  # imports live companies & employees JSON
npm run test:e2e                           # Playwright E2E + axe accessibility suite
```

## Key Capabilities

| Area | Features |
|---|---|
| **Shell & Navigation** | Familiar ONIT menu bar (`Setup`, `Postings`, `Process`, `Reports`, `View / Edit`, `Tools`, `Help`), searchable 50-company switcher, period selector, Shortcuts rail, `Ctrl+K` palette, light/dark themes |
| **Statutory Engine** | EPF (8% employee / 12% employer), ETF (3%), effective-dated progressive IRD APIT slabs, secondary flat tax, stamp duty, overtime (1.5x / 2x), no-pay proration, and loan instalment recovery |
| **Postings & Process** | Batch control-total validation, overtime grid persistence, no-pay ledger, staff loans, salary increments with one-click **Apply pending increments**, re-runnable **Payroll Process**, and locked **Month End** (with automatic SQLite backup + admin **Reopen month**) |
| **40 Reports & Electronic Transfers** | All 40 System Reports (including all 8 templates missing from legacy `ONITPMS.exe`), native **Excel `.xlsx` export**, **152-byte fixed-width SLIPS `.txt` bank transfer download**, **EPF C-Form `.xlsx`**, and **ETF Return `.xlsx`** |
| **Backup & Audit** | Point-in-time SQLite `VACUUM INTO` backups (`Setup > Database & audit log`) and append-only `audit_logs` |
