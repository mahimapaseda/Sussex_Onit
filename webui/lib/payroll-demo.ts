import type { Employee, PayslipCalc } from "./types";
import { calculateEmployeePayslip, type EmployeePayrollContext } from "./payroll-engine";

export type Pay = PayslipCalc;

export function calcPay(e: Employee, ctx?: EmployeePayrollContext): Pay {
  return calculateEmployeePayslip(e, ctx);
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
