import type { Bank, Company, Employee, PayslipCalc } from "./types";
import { buildXlsxBytes } from "./xlsx";

function padRight(s: string, len: number): string {
  const clean = s.replace(/[\r\n]/g, " ").trim();
  return clean.length >= len ? clean.slice(0, len) : clean + " ".repeat(len - clean.length);
}

function padZero(n: string | number, len: number): string {
  const digits = String(n).replace(/\D/g, "");
  return digits.length >= len ? digits.slice(-len) : "0".repeat(len - digits.length) + digits;
}

/**
 * Generates Sri Lanka Interbank Payment System (SLIPS) fixed-width salary transfer text.
 * Every record is exactly 150 ASCII characters + CRLF = 152 bytes, matching legacy ONIT1/DiskettTransfer/*.txt.
 */
export function buildSlipsTransferTxt(opts: {
  company: Company;
  periodKey: string; // YYYY-MM
  valueDate?: string; // YYMMDD
  banks: Bank[];
  items: { emp: Employee; pay: PayslipCalc }[];
}): string {
  const { company, periodKey, banks, items } = opts;
  const bankById = new Map(banks.map((b) => [b.id, b]));
  const [yr, mo] = periodKey.split("-");
  const yy = (yr ?? "2026").slice(-2);
  const mm = (mo ?? "12").padStart(2, "0");
  const valueDate = opts.valueDate ?? `${yy}${mm}25`;

  const origBank = padZero(company.bankCode ?? "7010", 4);
  const origBranch = padZero(company.branchCode ?? "001", 3);
  const origAcct = padZero(company.accountNo ?? "000000000000", 12);
  const origName = padRight(company.name.toUpperCase(), 20);
  const reference = padRight(`SALARY ${yr}-${mm}`, 15);

  const lines: string[] = [];
  for (const { emp, pay } of items) {
    if (emp.paymentMethod === "Cash" || pay.net <= 0) continue;
    const destBankObj = bankById.get(emp.bankId);
    const destBank = padZero(destBankObj?.code ?? "7010", 4);
    const branchDigits = emp.branch.replace(/\D/g, "");
    const destBranch = padZero(branchDigits || "001", 3);
    const destAcct = padZero(emp.account, 12);
    const empName = padRight(emp.name.toUpperCase(), 20);
    // Transaction code 23 = SLIPS Salary Credit
    const txnCode = "23";
    const returnCode = "00";
    const amountCents = padZero(Math.round(pay.net * 100), 12);
    const currency = "LKR";

    // Build exact 150-char SLIPS credit record + \r\n (152 bytes total)
    const raw150 = (
      "0000" + // 4: Tape/Sequence header
      destBank + // 4: Destination bank (8)
      destBranch + // 3: Destination branch (11)
      destAcct + // 12: Destination account (23)
      empName + // 20: Beneficiary name (43)
      txnCode + // 2: Transaction code 23 = Salary (45)
      returnCode + // 2: Return code 00 (47)
      "0" + // 1: Filler flag (48)
      "000000" + // 6: Filler zeros (54)
      amountCents + // 12: Amount in cents (66)
      currency + // 3: Currency LKR (69)
      origBank + // 4: Originating bank (73)
      origBranch + // 3: Originating branch (76)
      origAcct + // 12: Originating account (88)
      origName + // 20: Originating company name (108)
      padRight(emp.empNo, 15) + // 15: Particulars / Emp No (123)
      reference + // 15: Reference (138)
      padZero(valueDate, 6) + // 6: Value date YYMMDD (144)
      "      " // 6: Security / trailing spaces (150)
    ).slice(0, 150);

    lines.push(raw150.padEnd(150, " "));
  }

  return lines.length ? lines.join("\r\n") + "\r\n" : "";
}

/**
 * Generates Central Bank of Sri Lanka EPF C-Form electronic Excel (.xlsx) return.
 */
export function buildEpfCFormXlsx(opts: {
  company: Company;
  periodKey: string;
  items: { emp: Employee; pay: PayslipCalc }[];
}): Uint8Array {
  const header = [
    "Employer_EPF_Reg_No",
    "Contribution_Period",
    "Member_EPF_No",
    "NIC_No",
    "Surname",
    "Initials_Or_First_Name",
    "Total_Earnings_LKR",
    "Employer_12_Pct_LKR",
    "Employee_8_Pct_LKR",
    "Total_Contribution_LKR",
  ];
  const rows = opts.items
    .filter(({ pay }) => pay.epfEmployee + pay.epfCompany > 0)
    .map(({ emp, pay }) => {
      const parts = emp.name.trim().split(/\s+/);
      const surname = parts.length > 1 ? parts[parts.length - 1] : emp.name;
      const first = parts.length > 1 ? parts.slice(0, -1).join(" ") : "";
      return [
        opts.company.epfNo,
        opts.periodKey,
        emp.epfNo,
        emp.nic,
        surname,
        first,
        pay.epfBase,
        pay.epfCompany,
        pay.epfEmployee,
        pay.epfCompany + pay.epfEmployee,
      ];
    });
  return buildXlsxBytes([header, ...rows], {
    sheetName: `EPF C-Form ${opts.periodKey}`,
    numericColumns: [6, 7, 8, 9],
  });
}

/**
 * Generates Sri Lanka ETF Board monthly electronic Excel (.xlsx) return.
 */
export function buildEtfReturnXlsx(opts: {
  company: Company;
  periodKey: string;
  items: { emp: Employee; pay: PayslipCalc }[];
}): Uint8Array {
  const header = [
    "Employer_ETF_Reg_No",
    "Period",
    "Member_EPF_No",
    "NIC_No",
    "Employee_Name",
    "Liable_Earnings_LKR",
    "ETF_3_Pct_LKR",
  ];
  const rows = opts.items
    .filter(({ pay }) => pay.etf > 0)
    .map(({ emp, pay }) => [
      opts.company.etfNo,
      opts.periodKey,
      emp.epfNo,
      emp.nic,
      emp.name,
      pay.epfBase,
      pay.etf,
    ]);
  return buildXlsxBytes([header, ...rows], {
    sheetName: `ETF Return ${opts.periodKey}`,
    numericColumns: [5, 6],
  });
}
