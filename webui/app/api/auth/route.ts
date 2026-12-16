import { NextResponse } from "next/server";
import { clearSession, createSessionForCredentials, getSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    username?: string;
    password?: string;
  };

  if (body.action === "logout") {
    await clearSession();
    return NextResponse.json({ ok: true });
  }

  const res = await createSessionForCredentials(String(body.username ?? ""), String(body.password ?? ""));
  if (!res.ok) {
    return NextResponse.json({ ok: false, error: res.error }, { status: 401 });
  }
  return NextResponse.json({ ok: true, user: res.user });
}
