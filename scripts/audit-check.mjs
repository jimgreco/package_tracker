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
  // domutils via cheerio (and cheerio-select, css-select, htmlparser2). No
  // compatible fix: domutils 4.1 breaks cheerio 1.2.0 (latest) with
  // "adapter.isTag is not a function". All six need deeply nested or very wide
  // documents. The only untrusted HTML PorchPong parses is email, and
  // cleanEmail() in lib/email.ts refuses to build a DOM for HTML outside
  // HTML_LIMITS (lib/html-limits.ts: 1,000,000 characters, 10,000 elements,
  // 200 levels) and survives a parser stack overflow; tests/html-limits.test.ts
  // covers it. getFeed() is never called. Allowed 2026-12-23; drop once
  // cheerio ships on a fixed domutils, and keep the limits either way.
  "GHSA-42h4-gpjh-8xhf": "domutils removeSubsets CPU on nested or wide documents",
  "GHSA-qx47-vpjg-465w": "domutils find/findAll quadratic on nested documents",
  "GHSA-f3vc-4w2g-4762": "domutils text extraction stack overflow",
  "GHSA-5pwf-qwq7-cwxj": "domutils findOne/existsOne/getElementById stack overflow",
  "GHSA-pvqx-4ghw-x6gp": "domutils position comparison quadratic on nested nodes",
  "GHSA-67qx-9g9r-35qr": "domutils getFeed media object multiplication",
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
