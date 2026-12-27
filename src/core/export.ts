import type { Ledger } from "./types.js";
import { balances, signed, parseLedger } from "./ledger.js";

function csvCell(v: string | number | undefined): string {
  const s = v === undefined ? "" : String(v);
  // Neutralise spreadsheet formula injection and quote everything that needs it.
  const safe = /^\s*[=+\-@]/.test(s) ? "'" + s : s;
  return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
}

export function toCSV(ledger: Ledger): string {
  const names = new Map(ledger.customers.map((c) => [c.id, c.name]));
  const running = new Map<string, number>();
  const rows = [["date", "customer", "type", "amount_inr", "item", "quantity", "unit", "note", "customer_balance_inr"]];
  const sorted = ledger.entries.slice().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  for (const e of sorted) {
    const b = (running.get(e.customerId) ?? 0) + signed(e);
    running.set(e.customerId, b);
    rows.push([e.createdAt, names.get(e.customerId) ?? "?", e.direction, (e.amountPaise / 100).toFixed(2), e.item ?? "", e.quantity === undefined ? "" : String(e.quantity), e.unit ?? "", e.note, (b / 100).toFixed(2)]);
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

/** Accept raw v1 data and the statement wrapper. Never trust computed totals in a backup. */
export function importStatement(value: unknown): Ledger {
  return parseLedger(value && typeof value === "object" && "ledger" in value ? value.ledger : value);
}

export function toStatementJSON(ledger: Ledger, now: Date): string {
  const bals = balances(ledger);
  return JSON.stringify(
    {
      shopName: ledger.shopName,
      exportedAt: now.toISOString(),
      totalOutstandingInr: bals.reduce((s, b) => s + Math.max(0, b.balancePaise), 0) / 100,
      balances: bals.map((b) => ({ customer: b.name, balanceInr: b.balancePaise / 100, lastEntryAt: b.lastEntryAt })),
      ledger,
    },
    null,
    2,
  );
}
