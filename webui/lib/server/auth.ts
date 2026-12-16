import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getDb, writeAudit } from "./db";
import { verifyPassword } from "./seed";

export const SESSION_COOKIE = "onit_session";

export type SessionUser = {
  username: string;
  role: string;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = getDb();
  const row = db
    .prepare("SELECT s.username, u.role, u.active, s.expires_at FROM sessions s JOIN users u ON u.username = s.username WHERE s.token = ?")
    .get(token) as { username: string; role: string; active: number; expires_at: string } | undefined;
  if (!row || !row.active) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  return { username: String(row.username), role: String(row.role) };
}

export async function createSessionForCredentials(
  rawUsername: string,
  password: string,
): Promise<{ ok: true; user: SessionUser } | { ok: false; error: string }> {
  const username = rawUsername.trim().toUpperCase();
  if (!username || !password) {
    return { ok: false, error: "Enter your user name and password." };
  }

  const db = getDb();
  const row = db
    .prepare("SELECT username, password_hash, role, active FROM users WHERE UPPER(username) = ?")
    .get(username) as { username: string; password_hash: string; role: string; active: number } | undefined;

  if (!row) {
    writeAudit(username, null, "LOGIN_FAILED", `Rejected sign-in for unknown user '${username}'`);
    return { ok: false, error: "Invalid user name or password." };
  }

  if (!row.active) {
    writeAudit(username, null, "LOGIN_FAILED", `Rejected sign-in for disabled user '${username}'`);
    return { ok: false, error: "This user account is disabled." };
  }

  if (!verifyPassword(password, String(row.password_hash))) {
    writeAudit(username, null, "LOGIN_FAILED", `Rejected sign-in (wrong password) for '${username}'`);
    return { ok: false, error: "Invalid user name or password." };
  }

  const canonicalUser = String(row.username);
  const role = String(row.role);
  const token = randomBytes(24).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
  db.prepare("INSERT INTO sessions (token, username, role, created_at, expires_at) VALUES (?, ?, ?, ?, ?)").run(
    token,
    canonicalUser,
    role,
    now.toISOString(),
    expires.toISOString(),
  );

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires,
  });

  writeAudit(canonicalUser, null, "LOGIN", `User ${canonicalUser} signed in`);
  return { ok: true, user: { username: canonicalUser, role } };
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = getDb();
    const row = db.prepare("SELECT username FROM sessions WHERE token = ?").get(token) as { username?: string } | undefined;
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    if (row?.username) writeAudit(String(row.username), null, "LOGOUT", `User ${row.username} signed out`);
  }
  jar.delete(SESSION_COOKIE);
}
