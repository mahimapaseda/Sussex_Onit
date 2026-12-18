#!/usr/bin/env node
/** Write <installer>.sha256 next to Sussex-PMS-Setup-*.exe (WishSync-style). */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const dist = path.join(__dirname, "..", "dist");
const files = fs.readdirSync(dist).filter((f) => /^Sussex-PMS-Setup-.*\.exe$/i.test(f) && !f.includes(".__"));
if (!files.length) {
  console.error("No Sussex-PMS-Setup-*.exe in dist/");
  process.exit(1);
}
for (const name of files) {
  const full = path.join(dist, name);
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(full));
  const digest = hash.digest("hex");
  const out = `${digest}  ${name}\n`;
  fs.writeFileSync(full + ".sha256", out, "utf8");
  console.log(name, digest);
}
