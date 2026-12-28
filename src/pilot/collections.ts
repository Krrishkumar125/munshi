import {
  addDays,
  audit,
  dayValid,
  demoBook,
  keyName,
  requireValue,
  sampleHindi,
  shopDay,
  type Account,
  type Book,
  type T,
} from "./book.js";
import { formatINR } from "../core/money.js";

export const daysPerPass = 30;
export const priceINR = 79;
export type Pass = { shopId: string; start: string };
export type PassState = "new" | "active" | "expired" | "clock";

export function passFor(value: unknown, shopId: string): Pass | undefined {
  if (!Array.isArray(value)) return;
  const pass = value.find((p) => p?.shopId === shopId);
  if (typeof pass?.start === "string" && dayValid(pass.start) && pass.start < "9999-12-01")
    return { shopId, start: pass.start };
}
export function access(pass: Pass | undefined, today: string): PassState {
  if (!pass) return "new";
  if (today < pass.start) return "clock";
  return today < addDays(pass.start, daysPerPass) ? "active" : "expired";
}
export function beginPass(pass: Pass | undefined, shopId: string, reviewed: string, now: Date): Pass {
  const today = shopDay(now);
  requireValue(reviewed === today, "date");
  const status = access(pass, today);
  requireValue(status === "new" || status === "expired", "stale");
  return { shopId, start: today };
}

// A fresh demonstration only. Never supply dates for an existing book.
export function collectionSample(now = new Date()): Book {
  const book = demoBook(now);
  const today = shopDay(now);
  const promise = (offset: number) => ({ state: "promise" as const, date: addDays(today, offset), note: "" });
  book.accounts[0].follow = promise(0);
  book.accounts[1].follow = promise(-2);
  book.accounts[2].follow = { state: "dispute", note: "" };
  book.accounts[3].follow = promise(2);
  book.accounts[7].follow = { state: "promise", note: "" };
  return book;
}

export type Group = "scheduled" | "undated" | "held";
export type Filter = { group: Group; horizon: "today" | "week" | "custom"; through: string; query: string };
export const initialFilter: Filter = { group: "scheduled", horizon: "week", through: "", query: "" };
export type Item = { person: Account; balance: number; group: Group; date?: string };

export function matches(book: Book, a: Account, query: string) {
  if (!query) return true;
  return [a.name, sampleHindi(book, a.name)].some((name) =>
    [a.label, sampleHindi(book, a.label)].some((label) => keyName(name + " " + label).includes(query)),
  );
}

// No inferred deadlines. The current ledger is the only source of amounts.
export function collections(book: Book, today: string, filter: Filter) {
  const through =
    filter.horizon === "today" ? today : filter.horizon === "week" ? addDays(today, 6) : filter.through;
  const valid = dayValid(through);
  const query = keyName(filter.query);
  const totals = audit(book);
  const counts = { scheduled: 0, undated: 0, held: 0 };
  const rows: Item[] = [];
  let later = 0;
  let latest = through;
  let amount = 0;
  book.accounts.forEach((person, i) => {
    const { balance } = totals.accounts[i];
    if (!person.active || balance <= 0 || !matches(book, person, query)) return;
    const f = person.follow;
    const date = f?.state === "promise" ? f.date : undefined;
    const group: Group =
      f?.state === "dispute" || f?.state === "paused" ? "held" : date ? "scheduled" : "undated";
    if (date && !valid) return;
    if (date && date > through) {
      later++;
      if (date > latest) latest = date;
      return;
    }
    counts[group]++;
    if (group !== filter.group) return;
    amount += balance;
    rows.push({ person, balance, group, date });
  });
  rows.sort(
    (a, b) =>
      (a.date ?? "").localeCompare(b.date ?? "") ||
      a.person.name.localeCompare(b.person.name, "hi") ||
      a.person.label.localeCompare(b.person.label, "hi"),
  );
  return { through, valid, rows, counts, amount, later, latest };
}

// Build the one public message from the chosen ID, never from visible row text.
// A future promise, dispute or pause must never be turned into a request.
export function reminder(book: Book, id: string, today: string, t: T) {
  const i = book.accounts.findIndex((a) => a.id === id);
  const a = book.accounts[i];
  if (!a?.active || a.follow?.state !== "promise" || !a.follow.date || a.follow.date > today) return;
  const balance = audit(book).accounts[i].balance;
  if (balance <= 0) return;
  const name = /\p{N}/u.test(a.name) ? "" : " " + a.name;
  const amount = formatINR(balance);
  return t(
    "Namaste" +
      name +
      ", meri bahi mein " +
      amount +
      " baaki dikh rahe hain. Kripya ek baar hisaab mila lein. Agar aapne paise de diye hain ya rakam alag hai, toh mujhe bata dein. Dhanyavaad.",
    "नमस्ते" +
      (name ? " " + sampleHindi(book, a.name) : "") +
      ", मेरी बही में " +
      amount +
      " बकाया दिख रहे हैं। कृपया एक बार हिसाब मिला लें। अगर आपने पैसे दे दिए हैं या रकम अलग है, तो मुझे बता दें। धन्यवाद।",
  );
}
