import { parseLedger, balances, makeId } from "../core/ledger.js";
import {
  audit,
  dayValid,
  instant,
  keyName,
  opening,
  requireValue,
  shopDay,
  type Account,
  type Book,
  type Movement,
} from "./book.js";

export const maxBytes = 5 * 1024 * 1024;
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const text = (s: unknown, length: number, empty = false) =>
  typeof s === "string" &&
  ((empty && !s) || !!keyName(s)) &&
  s.length <= length &&
  !/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/.test(s);
const key = (s: unknown) => text(s, 160) && typeof s === "string" && s.trim() === s;
function exact(o: unknown, allowed: string[]) {
  requireValue(plain(o) && Object.keys(o).every((k) => allowed.includes(k)));
}
function checkAccount(a: Account, labels: Map<string, Set<string>>) {
  exact(a, ["id", "name", "label", "version", "active", "follow"]);
  requireValue(
    key(a.id) &&
      text(a.name, 60) &&
      text(a.label, 60, true) &&
      positive(a.version) &&
      typeof a.active === "boolean",
  );
  const name = keyName(a.name),
    label = keyName(a.label);
  const seen = labels.get(name) ?? new Set<string>();
  requireValue(!seen.size || (!!label && !seen.has("") && !seen.has(label)), "name");
  seen.add(label);
  labels.set(name, seen);
  if (a.follow !== undefined) {
    const f = a.follow;
    exact(f, ["state", "date", "note"]);
    requireValue(
      ["promise", "dispute", "paused", "note"].includes(f.state) && text(f.note, 240, f.state !== "note"),
    );
    requireValue(
      f.date === undefined || (f.state === "promise" && typeof f.date === "string" && dayValid(f.date)),
      "date",
    );
  }
}

// Validate the entire chain, including adjacent reversal/replacement pairs. A
// balance alone cannot tell us if a history was duplicated or moved to another account.
export function validate(book: Book): Book {
  exact(book, ["version", "shopId", "shop", "demo", "accounts", "events"]);
  requireValue(
    book.version === 2 &&
      key(book.shopId) &&
      text(book.shop, 80) &&
      typeof book.demo === "boolean" &&
      Array.isArray(book.accounts) &&
      Array.isArray(book.events),
  );
  const labels = new Map<string, Set<string>>();
  const accounts = new Map<string, Account>();
  for (const a of book.accounts) {
    checkAccount(a, labels);
    requireValue(!accounts.has(a.id));
    accounts.set(a.id, a);
  }
  const ids = new Map<string, Movement>(),
    versions = new Map<string, number>(),
    firstDay = new Map<string, string>();
  const reversed = new Set<string>(),
    tokens = new Set<string>();
  let volume = 0;
  for (const [i, e] of book.events.entries()) {
    exact(e, [
      "id",
      "intent",
      "account",
      "version",
      "kind",
      "amount",
      "day",
      "recorded",
      "reverses",
      "replaces",
    ]);
    requireValue(key(e.id) && key(e.intent) && !ids.has(e.id) && !tokens.has(e.intent));
    const a = accounts.get(e.account);
    requireValue(
      a &&
        positive(e.version) &&
        e.version <= a.version &&
        positive(e.amount) &&
        instant(e.recorded) &&
        typeof e.day === "string" &&
        dayValid(e.day) &&
        ["udhaar", "payment", "openingDue", "openingAdvance", "reversal"].includes(e.kind),
    );
    volume += e.amount;
    requireValue(Number.isSafeInteger(volume));
    const last = versions.get(e.account) ?? 0;
    const previous = book.events[i - 1];
    if (e.kind === "reversal") {
      const old = ids.get(e.reverses!);
      const replacement = book.events[i + 1];
      requireValue(
        old &&
          old.kind !== "reversal" &&
          !reversed.has(old.id) &&
          old.account === e.account &&
          old.day === e.day &&
          old.amount === e.amount,
      );
      requireValue(
        e.version > last &&
          !Object.hasOwn(e, "replaces") &&
          replacement?.replaces === old.id &&
          replacement.kind !== "reversal" &&
          replacement.account === e.account &&
          replacement.version === e.version &&
          replacement.day === old.day &&
          replacement.recorded === e.recorded &&
          e.intent === replacement.intent + ":reverse" &&
          opening(replacement.kind) === opening(old.kind),
      );
      reversed.add(old.id);
    } else {
      requireValue(!Object.hasOwn(e, "reverses"));
      if (e.replaces !== undefined)
        requireValue(previous?.kind === "reversal" && previous.reverses === e.replaces);
      else {
        // Only a correction can belong to a day other than its recording day.
        requireValue(e.version > last && e.day === shopDay(new Date(e.recorded)));
        if (opening(e.kind)) {
          requireValue(!last);
          firstDay.set(e.account, e.day);
        }
        requireValue(e.day >= (firstDay.get(e.account) ?? ""));
      }
    }
    versions.set(e.account, e.version);
    ids.set(e.id, e);
    tokens.add(e.intent);
  }
  return book;
}

