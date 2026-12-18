// Fails on any production-dependency advisory except the ones listed here.
// Each allowed entry needs a reason and is removed once a fix ships.
import { spawnSync } from "node:child_process";

const ALLOWED = {
  // css-what via cheerio -> cheerio-select -> css-select. No compatible fix:
  // css-select 7 / css-what 8.1 break cheerio 1.2.0 (latest). These need
  // attacker-written CSS selectors; PorchPong only runs fixed selectors in
  // lib/email.ts. Allowed 2026-12-18; drop once cheerio ships a fix.
  "GHSA-4x64-245j-54h4": "css-what selector delimiter re-emit",
  "GHSA-2xp8-p559-r942": "css-what nested selector parse stack overflow",
  "GHSA-9j36-46c5-8qff": "css-what nested selector serialize stack overflow",
};

const result = spawnSync("npm", ["audit", "--omit=dev", "--json"], { encoding: "utf8" });
let report;
try {
  report = JSON.parse(result.stdout);
} catch {
  console.error("Could not read npm audit output.", result.stderr);
  process.exit(1);
}
if (report.error) {
  console.error("npm audit failed:", report.error.summary || report.error);
  process.exit(1);
}

const found = new Map();
for (const vuln of Object.values(report.vulnerabilities || {})) {
  for (const via of vuln.via) {
    if (typeof via !== "object") continue;
    const id = String(via.url || "").split("/").pop() || String(via.source);
    found.set(id, `${via.name}: ${via.title} (${via.severity})`);
  }
}

const blocking = [...found].filter(([id]) => !(id in ALLOWED));
for (const [id, text] of found) {
  console.log(`${id in ALLOWED ? "allowed " : "BLOCKING"} ${id} ${text}`);
}
if (blocking.length) {
  console.error(`${blocking.length} production advisory(ies) not allowed. Fix them or allow them with a reason in scripts/audit-check.mjs.`);
  process.exit(1);
}
console.log(found.size ? "Only allowed advisories remain." : "No advisories.");
