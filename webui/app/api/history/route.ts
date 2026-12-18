import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server/auth";
import { getPeriodHistory, getYearLedgers } from "@/lib/server/db";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const url = new URL(req.url);
  const companyId = url.searchParams.get("companyId") ?? "c001";
  const periodKey = url.searchParams.get("periodKey") ?? "2026-12";
  const taxYear = url.searchParams.get("taxYear") ?? periodKey.slice(0, 4);
  const data = getPeriodHistory(companyId, periodKey);
  const ledgers = getYearLedgers(companyId, taxYear);
  return NextResponse.json(
    { ...data, taxYear, yearLedgers: ledgers },
    { headers: { "Cache-Control": "no-store" } },
  );
}
