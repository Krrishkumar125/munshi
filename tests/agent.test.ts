import { describe, expect, it } from "vitest";
import { demoLedger, runAgent, ProviderUnavailable, recheckProposals, coerceExtraction, type Provider } from "../src/core/index.js";

const NOW = new Date("2026-12-13T14:30:00Z");
const L = demoLedger(NOW);
const tools = (r: { steps: { tool: string }[] }) => r.steps.map((s) => s.tool);

describe("agent state machine", () => {
  it("shows a plan and runs the record pipeline to a confirm card", async () => {
    const r = await runAgent("Ramesh ne 2 kilo chawal liya 120 rupaye", L, { now: NOW });
    expect(r.plan.map((p) => p.tool)).toEqual(["parse_hinglish_utterance", "verify_amounts_deterministic", "lookup_customer_ledger", "self_check_output", "propose_action_with_confirmation"]);
    expect(tools(r)).toEqual(r.plan.map((p) => p.tool));
    if (r.outcome.kind !== "confirm") throw new Error("expected confirm");
    const p = r.outcome.proposals[0];
    expect(p.balanceBeforePaise).toBe(125000);
    expect(p.balanceAfterPaise).toBe(137000);
    expect(p.verified).toBe(true);
    expect(p.quantity).toBe(2);
    expect(p.item).toBe("chawal");
  });

  it("asks instead of guessing when direction is unclear, then resolves with the owner's answer", async () => {
    const r = await runAgent("Ramesh ko 500", L, { now: NOW });
    expect(r.outcome.kind).toBe("clarify");
    if (r.outcome.kind !== "clarify") return;
    expect(r.outcome.question).toContain("udhaar");
    expect(r.outcome.options).toHaveLength(2);
    const r2 = await runAgent("Ramesh ko 500", L, { now: NOW, overrides: { 0: r.outcome.options[1].override } });
    if (r2.outcome.kind !== "confirm") throw new Error("expected confirm after clarification");
    expect(r2.outcome.proposals[0].direction).toBe("payment");
  });

  it("never invents a missing amount", async () => {
    const r = await runAgent("Sunita ne kuch saman liya", L, { now: NOW });
    if (r.outcome.kind !== "clarify") throw new Error("expected clarify");
    expect(r.outcome.reason).toBe("missing_amount");
    const r2 = await runAgent("Sunita ne kuch saman liya", L, { now: NOW, overrides: { 0: { amount: 75 } } });
    if (r2.outcome.kind !== "confirm") throw new Error("expected confirm");
    expect(r2.outcome.proposals[0].verified).toBe(false);
    expect(r2.outcome.proposals[0].verificationNote).toBe("Amount entered by you");
  });

  it("falls back through providers: unavailable is skipped, failure is reported, deterministic answers", async () => {
    const down: Provider = { name: "groq", extract: async () => { throw new Error("HTTP 503"); } };
    const off: Provider = { name: "gemini", extract: async () => { throw new ProviderUnavailable("no key"); } };
    const r = await runAgent("Vikram ne 500 jama kiye", L, { now: NOW, providers: [down, off] });
    expect(r.providerAttempts.map((a) => a.status)).toEqual(["failed", "skipped", "ok"]);
    expect(r.provider).toBe("deterministic");
    expect(r.steps[0].status).toBe("warn");
    expect(r.outcome.kind).toBe("confirm");
  });

  it("rejects a model that hallucinates an amount and uses the deterministic reading", async () => {
    const liar: Provider = { name: "groq", extract: async (input) => coerceExtraction({ intent: "record", entries: [{ customer: "Vikram", direction: "payment", amount: 5000 }] }, input) };
    const r = await runAgent("Vikram ne 500 jama kiye", L, { now: NOW, providers: [liar] });
    expect(r.providerAttempts.some((a) => a.status === "rejected")).toBe(true);
    if (r.outcome.kind !== "confirm") throw new Error("expected confirm");
    expect(r.outcome.proposals[0].amountPaise).toBe(50000);
  });

  it("does not let a model guess a direction the words do not support", async () => {
    const guesser: Provider = { name: "groq", extract: async (input) => coerceExtraction({ intent: "record", entries: [{ customer: "Ramesh", direction: "udhaar", amount: 500 }] }, input) };
    const r = await runAgent("Ramesh ko 500", L, { now: NOW, providers: [guesser] });
    expect(r.outcome.kind).toBe("clarify");
  });

  it("uses a valid model extraction when it passes verification", async () => {
    const good: Provider = { name: "groq", extract: async (input) => coerceExtraction({ intent: "record", entries: [{ customer: "Vikram", direction: "payment", amount: 500 }] }, input) };
    const r = await runAgent("Vikram ne 500 jama kiye", L, { now: NOW, providers: [good] });
    expect(r.provider).toBe("groq");
    if (r.outcome.kind !== "confirm") throw new Error("expected confirm");
    expect(r.outcome.proposals[0].verified).toBe(true);
  });

  it("flags duplicates within 5 minutes and requires an override", async () => {
    const l = { ...L, entries: [...L.entries, { id: "r", customerId: "c_mohan", direction: "udhaar" as const, amountPaise: 20000, note: "", createdAt: new Date(NOW.getTime() - 60000).toISOString() }] };
    const r = await runAgent("Mohan ne 200 ka saman liya", l, { now: NOW });
    if (r.outcome.kind !== "confirm") throw new Error("expected confirm");
    expect(r.outcome.proposals[0].requiresOverride).toBe(true);
    expect(r.steps.find((s) => s.tool === "self_check_output")?.status).toBe("warn");
  });

  it("answers balance questions read-only and drafts reminders without sending", async () => {
    const b = await runAgent("Ramesh ka kitna baaki hai?", L, { now: NOW });
    if (b.outcome.kind !== "answer") throw new Error("expected answer");
    expect(b.outcome.text).toContain("1,250");
    const r = await runAgent("Ramesh ko reminder bhejo", L, { now: NOW });
    if (r.outcome.kind !== "reminder") throw new Error("expected reminder");
    expect(r.outcome.drafts[0].texts.en).toContain("1,250");
    expect(r.outcome.drafts[0].texts.hi).toContain("1,250");
    expect(tools(r)).toContain("draft_payment_reminder");
  });

  it("exports a statement", async () => {
    const r = await runAgent("statement export karo", L, { now: NOW });
    if (r.outcome.kind !== "export") throw new Error("expected export");
    expect(r.outcome.csv.split("\n").length).toBeGreaterThan(10);
    expect(JSON.parse(r.outcome.json).shopName).toBe("Sharma Kirana Store");
  });

  it("rechecks balances after the owner edits a proposal", async () => {
    const r = await runAgent("Ramesh ne 100 liya", L, { now: NOW });
    if (r.outcome.kind !== "confirm") throw new Error("expected confirm");
    const edited = recheckProposals(L, [{ ...r.outcome.proposals[0], amountPaise: 30000 }], NOW);
    expect(edited[0].balanceAfterPaise).toBe(155000);
  });
});
