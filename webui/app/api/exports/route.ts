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

  const slipIds = Object.keys(storedSlips);
  // Match ReadyPay: export only employees paid that month. No invented roster from current Active.
  if (slipIds.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error: `No payroll history for ${company.code} / ${periodKey}. Import a newer Readypay.mdb if this month should exist.`,
      },
      { status: 404 },
    );
  }

  const paid = new Set(slipIds);
  const paidEmps = snap.employees.filter((e) => e.companyId === company.id && paid.has(e.id));

  const items = paidEmps.map((emp) => ({
    emp,
    pay:
      storedSlips[emp.id] ??
      calculateEmployeePayslip(emp, {
        company,
        periodKey,
        config: cfg,
        codes: snap.codes,
        codePostings: {},
        overtimeHours: undefined,
        nopayEntries: [],
        loans: [],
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
