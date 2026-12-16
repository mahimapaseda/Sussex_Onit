import type {
  Code,
  Company,
  Employee,
  Loan,
  NoPay,
  PayslipCalc,
  StatutoryConfig,
  TaxSlab,
} from "./types";

export const FALLBACK_STATUTORY_CONFIG: StatutoryConfig = {
  id: "stat-2025-04",
  effectiveFrom: "2025-04-01",
  label: "IRD APIT Regime (Apr 2025+, Rs. 150k relief)",
  epfEmployeeRate: 8,
  epfEmployerRate: 12,
  etfEmployerRate: 3,
  monthlyTaxRelief: 150000,
  secondaryFlatTaxRate: 18,
  stampDutyAmount: 25,
  stampDutyThreshold: 25000,
  overtimeDivisorHours: 200,
  noPayDivisorDays: 30,
  slabs: [
    { bandWidth: 83333, rate: 6 },
    { bandWidth: 41667, rate: 18 },
    { bandWidth: 41667, rate: 24 },
    { bandWidth: 41667, rate: 30 },
    { bandWidth: null, rate: 36 },
  ],
};

export function pickStatutoryConfig(configs: StatutoryConfig[], periodKey: string): StatutoryConfig {
  if (!configs.length) return FALLBACK_STATUTORY_CONFIG;
  const periodEnd = `${periodKey}-28`;
  const sorted = [...configs].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  return sorted.find((c) => c.effectiveFrom <= periodEnd) ?? sorted[sorted.length - 1];
}

export function computeProgressiveTax(chargeableIncome: number, slabs: TaxSlab[]): number {
  if (chargeableIncome <= 0) return 0;
  let remaining = chargeableIncome;
  let tax = 0;
  for (const slab of slabs) {
    if (remaining <= 0) break;
    const slice = slab.bandWidth === null ? remaining : Math.min(remaining, slab.bandWidth);
    tax += slice * (slab.rate / 100);
    remaining -= slice;
  }
  return Math.round(tax);
}

export type EmployeePayrollContext = {
  company?: Company;
  periodKey?: string;
  config?: StatutoryConfig;
  codes?: Code[];
  /** code -> empId -> amount for this company & period */
  codePostings?: Record<string, Record<string, number>>;
  overtimeHours?: { n: number; d: number };
  nopayEntries?: NoPay[];
  loans?: Loan[];
};

