import type { Employee } from "./demo-data";

/**
 * DEMO calculation, deliberately simple. This is NOT the real ONIT / Sri Lankan
 * payroll logic (PAYE bands, relief, etc.). It only gives the prototype believable numbers.
 */
export type Pay = {
  basic: number;
  allowance: number;
  gross: number;
  epfEmployee: number;
  epfCompany: number;
  etf: number;
  paye: number;
  deductions: number;
  net: number;
};

export function calcPay(e: Employee): Pay {
  const gross = e.basic + e.allowance;
  const epfEmployee = Math.round(e.basic * 0.08);
  const epfCompany = Math.round(e.basic * 0.12);
  const etf = Math.round(e.basic * 0.03);
  const taxable = Math.max(0, gross - epfEmployee - 100000);
  const paye = Math.round(taxable * 0.06);
  const deductions = epfEmployee + paye;
  return { basic: e.basic, allowance: e.allowance, gross, epfEmployee, epfCompany, etf, paye, deductions, net: gross - deductions };
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
