import type { Customer, CustomerBalance, Direction, Entry, Ledger, Proposal, RunSummary, AgentRun, Lang } from "./types.js";
import { norm } from "./numbers.js";

export const DUPLICATE_WINDOW_MS = 5 * 60 * 1000;

export function makeId(prefix = "id"): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  const r = g.crypto?.randomUUID ? g.crypto.randomUUID() : Math.random().toString(36).slice(2, 10);
  return prefix + "_" + r;
}

export function emptyLedger(shopName = "My Kirana Store", language: Lang = "hinglish"): Ledger {
  return { version: 1, shopName, language, customers: [], entries: [], runs: [] };
}

export function signed(e: Pick<Entry, "direction" | "amountPaise">): number {
  return e.direction === "udhaar" ? e.amountPaise : -e.amountPaise;
}

/** Balance in paise the customer owes the shop. Positive = owes, negative = advance. */
export function balanceOf(ledger: Ledger, customerId: string): number {
  let b = 0;
  for (const e of ledger.entries) if (e.customerId === customerId) b += signed(e);
  return b;
}

export function balances(ledger: Ledger): CustomerBalance[] {
  const accounts = new Map<string, CustomerBalance>();
  for (const c of ledger.customers) {
    accounts.set(c.id, { customerId: c.id, name: c.name, balancePaise: 0, lastEntryAt: null });
  }
  for (const e of ledger.entries) {
    const account = accounts.get(e.customerId);
    if (!account) throw new Error("Entry has no customer");
    account.balancePaise += signed(e);
    if (!account.lastEntryAt || Date.parse(account.lastEntryAt) < Date.parse(e.createdAt)) account.lastEntryAt = e.createdAt;
  }
  return [...accounts.values()].sort((a, b) => b.balancePaise - a.balancePaise || a.name.localeCompare(b.name));
}

export function totalOutstanding(ledger: Ledger): number {
  return balances(ledger).reduce((s, b) => s + Math.max(0, b.balancePaise), 0);
}

export function findCustomer(ledger: Ledger, name: string | null | undefined): Customer | undefined {
  if (!name) return undefined;
  const n = norm(name.trim());
  return ledger.customers.find((c) => norm(c.name) === n || c.aliases.some((a) => norm(a) === n));
}

export function recentDuplicates(ledger: Ledger, customerId: string, direction: Direction, amountPaise: number, now: Date, windowMs = DUPLICATE_WINDOW_MS): Entry[] {
  const t = now.getTime();
  return ledger.entries.filter((e) => e.customerId === customerId && e.direction === direction && e.amountPaise === amountPaise && Math.abs(t - Date.parse(e.createdAt)) <= windowMs);
}

/** Pure: returns a new ledger with the confirmed proposals written. */
export function applyProposals(ledger: Ledger, proposals: Proposal[], now: Date, idGen: (p: string) => string = makeId): Ledger {
  const customers = ledger.customers.slice();
  const entries = ledger.entries.slice();
  let volume = entries.reduce((total, e) => total + e.amountPaise, 0);
  for (const p of proposals) {
    if (!p.customerName.trim() || (p.direction !== "udhaar" && p.direction !== "payment")) throw new Error("Check the name and transaction type");
    volume += p.amountPaise;
    if (!Number.isSafeInteger(volume)) throw new Error("Amount outside exact ledger range");
    if (!Number.isInteger(p.amountPaise) || p.amountPaise <= 0) throw new Error("Refusing to save a non-positive or non-integer amount");
    let c = p.customerId ? customers.find((x) => x.id === p.customerId) : undefined;
    const match = findCustomer({ ...ledger, customers }, p.customerName);
    if (p.customerId && (!c || match?.id !== p.customerId)) throw new Error("Customer changed. Review this entry again.");
    c ??= match;
    if (!c) {
      c = { id: idGen("cust"), name: p.customerName.trim(), aliases: [], createdAt: now.toISOString() };
      customers.push(c);
    }
    entries.push({
      id: idGen("entry"),
      customerId: c.id,
      direction: p.direction,
      amountPaise: p.amountPaise,
      item: p.item,
      quantity: p.quantity,
      unit: p.unit,
      note: p.sourceText,
      createdAt: now.toISOString(),
    });
  }
  return { ...ledger, customers, entries };
}

export function deleteCustomer(ledger: Ledger, customerId: string): Ledger {
  return { ...ledger, customers: ledger.customers.filter((c) => c.id !== customerId), entries: ledger.entries.filter((e) => e.customerId !== customerId) };
}

