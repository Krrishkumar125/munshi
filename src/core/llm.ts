import type { Direction, ExtractedEntry, Extraction, Intent } from "./types.js";
import type { ParseContext } from "./parser.js";

/** Prompt shared by every hosted model provider. Output is always re-verified in code. */
export function buildExtractionPrompt(input: string, ctx: ParseContext): { system: string; user: string } {
  const known = ctx.knownCustomers.map((c) => c.name + (c.aliases.length ? " (" + c.aliases.join(", ") + ")" : "")).join("; ") || "none yet";
  const system = [
    "You extract shop credit (udhaar) ledger entries from a kirana shop owner's note.",
    "The note may be Hinglish, English or Hindi in Devanagari.",
    "Return ONLY JSON: {\"intent\":\"record|balance|reminder|export|unknown\",\"entries\":[{\"customer\":string|null,\"direction\":\"udhaar|payment\"|null,\"amount\":number|null,\"item\":string|null,\"quantity\":number|null,\"unit\":string|null}],\"queryCustomer\":string|null,\"queryAll\":boolean}.",
    "udhaar = customer took goods or cash on credit and now owes more. payment = customer paid money back (jama).",
    "'X ne liya' is udhaar. 'X ne diya / jama kiya' is payment. 'X ko diya' is udhaar.",
    "If the direction is unclear (for example 'Ramesh ko 500'), set direction to null. Never guess.",
    "If no rupee amount is stated, set amount to null. Never invent or estimate a number.",
    "Quantities like '2 kilo' are not amounts. Convert Hindi number words: sau=100, dedh sau=150, dhai sau=250, hazaar=1000.",
    "Use the customer name exactly as written in the note. Known customers: " + known + ".",
  ].join("\n");
  return { system, user: input };
}

const INTENTS: Intent[] = ["record", "balance", "reminder", "export", "unknown"];

function str(x: unknown): string | null {
  return typeof x === "string" && x.trim() ? x.trim() : null;
}
function num(x: unknown): number | null {
  if (typeof x === "number" && Number.isFinite(x) && x > 0) return x;
  if (typeof x === "string" && /^\d+(\.\d+)?$/.test(x.trim())) return parseFloat(x);
  return null;
}

/** Turn untrusted model JSON into an Extraction, rejecting anything malformed. */
export function coerceExtraction(raw: unknown, input: string): Extraction {
  if (typeof raw !== "object" || raw === null) throw new Error("Model output is not an object");
  const o = raw as Record<string, unknown>;
  const intent = INTENTS.includes(o.intent as Intent) ? (o.intent as Intent) : "unknown";
  const list = Array.isArray(o.entries) ? o.entries : [];
  if (list.length > 20) throw new Error("Model returned too many entries");
  const entries: ExtractedEntry[] = list.map((x, i) => {
    const e = (typeof x === "object" && x !== null ? x : {}) as Record<string, unknown>;
    const d = e.direction === "udhaar" || e.direction === "payment" ? (e.direction as Direction) : null;
    const amount = num(e.amount);
    return {
      clauseIndex: i,
      clauseText: input,
      clauseSpan: [0, input.length],
      customer: str(e.customer),
      direction: d,
      amount,
      amountCandidates: amount === null ? [] : [amount],
      item: str(e.item) ?? undefined,
      quantity: num(e.quantity) ?? undefined,
      unit: str(e.unit) ?? undefined,
    };
  });
  return { intent, entries, queryCustomer: str(o.queryCustomer), queryAll: o.queryAll === true };
}

export function parseModelJSON(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object in model output");
  return JSON.parse(text.slice(start, end + 1));
}
