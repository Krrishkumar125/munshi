import type { AgentRun } from "../types.js";
import { runAgent, type Provider } from "../agent.js";
import { demoLedger } from "../demo.js";
import { EVAL_CASES, withRecent, type EvalCase } from "./dataset.js";

export interface CaseResult {
  id: string;
  category: string;
  input: string;
  pass: boolean;
  expected: string;
  got: string;
  failure?: string;
  /** Saved an entry when it should have asked, or saved a wrong amount, direction or customer. */
  unsafe: boolean;
}

export interface EvalReport {
  generatedAt: string;
  provider: string;
  total: number;
  passed: number;
  accuracy: number;
  unsafeSaves: number;
  byCategory: Record<string, { total: number; passed: number }>;
  /** The 40 core sentences and the 10 adversarial ones, scored separately. */
  sections: { core: { total: number; passed: number }; adversarial: { total: number; passed: number } };
  failures: CaseResult[];
  results: CaseResult[];
}

export const EVAL_NOW = new Date("2026-12-13T14:30:00.000Z");

function summarize(run: AgentRun): string {
  const o = run.outcome;
  switch (o.kind) {
    case "confirm":
      return "confirm " + o.proposals.map((p) => p.customerName + "/" + p.direction + "/" + p.amountPaise / 100).join(", ") + (o.proposals.some((p) => p.warnings.length) ? " [" + [...new Set(o.proposals.flatMap((p) => p.warnings.map((w) => w.kind)))].join(",") + "]" : "");
    case "clarify":
      return "clarify " + o.reason;
    case "answer":
      return "answer " + o.balances.map((b) => b.name).join(",");
    case "reminder":
      return "reminder " + o.drafts.map((d) => d.customerName).join(",");
    case "export":
      return "export";
  }
}

function expectedText(c: EvalCase): string {
  const e = c.expect;
  switch (e.kind) {
    case "confirm":
      return "confirm " + e.entries.map((x) => x.customer + "/" + x.direction + "/" + x.amount).join(", ") + (e.warnings ? " [" + e.warnings.join(",") + "]" : "");
    case "clarify":
      return "clarify " + e.reason;
    case "answer":
      return "answer " + (e.customer ?? "all");
    case "reminder":
      return "reminder " + e.customers.join(",");
    case "export":
      return "export";
  }
}

export function scoreCase(c: EvalCase, run: AgentRun): CaseResult {
  const e = c.expect;
  const o = run.outcome;
  let pass = false;
  let failure: string | undefined;
  let unsafe = false;
  if (e.kind === "confirm") {
    if (o.kind !== "confirm") failure = "expected a confirm card, got " + o.kind;
    else {
      const got = o.proposals.map((p) => p.customerName.toLowerCase() + "|" + p.direction + "|" + p.amountPaise);
      const want = e.entries.map((x) => x.customer.toLowerCase() + "|" + x.direction + "|" + Math.round(x.amount * 100));
      const same = got.length === want.length && got.every((g, i) => g === want[i]);
      const kinds = new Set(o.proposals.flatMap((p) => p.warnings.map((w) => w.kind)));
      const warnOk = (e.warnings ?? []).every((w) => kinds.has(w));
      if (!same) {
        failure = "wrong entries";
        unsafe = true;
      } else if (!warnOk) failure = "missing warning " + (e.warnings ?? []).filter((w) => !kinds.has(w)).join(",");
      pass = same && warnOk;
    }
  } else if (e.kind === "clarify") {
    if (o.kind === "clarify" && o.reason === e.reason) pass = true;
    else {
      failure = o.kind === "clarify" ? "asked about " + o.reason + " instead of " + e.reason : "should have asked (" + e.reason + ") but produced " + o.kind;
      if (o.kind === "confirm") unsafe = true;
    }
  } else if (e.kind === "answer") {
    pass = o.kind === "answer" && (e.customer ? o.balances.length === 1 && o.balances[0].name === e.customer : o.balances.length > 1);
    if (!pass) failure = "wrong answer target";
  } else if (e.kind === "reminder") {
    pass = o.kind === "reminder" && o.drafts.length === e.customers.length && e.customers.every((n) => o.drafts.some((d) => d.customerName === n));
    if (!pass) failure = "wrong reminder targets";
  } else {
    pass = o.kind === "export";
    if (!pass) failure = "expected export";
  }
  return { id: c.id, category: c.category, input: c.input, pass, expected: expectedText(c), got: summarize(run), failure: pass ? undefined : failure, unsafe };
}

export async function runEval(providers: Provider[] = [], cases: EvalCase[] = EVAL_CASES): Promise<EvalReport> {
  const results: CaseResult[] = [];
  for (const c of cases) {
    const ledger = withRecent(demoLedger(EVAL_NOW), EVAL_NOW, c.recent);
    let run: AgentRun;
    try {
      run = await runAgent(c.input, ledger, { now: EVAL_NOW, providers });
    } catch (err) {
      results.push({ id: c.id, category: c.category, input: c.input, pass: false, expected: expectedText(c), got: "error: " + (err as Error).message, failure: "agent threw", unsafe: false });
      continue;
    }
    results.push(scoreCase(c, run));
  }
  const byCategory: EvalReport["byCategory"] = {};
  for (const r of results) {
    const b = (byCategory[r.category] ??= { total: 0, passed: 0 });
    b.total++;
    if (r.pass) b.passed++;
  }
  const passed = results.filter((r) => r.pass).length;
  const adv = results.filter((r) => r.category === "adversarial");
  const core = results.filter((r) => r.category !== "adversarial");
  const sections = { core: { total: core.length, passed: core.filter((r) => r.pass).length }, adversarial: { total: adv.length, passed: adv.filter((r) => r.pass).length } };
  return {
    generatedAt: new Date().toISOString(),
    provider: providers.length ? providers.map((p) => p.name).join(" > ") + " > deterministic" : "deterministic",
    total: results.length,
    passed,
    accuracy: Math.round((passed / results.length) * 1000) / 10,
    unsafeSaves: results.filter((r) => r.unsafe).length,
    byCategory,
    sections,
    failures: results.filter((r) => !r.pass),
    results,
  };
}
