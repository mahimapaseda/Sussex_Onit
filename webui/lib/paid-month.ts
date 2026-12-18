import type { Employee } from "@/lib/types";

/**
 * Reports that must match ReadyPay "paid this month" (TRNSALA / EmpHist PaythisMonth=Y).
 * Listing / HR reports are excluded — they use the current employee master.
 */
const LISTING_REPORTS = new Set([
  "employee-listing",
  "employee-bank-details",
  "gratuity-listing",
  "increment-letter",
  "increment-details",
  "loan-schedule",
]);

export function isPaidMonthReport(reportId: string): boolean {
  return !LISTING_REPORTS.has(reportId);
}

/**
 * Build the employee roster for a pay-period report.
 * - If stored slips exist → only employees paid that month (ignore Active/Resigned).
 * - Else if this is the shell's current open period → current non-resigned (live calc).
 * - Else → empty (no invented history).
 */
export function paidMonthEmployees(opts: {
  reportId: string;
  companyEmployees: Employee[];
  periodSlips: Record<string, unknown>;
  selectedPeriodKey: string;
  shellPeriodKey: string;
  periodClosed: boolean;
}): { employees: Employee[]; noPayrollHistory: boolean; paidMonthRoster: boolean } {
  if (!isPaidMonthReport(opts.reportId)) {
    return {
      employees: opts.companyEmployees,
      noPayrollHistory: false,
      paidMonthRoster: false,
    };
  }

  const slipIds = Object.keys(opts.periodSlips);
  if (slipIds.length > 0) {
    const paid = new Set(slipIds);
    return {
      employees: opts.companyEmployees.filter((e) => paid.has(e.id)),
      noPayrollHistory: false,
      paidMonthRoster: true,
    };
  }

  const isCurrentOpenPeriod =
    opts.selectedPeriodKey === opts.shellPeriodKey && !opts.periodClosed;

  if (isCurrentOpenPeriod) {
    return {
      employees: opts.companyEmployees.filter((e) => e.status !== "Resigned"),
      noPayrollHistory: false,
      paidMonthRoster: false,
    };
  }

  return {
    employees: [],
    noPayrollHistory: true,
    paidMonthRoster: true,
  };
}
