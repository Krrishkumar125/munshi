import { describe, it, expect } from "vitest";
import { addDays, apply, audit, demoBook, shopDay, type Book, type T } from "../src/pilot/book.js";
import {
  access,
  beginPass,
  collectionSample,
  collections,
  initialFilter,
  passFor,
  reminder,
} from "../src/pilot/collections.js";
import { validate } from "../src/pilot/backup.js";

const now = new Date("2026-12-28T18:29:59Z");
const today = shopDay(now);
const station = "demo-0";
const en: T = (roman) => roman,
  hi: T = (_, hindi) => hindi;
const list = (b: Book, change: Partial<typeof initialFilter> = {}) =>
  collections(b, today, { ...initialFilter, ...change });
const pay = (book: Book, amount: number) =>
  apply(
    book,
    { type: "post", id: station, kind: "payment", amount, received: true, repeat: false },
    "receipt",
    now,
  );

describe("weekly list from the current ledger", () => {
  it("does not infer a date or mutate the existing pilot", () => {
    const b = demoBook(now);
    const before = structuredClone(b);
    expect(list(b).rows).toEqual([]);
    expect(list(b, { group: "undated" }).amount).toBe(audit(b).due);
    expect(b).toEqual(before);
  });
  it("uses positive balances only and reconciles all three groups", () => {
    const b = validate(collectionSample(now));
    const week = list(b);
    expect(week.through).toBe("2027-01-03");
    expect(week.counts).toEqual({ scheduled: 3, undated: 1, held: 1 });
    expect(week.amount).toBe(221000);
    expect(week.rows.map((r) => r.person.name)).toEqual(["Sunita", "Ramesh", "Gupta Ji"]);
    expect(week.amount + list(b, { group: "undated" }).amount + list(b, { group: "held" }).amount).toBe(
      audit(b).due,
    );
    expect(list(b, { horizon: "today" }).amount).toBe(189000);
  });
  it("includes overdue and day seven, excludes day eight unless the owner extends the horizon", () => {
    const b = collectionSample(now);
    const date = addDays(today, 7);
    b.accounts[0].follow!.date = addDays(today, 6);
    b.accounts[3].follow!.date = date;
    expect(list(b)).toMatchObject({ amount: 189000, later: 1, latest: date });
    expect(list(b, { query: "Station" }).later).toBe(0);
    expect(list(b, { horizon: "custom", through: date }).amount).toBe(221000);
    expect(list(b, { horizon: "custom", through: "2026-02-30" })).toMatchObject({
      valid: false,
      rows: [],
      amount: 0,
    });
    expect(list(b, { horizon: "custom", through: "2026-12-26" }).amount).toBe(125000);
  });
  it("matches only the intended namesake across scripts, not private notes", () => {
    const b = collectionSample(now);
    b.accounts[1].follow!.note = "Station";
    for (const query of ["रमेश Station", "RAMESH  स्टेशन ", "स्टेशन"])
      expect(list(b, { query }).rows.map((r) => r.person.id)).toEqual([station]);
    expect(list(b, { query: "रमेश", group: "held" }).rows[0].person.label).toBe("Market");
  });
  it("withholds paused, disputed, future, undated, inactive, settled, advance and unknown accounts", () => {
    const b = collectionSample(now);
    b.accounts[0].active = false;
    b.accounts[1].follow = { state: "paused", note: "wait" };
    for (const i of [4, 5]) b.accounts[i].follow = { state: "promise", date: today, note: "" };
    expect(list(b).counts).toEqual({ scheduled: 1, undated: 1, held: 2 });
    for (const id of [...b.accounts.map((a) => a.id), "missing"])
      expect(reminder(b, id, today, en)).toBeUndefined();
    expect(reminder(b, "demo-3", addDays(today, 2), en)).toContain("₹320");
  });
  it("shares only the reviewed balance and public name, and omits names containing numbers", () => {
    const b = collectionSample(now);
    b.accounts[0].follow!.note = "private xyz";
    const text = reminder(b, station, today, hi);
    expect(text).toContain("नमस्ते रमेश");
    expect(text).toContain("₹640");
    expect(text).not.toMatch(/Station|स्टेशन|private|xyz|Market|680|Sunita|Sharma|2026/);
    b.accounts[0].name = "Ramesh ९८७६";
    expect(reminder(b, station, today, en)).toMatch(/^Namaste, meri/);
    expect(reminder(b, station, today, hi)).toMatch(/^नमस्ते, मेरी/);
  });
  it("removes a paid account and restores the corrected amount down to a paisa", () => {
    const b = pay(collectionSample(now), 64000);
    expect(list(b).amount).toBe(157000);
    expect(reminder(b, station, today, en)).toBeUndefined();
    const next = apply(
      b,
      {
        type: "correct",
        id: station,
        target: b.events.at(-1)!.id,
        kind: "payment",
        amount: 63999,
        received: true,
      },
      "fix",
      now,
    );
    expect(list(validate(next)).amount).toBe(157001);
    expect(reminder(next, station, today, en)).toContain("₹0.01");
    expect(list(pay(collectionSample(now), 64001)).amount).toBe(157000);
  });
  it("does not carry a fulfilled promise onto a new credit cycle or lose a private note or hold", () => {
    const b = collectionSample(now);
    b.accounts[0].follow!.note = "keep";
    const sell = (book: Book) =>
      apply(
        book,
        { type: "post", kind: "udhaar", id: station, amount: 850, received: false, repeat: false },
        "sale",
        now,
      );
    expect(reminder(sell(pay(b, 63999)), station, today, en)).toContain("₹8.51");
    const next = validate(sell(pay(b, 64000)));
    expect(next.accounts[0].follow).toEqual({ state: "note", note: "keep" });
    expect(reminder(next, station, today, en)).toBeUndefined();
    b.accounts[0].follow = { state: "dispute", note: "keep" };
    expect(sell(pay(b, 64000)).accounts[0].follow).toEqual(b.accounts[0].follow);
  });
});

describe("local demo access", () => {
  const id = "shop";
  const pass = beginPass(undefined, id, today, now);
  it("includes the first and thirtieth shop day but expires exactly at midnight IST", () => {
    expect(access(pass, "2026-12-27")).toBe("clock");
    expect(access(pass, today)).toBe("active");
    expect(access(pass, shopDay(new Date("2027-01-26T18:29:59Z")))).toBe("active");
    expect(access(pass, shopDay(new Date("2027-01-26T18:30:00Z")))).toBe("expired");
  });
  it("requires an explicit new start after expiry and rejects repeat or out-of-date reviews", () => {
    expect(() => beginPass(pass, id, today, now)).toThrow("stale");
    expect(() => beginPass(undefined, id, today, new Date("2026-12-28T18:30:00Z"))).toThrow("date");
    expect(beginPass(pass, id, "2027-02-01", new Date("2027-02-01T05:00:00Z"))).toEqual({
      shopId: id,
      start: "2027-02-01",
    });
  });
  it("does not apply another shop's demo or malformed dates", () => {
    expect(passFor([pass], id)).toEqual(pass);
    expect(passFor([pass], "other")).toBeUndefined();
    for (const data of [
      null,
      {},
      [],
      [null],
      [{ shopId: id, start: "2026-02-30" }],
      [{ shopId: id, start: 1 }],
    ]) {
      expect(access(passFor(data, id), today)).toBe("new");
    }
  });
});
