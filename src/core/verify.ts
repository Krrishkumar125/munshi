import type { ExtractedEntry, Span } from "./types.js";
import { norm, numbersIn, tokenize } from "./numbers.js";
import type { ParseContext } from "./parser.js";

export interface EntryVerification {
  amountOk: boolean;
  amountSpan?: Span;
  customerOk: boolean;
  customerSpan?: Span;
  notes: string[];
}

/** Check that the amount and the customer a parser produced really appear in the owner's words. */
export function verifyEntry(input: string, e: ExtractedEntry, ctx: ParseContext): EntryVerification {
  const notes: string[] = [];
  const nums = numbersIn(input);
  let amountOk = false;
  let amountSpan: Span | undefined;
  if (e.amount !== null) {
    const match = nums.find((n) => n.role !== "quantity" && Math.abs(n.value - e.amount!) < 0.005);
    if (match) {
      amountOk = true;
      amountSpan = match.span;
      notes.push("Amount " + e.amount + " found in input at \"" + input.slice(match.span[0], match.span[1]) + "\"");
    } else if (e.rate !== undefined && e.quantity !== undefined) {
      const r = nums.find((n) => n.role !== "quantity" && Math.abs(n.value - e.rate!) < 0.005);
      const q = nums.find((n) => n.role === "quantity" && Math.abs(n.value - e.quantity!) < 0.005);
      if (r && q && Math.abs(r.value * q.value - e.amount) < 0.005) {
        amountOk = true;
        amountSpan = r.span;
        notes.push("Amount " + e.amount + " = " + q.value + " x " + r.value + " (rate and quantity both found in input)");
      }
    }
    if (!amountOk) notes.push("Amount " + e.amount + " NOT found in input");
  }
  let customerOk = false;
  let customerSpan: Span | undefined;
  if (e.customer) {
    const wanted = new Set<string>([norm(e.customer)]);
    const known = ctx.knownCustomers.find((c) => norm(c.name) === norm(e.customer!));
    if (known) for (const a of known.aliases) wanted.add(norm(a));
    const toks = tokenize(input);
    for (const label of wanted) {
      const parts = label.trim().split(/\s+/);
      const at = toks.findIndex((_, i) => parts.every((word, j) => toks[i + j]?.norm === word));
      if (at !== -1) {
        customerOk = true;
        customerSpan = [toks[at].start, toks[at + parts.length - 1].end];
        break;
      }
    }
    notes.push(customerOk ? "Customer \"" + e.customer + "\" found in input" : "Customer \"" + e.customer + "\" NOT found in input");
  }
  return { amountOk, amountSpan, customerOk, customerSpan, notes };
}
