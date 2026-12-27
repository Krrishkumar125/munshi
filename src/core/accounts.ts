import { balanceOf, makeId, recentDuplicates, signed } from "./ledger.js";
import { normalizeDigits } from "./numbers.js";
import type { Ledger, Proposal } from "./types.js";

/** Manual entries never round away fractional paise. */
export function parseAmount(input: string): number | null {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(normalizeDigits(input.trim()));
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return paise || null;
}

export function statement(ledger: Ledger, customerId: string) {
  let balance = 0;
  return ledger.entries.filter(e => e.customerId === customerId)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    .map(entry => {
      balance += signed(entry);
      return { entry, balance };
    });
}

/** Current local calendar day, including daylight-saving and month boundaries. */
export function dayTotals(ledger: Ledger, now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const totals = { udhaar: 0, payment: 0 };
  for (const entry of ledger.entries) {
    const time = Date.parse(entry.createdAt);
    if (time >= start.getTime() && time < end.getTime()) totals[entry.direction] += entry.amountPaise;
  }
  return totals;
}

/** A settlement is a proposal. Never silently pay off, overpay or change the ledger. */
export function paymentProposal(ledger: Ledger, customerId: string, input: string, now: Date): Proposal {
  const customer = ledger.customers.find(c => c.id === customerId);
  const amountPaise = parseAmount(input);
  const due = balanceOf(ledger, customerId);
  if (!customer || !amountPaise || amountPaise > due) throw new Error("Check the payment against the amount due");
  const duplicate = recentDuplicates(ledger, customerId, "payment", amountPaise, now).length > 0;
  return {
    id: makeId("payment"), customerId, customerName: customer.name, isNewCustomer: false,
    amountPaise, direction: "payment", balanceBeforePaise: due, balanceAfterPaise: due - amountPaise,
    clauseIndex: 0, sourceSpan: [0, 0], spans: {}, sourceText: "Payment received",
    verified: false, verificationNote: "Entered by hand", requiresOverride: duplicate,
    warnings: duplicate ? [{ kind: "duplicate", message: "A matching payment was recorded in the last five minutes." }] : [],
  };
}
