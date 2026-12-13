import { describe, expect, it } from "vitest";
import { applyProposals, balanceOf, clearLedger, deleteCustomer, demoLedger, parseLedger, recentDuplicates, toCSV, totalOutstanding, emptyLedger, runAgent } from "../src/core/index.js";

const NOW = new Date("2026-12-13T14:30:00Z");

describe("ledger arithmetic", () => {
  it("computes demo balances in integer paise", () => {
    const l = demoLedger(NOW);
    expect(balanceOf(l, "c_ramesh")).toBe(125000);
    expect(balanceOf(l, "c_priya")).toBe(0);
    expect(totalOutstanding(l)).toBe(125000 + 48000 + 30000 + 215000 + 9000);
  });

  it("applies confirmed proposals and creates new customers", async () => {
    const l = demoLedger(NOW);
    const run = await runAgent("Anil ne 70 ka saman liya aur Ramesh ne 250 jama kiye", l, { now: NOW });
    if (run.outcome.kind !== "confirm") throw new Error("expected confirm");
    const next = applyProposals(l, run.outcome.proposals, NOW);
    expect(next.customers.length).toBe(l.customers.length + 1);
    expect(balanceOf(next, "c_ramesh")).toBe(100000);
    const anil = next.customers.find((c) => c.name === "Anil")!;
    expect(balanceOf(next, anil.id)).toBe(7000);
    expect(l.entries.length).toBe(10);
  });

  it("refuses non-integer or non-positive amounts", () => {
    const l = emptyLedger();
    expect(() => applyProposals(l, [{ amountPaise: 0 } as never], NOW)).toThrow();
  });

  it("finds duplicates only within 5 minutes", () => {
    const l = demoLedger(NOW);
    const withRecent = { ...l, entries: [...l.entries, { id: "x", customerId: "c_mohan", direction: "udhaar" as const, amountPaise: 20000, note: "", createdAt: new Date(NOW.getTime() - 4 * 60000).toISOString() }] };
    expect(recentDuplicates(withRecent, "c_mohan", "udhaar", 20000, NOW)).toHaveLength(1);
    expect(recentDuplicates(withRecent, "c_mohan", "udhaar", 20000, new Date(NOW.getTime() + 2 * 60000))).toHaveLength(0);
  });

  it("deletes a customer with their entries, and clears the ledger", () => {
    const l = demoLedger(NOW);
    const d = deleteCustomer(l, "c_ramesh");
    expect(d.customers.some((c) => c.id === "c_ramesh")).toBe(false);
    expect(d.entries.some((e) => e.customerId === "c_ramesh")).toBe(false);
    const c = clearLedger(l);
    expect(c.entries).toHaveLength(0);
    expect(c.shopName).toBe(l.shopName);
  });

  it("round-trips through JSON import validation", () => {
    const l = demoLedger(NOW);
    expect(parseLedger(JSON.parse(JSON.stringify(l)))).toEqual(l);
    expect(() => parseLedger({ version: 1, customers: [], entries: [{ id: "e", customerId: "nope", direction: "udhaar", amountPaise: 1, createdAt: NOW.toISOString() }] })).toThrow();
  });

  it("exports CSV with running balances and formula-injection protection", () => {
    const l = demoLedger(NOW);
    l.entries[0].note = "=HYPERLINK(1)";
    const csv = toCSV(l);
    expect(csv.split("\n")[0]).toContain("customer_balance_inr");
    expect(csv).toContain("'=HYPERLINK(1)");
  });
});
