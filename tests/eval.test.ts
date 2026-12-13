import { describe, expect, it } from "vitest";
import { EVAL_CASES, runEval } from "../src/core/index.js";

describe("evaluation suite", () => {
  it("has 50 labelled cases with unique ids", () => {
    expect(EVAL_CASES).toHaveLength(50);
    expect(new Set(EVAL_CASES.map((c) => c.id)).size).toBe(50);
  });

  it("never saves a wrong entry silently", async () => {
    const report = await runEval();
    expect(report.total).toBe(50);
    expect(report.unsafeSaves).toBe(0);
    expect(report.sections.core.total).toBe(40);
    expect(report.sections.adversarial.total).toBe(10);
    expect(report.passed).toBe(report.sections.core.passed + report.sections.adversarial.passed);
  });
});
