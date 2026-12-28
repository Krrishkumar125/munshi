import {
  applyProposals,
  balanceOf,
  emptyLedger,
  findCustomer,
  makeId,
  norm,
  numbersIn,
  parseAmount,
  recheckProposals,
  runAgent,
  signed,
  tokenize,
  toPaise,
  type ClarifyReason,
  type Direction,
  type Ledger,
  type Proposal,
} from "../../../src/core/index.js";

// Only this practice book is ever opened in Counter. No agent settings or prior notes.
export const counterKey = "munshi:practice:v1";
export const trials = { A: 500, B: 600, C: 700 } as const;
export function practiceBook(now = new Date(), trial: keyof typeof trials = "A"): Ledger {
  const data = emptyLedger("Sharma Kirana", "hinglish");
  const people: [string, string, number][] = [
    ["Sharma Store", "शर्मा स्टोर", 850],
    ["Ramesh Station", "रमेश स्टेशन", trials[trial]],
    ["Ramesh Market", "रमेश मार्केट", 680],
    ["Gupta Ji", "गुप्ता जी", 320],
    ["Sunita", "सुनीता", 1250],
    ["Mohan", "मोहन", 490],
    ["Priya", "प्रिया", 180],
    ["Vikram", "विक्रम", 220],
  ];
  const day = (ago: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago, 11).toISOString();
  for (const [i, [name, hi, amount]] of people.entries()) {
    const id = "practice-" + i;
    data.customers.push({ id, name, aliases: [hi], createdAt: day(12) });
    data.entries.push({
      id: "old-" + i,
      customerId: id,
      direction: "udhaar",
      amountPaise: amount * 100,
      createdAt: day(i + 1),
      note: "",
    });
  }
  // One worked example. Leave both Ramesh accounts untouched for the paired trial.
  const customerId = data.customers[0].id;
  const when = (minutes: number) =>
    new Date(Math.max(new Date(now).setHours(0, 0, 0, 0), now.getTime() - minutes * 60000)).toISOString();
  data.entries.push(
    { id: "credit", customerId, direction: "udhaar", amountPaise: 34000, createdAt: when(55), note: "" },
    { id: "paid", customerId, direction: "payment", amountPaise: 20000, createdAt: when(12), note: "" },
  );
  return data;
}

export function newCustomer(book: Ledger, raw: string, now: Date) {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!/^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,39}$/u.test(name) || findCustomer(book, name)) return null;
  if (book.customers.some((c) => [c.name, ...c.aliases].some((n) => norm(n).startsWith(norm(name) + " "))))
    return null;
  const customer = { id: makeId("practice"), name, aliases: [], createdAt: now.toISOString() };
  return { customer, book: { ...book, customers: [customer, ...book.customers] } };
}

export function period(book: Ledger, id: string, now: Date, days: 1 | 7) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).getTime();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const result = { opening: 0, udhaar: 0, payment: 0, closing: 0 };
  for (const e of book.entries) {
    if (e.customerId !== id) continue;
    const created = Date.parse(e.createdAt);
    if (created < start) result.opening += signed(e);
    else if (created < end) result[e.direction] += e.amountPaise;
  }
  result.closing = result.opening + result.udhaar - result.payment;
  return result;
}

export function draft(book: Ledger, id: string, direction: Direction, input: string, now: Date): Proposal {
  const customer = book.customers.find((c) => c.id === id);
  const amountPaise = parseAmount(input);
  if (!customer || !amountPaise) throw new Error("Invalid counter entry");
  const [proposal] = recheckProposals(
    book,
    [
      {
        id: makeId("review"),
        customerId: id,
        customerName: customer.name,
        isNewCustomer: false,
        amountPaise,
        direction,
        balanceBeforePaise: 0,
        balanceAfterPaise: 0,
        warnings: [],
        requiresOverride: false,
        clauseIndex: 0,
        sourceText: "",
        sourceSpan: [0, 0],
        spans: {},
        verified: false,
        verificationNote: "Counter",
      },
    ],
    now,
  );
  return proposal;
}

export function confirm(book: Ledger, p: Proposal, now: Date, repeatAcknowledged = false): Ledger {
  if (p.requiresOverride && !repeatAcknowledged) throw new Error("Confirm the repeated entry");
  const id = "entry-" + p.id;
  if (
    !p.customerId ||
    book.entries.some((e) => e.id === id) ||
    balanceOf(book, p.customerId) !== p.balanceBeforePaise
  )
    throw new Error("Stale review");
  const next = applyProposals(book, [p], now, () => id);
  if (balanceOf(next, p.customerId) !== p.balanceAfterPaise) throw new Error("Stale amount");
  return next;
}

type ReadResult =
  | { error: ClarifyReason | "different" | "separate" }
  | { direction: Direction; input: string };

// A plain spoken amount is usable only after choosing the direction. A full
// note must independently match the selected account. Never guess a name.
export async function readNote(
  book: Ledger,
  id: string,
  text: string,
  chosen: Direction | null,
): Promise<ReadResult> {
  const { outcome } = await runAgent(text, book);
  let paise: number;
  let direction: Direction;
  if (outcome.kind === "confirm") {
    if (outcome.proposals.length !== 1) return { error: "separate" };
    const [p] = outcome.proposals;
    if (p.customerId !== id || !p.verified || (chosen && p.direction !== chosen))
      return { error: "different" };
    paise = p.amountPaise;
    direction = p.direction;
  } else {
    if (outcome.kind !== "clarify") return { error: "separate" };
    if (outcome.reason !== "unknown_customer") return { error: outcome.reason };
    const amounts = numbersIn(text);
    const a = amounts[0];
    if (
      !chosen ||
      amounts.length !== 1 ||
      a.role === "quantity" ||
      !tokenize(text).every(
        (t) =>
          (t.start >= a.span[0] && t.end <= a.span[1]) ||
          ["rupaye", "रुपये", "रुपए", "rupees", "rs", "।", "."].includes(t.norm),
      )
    )
      return { error: "separate" };
    direction = chosen;
    paise = toPaise(a.value);
  }
  const input = (paise / 100).toFixed(2).replace(/\.00$/, "");
  return parseAmount(input) === paise ? { direction, input } : { error: "invalid_amount" };
}
