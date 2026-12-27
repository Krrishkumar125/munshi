import { afterEach, expect, it, vi } from "vitest";
import { demoLedger, importStatement, runAgent } from "../src/core/index.js";
import { runClientAgent } from "../frontend/src/agentClient.js";

afterEach(() => { vi.unstubAllGlobals(); });

it("keeps historical notes and prior runs local even on a hosted export", async () => {
  const ledger = demoLedger();
  ledger.runs.push({ id: "private", input: "unrelated run", at: "today", outcome: "confirm", provider: "local" });
  const request = vi.fn(async (_url: string, _options: RequestInit) => new Response(JSON.stringify({
    steps: [], plan: [], outcome: { kind: "export", csv: "", json: "" },
  })));
  vi.stubGlobal("fetch", request);
  const run = await runClientAgent("export", ledger, {
    backendUrl: "http://localhost:8787", simulateOutage: false, micLang: "hi-IN", reminderLang: "en",
  }, {});
  const sent = JSON.parse(String(request.mock.calls[0][1].body));
  expect(sent.ledger.runs).toEqual([]);
  expect(sent.ledger.entries[0].note).toEqual("");
  expect(sent.ledger.entries[0].item).toBeUndefined();
  if (run.outcome.kind !== "export") throw new Error("Expected an export");
  expect(importStatement(JSON.parse(run.outcome.json))).toEqual(ledger);
});

it.each(["Ramesh ne 1.001 jama kiye", "Ramesh ne १.०१२ jama kiye", "Ramesh ne -१० jama kiye"])(
  "asks before accepting an invalid monetary value in %s", async input => {
    const run = await runAgent(input, demoLedger());
    expect(run.outcome).toMatchObject({ kind: "clarify", reason: "invalid_amount" });
  },
);

it("keeps a past payment and a goods return out of today's receipts", async () => {
  const ledger = demoLedger();
  const past = await runAgent("Ramesh ne kal 100 jama kiye", ledger);
  const goods = await runAgent("Ramesh ne 100 ka saman wapas kiya", ledger);
  expect(past.outcome).toMatchObject({ kind: "clarify", reason: "unsupported_date" });
  expect(goods.outcome).toMatchObject({ kind: "clarify", reason: "goods_return" });
});
