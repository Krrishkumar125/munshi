import { describe, expect, it } from "vitest";
import { EVAL_CASES, runEval } from "../src/core/index.js";

describe("evaluation suite", () => {
  it("has 40 labelled cases with unique ids", () => {
    expect(EVAL_CASES).toHaveLength(40);
    expect(new Set(EVAL_CASES.map((c) => c.id)).size).toBe(40);
  });

  it("never saves a wrong entry silently", async () => {
    const report = await runEval();
    expect(report.total).toBe(40);
    expect(report.unsafeSaves).toBe(0);
  });
});
