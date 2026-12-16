import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/server/auth";
import { getBootstrapData } from "@/lib/server/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { headers: { "Cache-Control": "no-store" } });
  }
  const data = getBootstrapData(user);
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