async function digest(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  requireValue(bytes.byteLength <= maxBytes, "size");
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, "0")).join("");
}
export async function backup(book: Book, now = new Date()) {
  validate(book);
  const payload = { schema: 2, exportedAt: now.toISOString(), book, totals: audit(book) };
  const out = JSON.stringify({ ...payload, checksum: await digest(payload) });
  requireValue(new TextEncoder().encode(out).byteLength <= maxBytes, "size");
  return out;
}
function migrate(data: Record<string, unknown>) {
  const raw = "ledger" in data ? data.ledger : data;
  requireValue(plain(raw) && raw.version === 1 && Array.isArray(raw.customers) && Array.isArray(raw.entries));
  requireValue(text(raw.shopName, 80));
  if ("exportedAt" in data) requireValue(instant(data.exportedAt));
  for (const item of raw.customers) {
    requireValue(
      plain(item) &&
        (!("createdAt" in item) || instant(item.createdAt)) &&
        (!("aliases" in item) ||
          (Array.isArray(item.aliases) && item.aliases.every((n: unknown) => text(n, 100)))),
    );
  }
  const v1 = parseLedger(raw);
  const counts = new Map<string, number>();
  const events = v1.entries.map((e, i) => {
    requireValue(instant(e.createdAt));
    const version = (counts.get(e.customerId) ?? 0) + 1;
    counts.set(e.customerId, version);
    return {
      id: e.id,
      intent: "old-" + i,
      account: e.customerId,
      amount: e.amountPaise,
      kind: e.direction,
      day: shopDay(new Date(e.createdAt)),
      recorded: e.createdAt,
      version,
    };
  });
  const b = validate({
    version: 2,
    shop: v1.shopName,
    shopId: makeId("shop"),
    demo: false,
    events,
    accounts: v1.customers.map((c) => ({
      id: c.id,
      name: c.name,
      label: "",
      active: true,
      version: counts.get(c.id) ?? 1,
    })),
  });
  const totals = audit(b);
  const original = balances(v1);
  const before = new Map(original.map((c) => [c.customerId, c.balancePaise]));
  requireValue(
    totals.events === v1.entries.length &&
      totals.customers === original.length &&
      totals.accounts.every((a) => before.get(a.id) === a.balance && a.count === (counts.get(a.id) ?? 0)),
    "mismatch",
  );
  if ("ledger" in data) {
    if ("shopName" in data) requireValue(data.shopName === v1.shopName, "mismatch");
    const list = data.balances;
    if (list !== undefined) {
      requireValue(Array.isArray(list) && list.length === original.length, "mismatch");
      const supplied = new Map(
        list.map((item) => {
          requireValue(plain(item) && typeof item.customer === "string", "mismatch");
          return [item.customer, item] as const;
        }),
      );
      requireValue(
        original.every((a) => {
          const row = supplied.get(a.name);
          return (
            row?.balanceInr === a.balancePaise / 100 &&
            (!("lastEntryAt" in row) || row.lastEntryAt === a.lastEntryAt)
          );
        }),
        "mismatch",
      );
    }
    if ("totalOutstandingInr" in data)
      requireValue(data.totalOutstandingInr === totals.due / 100, "mismatch");
  }
  return b;
}
export async function stage(raw: string) {
  requireValue(new TextEncoder().encode(raw).byteLength <= maxBytes, "size");
  const data: unknown = JSON.parse(raw);
  requireValue(plain(data));
  if ("schema" in data) {
    exact(data, ["schema", "exportedAt", "book", "totals", "checksum"]);
    requireValue(data.schema === 2 && instant(data.exportedAt), "unsupported");
    const book = validate(data.book as Book);
    const totals = audit(book);
    requireValue(
      JSON.stringify(data.totals) === JSON.stringify(totals) &&
        data.checksum === (await digest({ schema: 2, exportedAt: data.exportedAt, book, totals })),
      "mismatch",
    );
    return { book, source: 2 as const, totals };
  }
  const book = migrate(data);
  return { book, source: 1 as const, totals: audit(book) };
}
