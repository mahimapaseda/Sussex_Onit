// Stages everything the Electron installer needs into build-resources/:
//   server/  - Next.js standalone production build (runs on Electron's own Node, which has node:sqlite)
//   seed/payroll.db - snapshot of the full migrated payroll database (first run copies it to the user's data folder)
// Usage: node prepare.mjs   (env PAYROLL_SRC_DB overrides the source database; SKIP_BUILD=1 skips `next build`)
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { randomBytes, scryptSync } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, "..", "webui");
const out = path.join(here, "build-resources");
const pkg = JSON.parse(readFileSync(path.join(here, "package.json"), "utf8"));

if (!process.env.SKIP_BUILD) {
  console.log("Building web app...");
  execSync("npm run build", { cwd: web, stdio: "inherit" });
}

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, "seed"), { recursive: true });

const standalone = path.join(web, ".next", "standalone");
if (!existsSync(path.join(standalone, "server.js"))) throw new Error("Missing standalone build: " + standalone);
// electron-builder drops folders named node_modules from extraResources, so ship it as node_modules_; main.js renames it back on first start.
const topNm = path.join(standalone, "node_modules");
cpSync(standalone, path.join(out, "server"), { recursive: true, filter: (s) => s !== topNm });
cpSync(topNm, path.join(out, "server", "node_modules_"), { recursive: true });
mkdirSync(path.join(out, "server", ".next"), { recursive: true });
cpSync(path.join(web, ".next", "static"), path.join(out, "server", ".next", "static"), { recursive: true });
if (existsSync(path.join(web, "public"))) cpSync(path.join(web, "public"), path.join(out, "server", "public"), { recursive: true });
rmSync(path.join(out, "server", "data"), { recursive: true, force: true });
const src = process.env.PAYROLL_SRC_DB || path.join(web, "data", "payroll.db");
const dst = path.join(out, "seed", "payroll.db");
console.log("Snapshotting database", src);
const db = new DatabaseSync(src);
db.exec(`VACUUM INTO '${dst.replace(/\\/g, "/")}'`);
db.close();
const snap = new DatabaseSync(dst);
snap.exec("DELETE FROM sessions");
// Ensure client login always works after remigrate / seed refresh.
function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}
snap
  .prepare(
    `INSERT INTO users (id, username, password_hash, role, active) VALUES ('u-nadee', 'NADEE', ?, 'Admin', 1)
     ON CONFLICT(id) DO UPDATE SET username='NADEE', password_hash=excluded.password_hash, role='Admin', active=1`,
  )
  .run(hashPassword("JAN16"));
snap
  .prepare(
    `INSERT INTO users (id, username, password_hash, role, active) VALUES ('u-admin', 'ADMIN', ?, 'Admin', 1)
     ON CONFLICT(id) DO UPDATE SET password_hash=excluded.password_hash, role='Admin', active=1`,
  )
  .run(hashPassword("admin123"));
const ic = snap.prepare("PRAGMA integrity_check").get();
if (ic.integrity_check !== "ok") throw new Error("Integrity check failed");
snap.exec("VACUUM");
snap.close();
writeFileSync(path.join(out, "seed", "seed-version.txt"), String(pkg.version) + "\n", "utf8");
console.log("Seed database ready:", (statSync(dst).size / 1048576).toFixed(1), "MB", "version", pkg.version);

// Optional GitHub token for in-app updates against the private releases repo.
const tokenOut = path.join(out, "github-token.txt");
let token = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "").trim();
if (!token) {
  try {
    token = execSync("gh auth token", { encoding: "utf8" }).trim();
  } catch {
    token = "";
  }
}
if (token) {
  writeFileSync(tokenOut, token + "\n", "utf8");
  console.log("Embedded GitHub token for private release updates.");
} else {
  writeFileSync(tokenOut, "", "utf8");
  console.warn("No GitHub token available — in-app updates may fail for a private repository.");
}