export function deleteEntry(ledger: Ledger, entryId: string): Ledger {
  return { ...ledger, entries: ledger.entries.filter((e) => e.id !== entryId) };
}

export function clearLedger(ledger: Ledger): Ledger {
  return { ...emptyLedger(ledger.shopName, ledger.language) };
}

export function addAlias(ledger: Ledger, customerId: string, alias: string): Ledger {
  const a = alias.trim();
  if (!a) return ledger;
  const owner = findCustomer(ledger, a);
  if (owner && owner.id !== customerId) throw new Error("This name already belongs to " + owner.name);
  if (owner) return ledger;
  return { ...ledger, customers: ledger.customers.map((c) => (c.id === customerId && !c.aliases.some((x) => norm(x) === norm(a)) ? { ...c, aliases: [...c.aliases, a] } : c)) };
}

export function recordRun(ledger: Ledger, run: AgentRun, max = 50): Ledger {
  const s: RunSummary = { id: run.id, at: run.at, input: run.input, outcome: run.outcome.kind, provider: run.provider };
  return { ...ledger, runs: [s, ...ledger.runs].slice(0, max) };
}

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** Validate an imported or stored ledger. Throws with a readable message on bad data. */
export function parseLedger(x: unknown): Ledger {
  if (!isObj(x)) throw new Error("Ledger must be an object");
  if (x.version !== 1) throw new Error("Unsupported ledger version");
  const lang = x.language === "en" || x.language === "hi" || x.language === "hinglish" ? x.language : "hinglish";
  if (!Array.isArray(x.customers) || !Array.isArray(x.entries)) throw new Error("Ledger needs customers and entries arrays");
  const customers: Customer[] = x.customers.map((c, i) => {
    if (!isObj(c) || typeof c.id !== "string" || typeof c.name !== "string") throw new Error("Bad customer at index " + i);
    return { id: c.id, name: c.name, aliases: Array.isArray(c.aliases) ? c.aliases.filter((a): a is string => typeof a === "string") : [], createdAt: typeof c.createdAt === "string" ? c.createdAt : new Date(0).toISOString() };
  });
  const ids = new Set(customers.map((c) => c.id));
  if (ids.size !== customers.length) throw new Error("Duplicate customer ID");
  const names = new Map<string, string>();
  for (const c of customers) {
    if (!c.id.trim() || !c.name.trim()) throw new Error("Missing customer ID or name");
    for (const name of [c.name, ...c.aliases]) {
      const key = norm(name.trim());
      if (!key || (names.has(key) && names.get(key) !== c.id)) throw new Error("Ambiguous customer name or alias");
      names.set(key, c.id);
    }
  }
  let volume = 0;
  const entryIds = new Set<string>();
  const entries: Entry[] = x.entries.map((e, i) => {
    if (!isObj(e) || typeof e.id !== "string" || typeof e.customerId !== "string" || !ids.has(e.customerId)) throw new Error("Bad entry at index " + i);
    if (!e.id.trim() || entryIds.has(e.id)) throw new Error("Invalid or duplicate entry ID");
    entryIds.add(e.id);
    if (e.direction !== "udhaar" && e.direction !== "payment") throw new Error("Bad direction at entry " + i);
    if (typeof e.amountPaise !== "number" || !Number.isInteger(e.amountPaise) || e.amountPaise <= 0) throw new Error("Bad amount at entry " + i);
    volume += e.amountPaise;
    if (!Number.isSafeInteger(volume)) throw new Error("Amount outside exact ledger range");
    if (typeof e.createdAt !== "string" || Number.isNaN(Date.parse(e.createdAt))) throw new Error("Bad date at entry " + i);
    return {
      id: e.id, customerId: e.customerId, direction: e.direction, amountPaise: e.amountPaise,
      item: typeof e.item === "string" ? e.item : undefined,
      quantity: typeof e.quantity === "number" ? e.quantity : undefined,
      unit: typeof e.unit === "string" ? e.unit : undefined,
      note: typeof e.note === "string" ? e.note : "", createdAt: e.createdAt,
    };
  });
  const runs: RunSummary[] = Array.isArray(x.runs) ? x.runs.filter(isObj).map((r) => ({ id: String(r.id ?? ""), at: String(r.at ?? ""), input: String(r.input ?? ""), outcome: String(r.outcome ?? ""), provider: String(r.provider ?? "") })).slice(0, 50) : [];
  return { version: 1, shopName: typeof x.shopName === "string" && x.shopName.trim() ? x.shopName : "My Kirana Store", language: lang, customers, entries, runs };
}
