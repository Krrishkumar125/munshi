import { makeId } from "../core/ledger.js";
import { formatINR } from "../core/money.js";

export type Kind = "openingDue" | "openingAdvance" | "udhaar" | "payment";
export type FollowUp = { state: "promise" | "dispute" | "paused" | "note"; date?: string; note: string };
export type Account = {
  id: string;
  name: string;
  label: string;
  active: boolean;
  version: number;
  follow?: FollowUp;
};
export type Movement = {
  id: string;
  intent: string;
  account: string;
  version: number;
  kind: Kind | "reversal";
  amount: number;
  day: string;
  recorded: string;
  reverses?: string;
  replaces?: string;
};
export type Book = {
  version: 2;
  shopId: string;
  shop: string;
  demo: boolean;
  accounts: Account[];
  events: Movement[];
};
export type Action =
  | { type: "create"; id: string; name: string; label: string; opening: number }
  | { type: "profile"; id: string; name: string; label: string }
  | { type: "follow"; id: string; value?: FollowUp }
  | {
      type: "post";
      id: string;
      kind: "udhaar" | "payment";
      amount: number;
      received: boolean;
      repeat: boolean;
    }
  | { type: "correct"; id: string; target: string; kind: Kind; amount: number; received: boolean };

export class LedgerError extends Error {}
export function requireValue(test: unknown, code = "invalid"): asserts test {
  if (!test) throw new LedgerError(code);
}
export function dayValid(s: string) {
  return (
    /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function instant(s: unknown): s is string {
  return (
    typeof s === "string" &&
    dayValid(s.slice(0, 10)) &&
    /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(s) &&
    Number.isFinite(Date.parse(s))
  );
}
// Record shop days in India regardless of the timezone used to open a backup.
const india = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function shopDay(at = new Date()) {
  const parts = india.formatToParts(at);
  return ["year", "month", "day"].map((k) => parts.find((p) => p.type === k)!.value).join("-");
}
export function addDays(day: string, n: number) {
  requireValue(dayValid(day));
  return new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
}
export const opening = (kind: Movement["kind"]) => kind === "openingDue" || kind === "openingAdvance";
export const signed = (kind: Kind, amount: number) =>
  kind === "openingAdvance" || kind === "payment" ? -amount : amount;
// Preserve the owner's spelling for display. Invisible formatting characters
// must not distinguish two accounts or turn a blank label into an identity.
export const keyName = (s: string) =>
  s
    .replace(/\p{Cf}/gu, "")
    .normalize("NFC")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
// Optional Hindi search/display equivalents for the fictional seed only.
const samples = new Map([
  ["Sharma Kirana", "शर्मा किराना"],
  ["Ramesh", "रमेश"],
  ["Station", "स्टेशन"],
  ["Market", "मार्केट"],
  ["Sunita", "सुनीता"],
  ["Priya", "प्रिया"],
  ["Gupta Ji", "गुप्ता जी"],
  ["Mohan", "मोहन"],
  ["Vikram", "विक्रम"],
  ["Sharma Store", "शर्मा स्टोर"],
]);

export function sampleHindi(book: Book, value: string) {
  return book.demo ? (samples.get(value) ?? value) : value;
}
export function conflictingAccount(book: Book, id: string, name: string, label: string) {
  // In the demo, two distinct spellings can become identical after switching to Hindi.
  const same = (a: string, b: string) =>
    keyName(a) === keyName(b) ||
    (book.demo && keyName(sampleHindi(book, a)) === keyName(sampleHindi(book, b)));
  return book.accounts.find(
    (a) =>
      a.id !== id &&
      same(a.name, name.trim()) &&
      (!keyName(a.label) || !keyName(label) || same(a.label, label.trim())),
  );
}
export function emptyBook(shop: string): Book {
  return { version: 2, shopId: makeId("shop"), shop: shop.trim(), demo: false, accounts: [], events: [] };
}

export function history(book: Book, id: string) {
  // Collapse linked corrections at the original position, keeping every prior value inspectable.
  const slots = new Map<string, { event: Movement; earlier: Movement[] }>();
  const rows: { event: Movement; earlier: Movement[] }[] = [];
  for (const event of book.events) {
    if (event.account !== id || event.kind === "reversal") continue;
    const slot = event.replaces ? slots.get(event.replaces) : undefined;
    if (slot) {
      slot.earlier.push(slot.event);
      slot.event = event;
      slots.set(event.id, slot);
    } else {
      const row = { event, earlier: [] as Movement[] };
      slots.set(event.id, row);
      rows.push(row);
    }
  }
  let balance = 0;
  return rows
    .sort(
      (a, b) =>
        a.event.day.localeCompare(b.event.day) ||
        Number(opening(b.event.kind)) - Number(opening(a.event.kind)) ||
        Date.parse((a.earlier[0] ?? a.event).recorded) - Date.parse((b.earlier[0] ?? b.event).recorded),
    )
    .map((row) => {
      const delta = signed(row.event.kind as Kind, row.event.amount);
      balance += delta;
      return { ...row, delta, balance };
    });
}

// Gross receivables never net out money held for a different customer.
export function audit(book: Book) {
  const accounts = book.accounts.map((a) => ({ id: a.id, count: 0, balance: 0 }));
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const links = new Map<string, Movement>();
  for (const e of book.events) {
    const a = byId.get(e.account)!;
    a.count++;
    if (e.kind === "reversal") {
      const prior = links.get(e.reverses!)!;
      a.balance -= signed(prior.kind as Kind, prior.amount);
    } else a.balance += signed(e.kind, e.amount);
    links.set(e.id, e);
  }
  return {
    customers: accounts.length,
    events: book.events.length,
    due: accounts.reduce((acc, a) => acc + Math.max(a.balance, 0), 0),
    advance: accounts.reduce((acc, a) => acc + Math.max(-a.balance, 0), 0),
    accounts,
  };
}
export function period(book: Book, id: string, from: string, to: string) {
  requireValue(
    dayValid(from) && dayValid(to) && from <= to && book.accounts.some((a) => a.id === id),
    "date",
  );
  let start = 0,
    credit = 0,
    paid = 0;
  for (const { event, delta } of history(book, id)) {
    if (event.day > to) continue;
    if (event.day < from || opening(event.kind)) start += delta;
    else if (event.kind === "udhaar") credit += delta;
    else paid -= delta;
  }
  return { start, credit, paid, end: start + credit - paid };
}
export type T = (roman: string, hindi: string) => string;
export function slip(book: Book, id: string, from: string, to: string, t: T) {
  const s = period(book, id, from, to);
  // Never interpolate a private label, note, shop data, phone number or another account.
  const name = book.accounts.find((a) => a.id === id)!.name;
  const publicName = /\p{N}/u.test(name) ? t("Graahak", "ग्राहक") : t(name, sampleHindi(book, name));
  const label = (x: number) =>
    x < 0 ? t("Advance", "अग्रिम जमा") : x ? t("Baaki", "बकाया") : t("Hisaab saaf", "हिसाब साफ़");
  return [
    publicName,
    from + " – " + to,
    t("Pehle", "पहले") + " · " + label(s.start) + " " + formatINR(Math.abs(s.start)),
    t("Naya udhaar", "नया उधार") + " +" + formatINR(s.credit),
    t("Paise mile", "पैसे मिले") + " −" + formatINR(s.paid),
    t("Ab", "अब") + " · " + label(s.end) + " " + formatINR(Math.abs(s.end)),
  ].join("\n");
}
export function repeated(book: Book, id: string, kind: Kind, amount: number, now: Date) {
  return history(book, id).some(
    ({ event }) =>
      event.kind === kind &&
      event.amount === amount &&
      Math.abs(now.getTime() - Date.parse(event.recorded)) <= 300000,
  );
}
export function apply(book: Book, action: Action, intent: string, now: Date): Book {
  const next = { ...book, accounts: book.accounts.slice(), events: book.events.slice() };
  const id = action.id;
  const day = shopDay(now);
  let index = book.accounts.findIndex((a) => a.id === id);
  if (action.type === "create" || action.type === "profile") {
    const name = action.name.trim(),
      label = action.label.trim();
    requireValue(
      (action.type === "create") === (index === -1) &&
        keyName(name) &&
        (!label || keyName(label)) &&
        !conflictingAccount(book, id, name, label),
      "name",
    );
  }
  if (action.type === "create") {
    const name = action.name.trim(),
      label = action.label.trim();
    requireValue(Number.isSafeInteger(action.opening), "amount");
    next.accounts.unshift({ id, name, label, version: 0, active: true });
    index = 0;
  }
  const current = next.accounts[index];
  requireValue(current?.active, "account");
  const account = { ...current, version: current.version + 1 };
  next.accounts[index] = account;
  const event = (
    kind: Movement["kind"],
    amount: number,
    effective = day,
    refs: Partial<Pick<Movement, "reverses" | "replaces">> = {},
  ) => {
    requireValue(Number.isSafeInteger(amount) && amount > 0, "amount");
    const token = kind === "reversal" ? intent + ":reverse" : intent;
    requireValue(!next.events.some((e) => e.intent === token), "duplicate");
    next.events.push({
      id: makeId("evt"),
      account: id,
      intent: token,
      version: account.version,
      kind,
      amount,
      day: effective,
      recorded: now.toISOString(),
      ...refs,
    });
  };
  switch (action.type) {
    case "create":
      if (action.opening)
        event(action.opening > 0 ? "openingDue" : "openingAdvance", Math.abs(action.opening));
      break;
    case "profile":
      account.name = action.name.trim();
      account.label = action.label.trim();
      break;
    case "follow":
      if (action.value) account.follow = action.value;
      else delete account.follow;
      break;
    case "post":
      requireValue(action.kind !== "payment" || action.received, "receipt");
      requireValue(action.repeat || !repeated(book, id, action.kind, action.amount, now), "repeat");
      // A correction can reopen the original debt. A new sale after settlement
      // must not reuse its promise. Preserve the owner's written note and holds.
      if (
        action.kind === "udhaar" &&
        account.follow?.state === "promise" &&
        audit(book).accounts[index].balance <= 0
      ) {
        const { note } = account.follow;
        if (note) account.follow = { state: "note", note };
        else delete account.follow;
      }
      event(action.kind, action.amount);
      break;
    case "correct": {
      const old = history(book, id).find((r) => r.event.id === action.target)?.event;
      requireValue(old && old.kind !== "reversal" && opening(old.kind) === opening(action.kind), "stale");
      requireValue(old.kind !== action.kind || old.amount !== action.amount, "same");
      requireValue(action.kind !== "payment" || action.received, "receipt");
      event("reversal", old.amount, old.day, { reverses: old.id });
      event(action.kind, action.amount, old.day, { replaces: old.id });
      break;
    }
  }
  return next;
}

export function demoBook(now = new Date()) {
  let book = emptyBook("Sharma Kirana");
  book.demo = true;
  const ago = (n: number) => new Date(now.getTime() - n * 86400000);
  const people: [string, string, number][] = [
    ["Ramesh", "Station", 500],
    ["Sunita", "", 1250],
    ["Ramesh", "Market", 680],
    ["Gupta Ji", "", 320],
    ["Mohan", "", 0],
    ["Priya", "", -180],
    ["Vikram", "", 0],
    ["Sharma Store", "", 990],
  ];
  for (let i = people.length - 1; i >= 0; i--) {
    const [name, label, amount] = people[i];
    book = apply(
      book,
      { type: "create", id: "demo-" + i, name, label, opening: amount * 100 },
      "start-" + i,
      ago(14),
    );
  }
  for (const [days, kind, amount] of [
    [2, "udhaar", 340],
    [1, "payment", 200],
  ] as const)
    book = apply(
      book,
      { type: "post", id: "demo-0", kind, amount: amount * 100, received: true, repeat: false },
      "test-" + days,
      ago(days),
    );
  return book;
}