export function calculateEmployeePayslip(emp: Employee, ctx: EmployeePayrollContext = {}): PayslipCalc {
  const cfg = ctx.config ?? FALLBACK_STATUTORY_CONFIG;
  const periodKey = ctx.periodKey ?? "2026-12";
  const codes = ctx.codes ?? [];

  const lines: PayslipCalc["lines"] = [];

  // 1. No-pay days
  const nopayDays = (ctx.nopayEntries ?? [])
    .filter((n) => n.empId === emp.id)
    .reduce((acc, n) => acc + Number(n.days || 0), 0);
  const nopayDeduction =
    nopayDays > 0 ? Math.round((emp.basic / Math.max(1, cfg.noPayDivisorDays)) * nopayDays) : 0;

  // 2. Overtime
  const canOvertime = ctx.company ? ctx.company.hasOvertimeCodes : true;
  const nHrs = canOvertime ? Number(ctx.overtimeHours?.n ?? 0) : 0;
  const dHrs = canOvertime ? Number(ctx.overtimeHours?.d ?? 0) : 0;
  const hourlyRate = emp.basic / Math.max(1, cfg.overtimeDivisorHours);
  const overtimeAmount = Math.round(nHrs * hourlyRate * 1.5 + dHrs * hourlyRate * 2);

  // 3. Variable code postings (exclude BASIC/OT/LOAN duplicates unless explicitly posted as extras)
  let extraEarnings = 0;
  let extraEpfEarnings = 0;
  let extraTaxableEarnings = 0;
  let extraDeductions = 0;

  lines.push({ code: "BASIC", label: "Basic salary", type: "Earning", amount: emp.basic });
  if (emp.allowance > 0) {
    lines.push({ code: "ALLOW", label: "Cost of living allowance", type: "Earning", amount: emp.allowance });
  }
  if (overtimeAmount > 0) {
    lines.push({ code: "OT", label: "Overtime", type: "Earning", amount: overtimeAmount });
  }

  for (const codeDef of codes) {
    if (codeDef.code === "BASIC") continue;
    const amt = Number(ctx.codePostings?.[codeDef.code]?.[emp.id] ?? 0);
    if (amt <= 0) continue;
    if (codeDef.type === "Earning") {
      extraEarnings += amt;
      if (codeDef.epf) extraEpfEarnings += amt;
      if (codeDef.taxable) extraTaxableEarnings += amt;
      lines.push({ code: codeDef.code, label: codeDef.name, type: "Earning", amount: amt });
    } else {
      extraDeductions += amt;
      lines.push({ code: codeDef.code, label: codeDef.name, type: "Deduction", amount: amt });
    }
  }

  if (nopayDeduction > 0) {
    lines.push({ code: "NOPAY", label: `No-pay (${nopayDays} days)`, type: "Deduction", amount: nopayDeduction });
  }

  // 4. Active loan recoveries
  const canLoans = ctx.company ? ctx.company.hasLoanCodes : true;
  let loanRecovery = 0;
  if (canLoans && ctx.loans) {
    for (const loan of ctx.loans) {
      if (loan.empId !== emp.id || loan.paused) continue;
      if (loan.recovered >= loan.instalments) continue;
      if (loan.start && loan.start > periodKey) continue;
      const perMonth = Math.round(loan.amount / Math.max(1, loan.instalments));
      const remaining = Math.max(0, Math.round(loan.amount - perMonth * loan.recovered));
      loanRecovery += Math.min(remaining, perMonth);
    }
  }
  if (loanRecovery > 0) {
    lines.push({ code: "LOAN", label: "Loan recovery", type: "Deduction", amount: loanRecovery });
  }

  // 5. Gross, EPF/ETF base, and Taxable base
  const gross = Math.max(0, Math.round(emp.basic + emp.allowance + overtimeAmount + extraEarnings - nopayDeduction));
  const epfBase = Math.max(0, Math.round(emp.basic - nopayDeduction + extraEpfEarnings));
  const taxableGross = Math.max(
    0,
    Math.round(emp.basic + emp.allowance - nopayDeduction + overtimeAmount + extraTaxableEarnings),
  );

  // 6. EPF & ETF
  const epfEmployee = Math.round(epfBase * (cfg.epfEmployeeRate / 100));
  const epfCompany = Math.round(epfBase * (cfg.epfEmployerRate / 100));
  const etf = Math.round(epfBase * (cfg.etfEmployerRate / 100));
  if (epfEmployee > 0) {
    lines.push({ code: "EPF8", label: `EPF (${cfg.epfEmployeeRate}%)`, type: "Deduction", amount: epfEmployee });
  }

  // 7. Sri Lankan APIT / PAYE
  let paye = 0;
  if (emp.taxDirection === "Secondary") {
    paye = Math.round(taxableGross * (cfg.secondaryFlatTaxRate / 100));
  } else if (emp.taxDirection === "Primary") {
    const chargeable = Math.max(0, taxableGross - cfg.monthlyTaxRelief);
    paye = computeProgressiveTax(chargeable, cfg.slabs);
  }
  if (paye > 0) {
    lines.push({ code: "PAYE", label: "APIT / PAYE tax", type: "Deduction", amount: paye });
  }

  // 8. Stamp duty
  const stampEnabled = ctx.company?.stampDutyEnabled !== false;
  const stampDuty =
    stampEnabled && cfg.stampDutyAmount > 0 && gross >= cfg.stampDutyThreshold ? Math.round(cfg.stampDutyAmount) : 0;
  if (stampDuty > 0) {
    lines.push({ code: "STAMP", label: "Stamp duty", type: "Deduction", amount: stampDuty });
  }

  const deductions = Math.round(epfEmployee + paye + stampDuty + loanRecovery + extraDeductions);
  const net = Math.round(gross - deductions);

  return {
    empId: emp.id,
    basic: emp.basic,
    allowance: emp.allowance,
    extraEarnings,
    overtimeAmount,
    nopayDays,
    nopayDeduction,
    gross,
    epfBase,
    taxableGross,
    epfEmployee,
    epfCompany,
    etf,
    paye,
    stampDuty,
    loanRecovery,
    extraDeductions,
    deductions,
    net,
    lines,
  };
}
