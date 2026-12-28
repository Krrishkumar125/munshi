import { dayValid, opening, requireValue, shopDay, signed, type Book } from "./book.js";
import { normalizeDigits } from "../core/numbers.js";

export type PeriodRow = {
  id: string;
  start: number;
  credit: number;
  paid: number;
  end: number;
  count: number;
};

// Reversals cancel their targets, including a replacement corrected again.
// Group the entire book in one pass so cost does not grow by accounts × entries.
export function daybook(book: Book, from: string, to: string) {
  requireValue(dayValid(from) && dayValid(to) && from <= to, "date");
  const rows = book.accounts.map(({ id }) => ({ id, start: 0, credit: 0, paid: 0, end: 0, count: 0 }));
  const byId = new Map(rows.map((r) => [r.id, r]));
  const cancelled = new Set<string>();
  let corrections = 0;
  for (const e of book.events)
    if (e.kind === "reversal") {
      cancelled.add(e.reverses!);
      const entered = shopDay(new Date(e.recorded));
      if (entered >= from && entered <= to) corrections++;
    }
  for (const e of book.events) {
    if (e.kind === "reversal" || cancelled.has(e.id) || e.day > to) continue;
    const row = byId.get(e.account)!;
    const delta = signed(e.kind, e.amount);
    if (e.day < from || opening(e.kind)) row.start += delta;
    else {
      if (e.kind === "udhaar") row.credit += delta;
      else row.paid -= delta;
      row.count++;
    }
    row.end += delta;
  }
  const totals = { credit: 0, paid: 0, due: 0, advance: 0, count: 0, openingDue: 0, openingAdvance: 0 };
  for (const row of rows) {
    totals.credit += row.credit;
    totals.paid += row.paid;
    totals.due += Math.max(0, row.end);
    totals.advance += Math.max(0, -row.end);
    totals.count += row.count;
    totals.openingDue += Math.max(0, row.start);
    totals.openingAdvance += Math.max(0, -row.start);
  }
  return { rows, from, to, corrections, ...totals };
}
export type Daybook = ReturnType<typeof daybook>;

// Empty is unknown. Zero must be explicit. No floating point rupee arithmetic.
export function counted(input: string): number | null {
  const text = normalizeDigits(input.trim());
  if (!/^\d{1,13}(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, part = ""] = text.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}

export function reconcile(cash: string, bank: string, expected: number) {
  const a = counted(cash),
    b = counted(bank);
  if (a === null || b === null) return null;
  return { sum: a + b, difference: a + b - expected };
}

const decimal = (n: number) =>
  (n < 0 ? "-" : "") + Math.floor(Math.abs(n) / 100) + "." + String(Math.abs(n) % 100).padStart(2, "0");
// Export only non-executable columns. Names and other free text stay in the local directory.
export function daybookCsv(report: Daybook) {
  const lines = [
    "from_ist,to_ist,account_no,opening_due_inr,opening_advance_inr,credit_inr,received_inr,closing_due_inr,closing_advance_inr,transactions",
  ];
  report.rows.forEach((r, i) => {
    lines.push(
      [
        report.from,
        report.to,
        i + 1,
        ...[
          Math.max(0, r.start),
          Math.max(0, -r.start),
          r.credit,
          r.paid,
          Math.max(0, r.end),
          Math.max(0, -r.end),
        ].map(decimal),
        r.count,
      ].join(","),
    );
  });
  return lines.join("\r\n") + "\r\n";
}
