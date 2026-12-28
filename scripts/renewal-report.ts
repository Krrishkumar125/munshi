import { readFileSync } from "node:fs";
import { report } from "./renewals.js";

const path = process.argv[2] ?? new URL("../docs/renewals.example.json", import.meta.url);
try {
  const log = JSON.parse(readFileSync(path, "utf8"));
  console.log(JSON.stringify(report(log), null, 2));
} catch (e) {
  // No raw file contents, paths or owner codes in console diagnostics.
  console.error(
    e instanceof Error && e.message.startsWith("Check ") ? e.message : "Cannot read the study JSON.",
  );
  process.exitCode = 1;
}
