import { NextResponse } from "next/server";
import { buildEpfCFormXlsx, buildEtfReturnXlsx, buildSlipsTransferTxt } from "@/lib/exporters";
import { calculateEmployeePayslip, pickStatutoryConfig } from "@/lib/payroll-engine";
import { getSessionUser } from "@/lib/server/auth";
import { getBootstrapData, getPeriodHistory, writeAudit } from "@/lib/server/db";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized. Please sign in." }, { status: 401 });
  }
  const url = new URL(req.url);
  const type = url.searchParams.get("type") ?? "slips";
  const companyId = url.searchParams.get("companyId") ?? "c001";
  const periodKey = url.searchParams.get("periodKey") ?? "2026-12";

  const snap = getBootstrapData(session);
  const company = snap.companies.find((c) => c.id === companyId) ?? snap.companies[0];
  const cfg = pickStatutoryConfig(snap.statutoryConfigs, periodKey);

  // Always load this period's stored slips from DB (covers pre-2024 history omitted from bootstrap).
  const history = getPeriodHistory(company.id, periodKey);
  const storedSlips = {
    ...(snap.processedPayslips[`${company.id}|${periodKey}`] ?? {}),
    ...history.payslips,
  };

  const activeEmps = snap.employees.filter(
    (e) => e.companyId === company.id && (e.status !== "Resigned" || storedSlips[e.id]),
  );

  const codePostings: Record<string, Record<string, number>> = {};
  for (const c of snap.codes) {
    const p = snap.postings[`${company.id}|${periodKey}|${c.code}`];
    if (p) codePostings[c.code] = p;
  }
  const otMap = snap.overtime[`${company.id}|${periodKey}`] ?? {};
  const nopayEntries = [
    ...snap.nopay.filter((n) => n.companyId === company.id && n.periodKey === periodKey),
    ...history.nopay.filter((n) => !snap.nopay.some((s) => s.id === n.id)),
  ];
  const compLoans = snap.loans.filter((l) => l.companyId === company.id);

  const items = activeEmps.map((emp) => ({
    emp,
    pay:
      storedSlips[emp.id] ??
      calculateEmployeePayslip(emp, {
        company,
        periodKey,
        config: cfg,
        codes: snap.codes,
        codePostings,
        overtimeHours: otMap[emp.id],
        nopayEntries,
        loans: compLoans,
      }),
  }));

  const compactPeriod = periodKey.replace("-", "");
  writeAudit(session?.username ?? "LOCAL", company.id, `EXPORT_${type.toUpperCase()}`, `Exported ${type} file for ${periodKey}`);

  if (type === "epf") {
    const xlsx = buildEpfCFormXlsx({ company, periodKey, items });
    return new NextResponse(Buffer.from(xlsx), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="EPF-CForm-${company.code}-${compactPeriod}.xlsx"`,
      },
    });
  }

  if (type === "etf") {
    const xlsx = buildEtfReturnXlsx({ company, periodKey, items });
    return new NextResponse(Buffer.from(xlsx), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="ETF-Return-${company.code}-${compactPeriod}.xlsx"`,
      },
    });
  }

  const txt = buildSlipsTransferTxt({ company, periodKey, banks: snap.banks, items });
  return new NextResponse(txt, {
    headers: {
      "Content-Type": "text/plain; charset=ascii",
      "Content-Disposition": `attachment; filename="SLIPS-${company.code}-${compactPeriod}.txt"`,
    },
  });
}
