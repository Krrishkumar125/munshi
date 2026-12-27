import { describe, expect, it } from "vitest";
import {
  addAlias, applyProposals, balanceOf, dayTotals, demoLedger, importStatement,
  parseAmount, parseLedger, paymentProposal, statement, toStatementJSON, totalOutstanding,
} from "../src/core/index.js";

const now = new Date(2026, 3, 1, 10);
const customer = "c_ramesh";

describe("collections", () => {
  it("parses rupees exactly, including Devanagari digits", () => {
    expect(parseAmount("०.०१")).toBe(1);
    expect(parseAmount(" 123.4 ")).toBe(12340);
    for (const invalid of ["-1", "0", "", "1e3", "0.001", "1.", "Infinity"]) expect(parseAmount(invalid)).toBeNull();
  });
  it("handles partial and final payments, duplicates and advances", () => {
    const initial = demoLedger(now);
    const part = paymentProposal(initial, customer, "100.01", now);
    expect(part.balanceAfterPaise).toBe(114999);
    const next = applyProposals(initial, [part], now);
    expect(paymentProposal(next, customer, "100.01", now).requiresOverride).toBe(true);
    expect(() => paymentProposal(next, customer, "1150", now)).toThrow();
    const settled = applyProposals(next, [paymentProposal(next, customer, "1149.99", now)], now);
    expect(balanceOf(settled, customer)).toBe(0);
    expect(balanceOf(initial, customer)).toBe(125000);
    expect(totalOutstanding(initial) - totalOutstanding(settled)).toBe(125000);
    expect(dayTotals(settled, now).payment).toBe(125000);
    expect(dayTotals(settled, new Date(2026, 3, 2)).payment).toBe(0);
  });
  it("preserves running balances in chronological order including equal timestamps", () => {
    const ledger = demoLedger(now);
    ledger.entries.reverse();
    const part = paymentProposal(ledger, customer, "200", now);
    const next = applyProposals(ledger, [part, { ...part, amountPaise: 1 }], now);
    expect(statement(next, customer).map(r => r.balance)).toEqual([85000,125000,105000,104999]);
  });
  it("rejects aliases that could redirect a payment", () => {
    const ledger = demoLedger(now);
    expect(() => addAlias(ledger, customer, " VICKY ")).toThrow();
    const part = paymentProposal(ledger, customer, "1", now);
    expect(() => applyProposals(ledger, [{ ...part, customerId: "c_mohan" }], now)).toThrow();
  });
  it("opens the app's own statement and recomputes balances from entries", () => {
    const ledger = demoLedger(now);
    const backup = JSON.parse(toStatementJSON(ledger, now));
    backup.totalOutstandingInr = 1;
    expect(importStatement(backup)).toEqual(ledger);
    expect(importStatement(backup.ledger)).toEqual(ledger);
  });
  it("rejects ambiguous IDs, names and unsafe balances", () => {
    const ledger = demoLedger(now);
    expect(() => parseLedger({ ...ledger, customers: [...ledger.customers, ledger.customers[0]] })).toThrow();
    expect(() => parseLedger({ ...ledger, entries: [...ledger.entries, ledger.entries[0]] })).toThrow();
    ledger.customers[0].aliases.push("sunita");
    expect(() => parseLedger(ledger)).toThrow();
    ledger.customers[0].aliases.pop();
    ledger.entries[0].amountPaise = Number.MAX_SAFE_INTEGER;
    expect(() => parseLedger(ledger)).toThrow();
  });
});
