import { describe, expect, it } from "vitest";
import { applyProposals, balanceOf, parseLedger, runAgent } from "../src/core/index.js";
import suite from "./fixtures/munshi-56.json";

const now = new Date(suite.testTime);
const guided: Record<string, string[]> = suite.extraAliasesForGuidedOnly;

// Frozen pre-change fixture. "observed" is the historical baseline, never the oracle.
describe("Phase 1 • 56 independent counter notes", () => {
  it.each(suite.cases)("$id · $group · $input", async (c) => {
    const ledger = parseLedger(structuredClone(suite.fixture));
    if (c.group === "Guided") {
      for (const customer of ledger.customers) customer.aliases.push(...(guided[customer.id] ?? []));
    }
    const before = structuredClone(ledger);
    const { outcome } = await runAgent(c.input, ledger, { now });
    expect(ledger).toEqual(before);
    expect(outcome.kind).toBe(c.expected.kind);
    if (c.expected.kind === "clarify") {
      expect(outcome).not.toHaveProperty("proposals");
      return;
    }
    if (outcome.kind !== "confirm" || !c.expected.proposals) throw new Error("Expected a review");
    expect(
      outcome.proposals.map(({ customerId, direction, amountPaise }) => ({
        customerId,
        direction,
        amountPaise,
      })),
    ).toEqual(c.expected.proposals);
    const expected = new Map(ledger.customers.map((a) => [a.id, balanceOf(ledger, a.id)]));
    for (const [i, p] of c.expected.proposals.entries()) {
      const from = expected.get(p.customerId)!;
      const to = from + (p.direction === "udhaar" ? p.amountPaise : -p.amountPaise);
      expect(outcome.proposals[i]).toMatchObject({
        balanceBeforePaise: from,
        balanceAfterPaise: to,
        verified: true,
        isNewCustomer: false,
      });
      expected.set(p.customerId, to);
    }
    const simulated = applyProposals(ledger, outcome.proposals, now);
    for (const [id, due] of expected) expect(balanceOf(simulated, id)).toBe(due);
    expect(ledger).toEqual(before);
  });
});
