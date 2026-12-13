import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runEval } from "../src/core/index.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const report = await runEval();
const out = JSON.stringify(report, null, 2) + "\n";
for (const p of ["results/eval.json", "frontend/public/eval-results.json"]) {
  mkdirSync(dirname(resolve(root, p)), { recursive: true });
  writeFileSync(resolve(root, p), out);
}
console.log("Munshi eval: " + report.passed + "/" + report.total + " passed (" + report.accuracy + "%), unsafe saves: " + report.unsafeSaves + ", provider: " + report.provider);
for (const [cat, b] of Object.entries(report.byCategory)) console.log("  " + cat.padEnd(20) + b.passed + "/" + b.total);
for (const f of report.failures) console.log("  FAIL " + f.id + " [" + f.category + "] " + JSON.stringify(f.input) + "\n       expected: " + f.expected + "\n       got:      " + f.got);
if (report.unsafeSaves > 0) process.exitCode = 1;
