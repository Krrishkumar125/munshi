import { describe, expect, it } from "vitest";
import {
  apply,
  audit,
  emptyBook,
  history,
  period,
  shopDay,
  slip,
  type Book,
  type Action,
} from "../src/pilot/book.js";
import { backup, stage, validate } from "../src/pilot/backup.js";
import v1 from "./fixtures/pilot-v1.json";
import { parseLedger } from "../src/core/ledger.js";
import { toStatementJSON } from "../src/core/export.js";
import { practiceBook } from "../frontend/src/counter/model.js";

const today = "2026-12-22";
const at = new Date(today + "T16:00:00Z");
const run = (b: Book, c: Action, now = at) => validate(apply(b, c, "t-" + b.events.length, now));
const start = run(emptyBook("Test"), {
  type: "create",
  id: "a",
  name: "Ramesh",
  label: "Station",
  opening: 50000,
});
const add = run(start, {
  type: "post",
  id: "a",
  amount: 34000,
  kind: "udhaar",
  received: false,
  repeat: false,
});
const paid = run(add, {
  type: "post",
  id: "a",
  amount: 20000,
  kind: "payment",
  received: true,
  repeat: false,
});
const correction: Action = {
  type: "correct",
  target: add.events[1].id,
  id: "a",
  amount: 31000,
  kind: "udhaar",
  received: false,
};
const tomorrow = new Date("2026-12-23T04:00:00Z");
const edited = run(paid, correction, tomorrow);

describe("pilot ledger", () => {
  it("opens at ₹500, reviews ₹640, corrects to ₹610 on the original day and recalculates all subsequent balances", () => {
    expect(period(paid, "a", today, today)).toEqual({ start: 50000, credit: 34000, paid: 20000, end: 64000 });
    expect(period(edited, "a", today, today)).toEqual({
      start: 50000,
      credit: 31000,
      paid: 20000,
      end: 61000,
    });
    expect(period(edited, "a", "2026-12-23", "2026-12-23")).toEqual({
      start: 61000,
      credit: 0,
      paid: 0,
      end: 61000,
    });
    expect(edited.events.slice(-2)).toMatchObject([
      { kind: "reversal", reverses: correction.target, amount: 34000 },
      { replaces: correction.target, amount: 31000 },
    ]);
    expect(history(edited, "a").map((r) => r.balance)).toEqual([50000, 81000, 61000]);
    expect(audit(edited).due).toBe(61000);
    expect(() => run(edited, correction)).toThrow("stale");
    expect(() => run(paid, { ...correction, id: "b" })).toThrow();
  });
  it("keeps multiple corrections linked, even for an opening advance", () => {
    const twice = run(edited, { ...correction, target: edited.events.at(-1)!.id, amount: 28000 }, tomorrow);
    expect(history(twice, "a")[1].earlier.map((e) => e.amount)).toEqual([34000, 31000]);
    const changed = run(
      twice,
      { ...correction, target: start.events[0].id, kind: "openingAdvance", amount: 6000 },
      tomorrow,
    );
    expect(period(changed, "a", today, today)).toEqual({
      start: -6000,
      credit: 28000,
      paid: 20000,
      end: 2000,
    });
    expect(audit(changed).due).toBe(2000);
  });
  it("separates a ₹60 advance from ₹400 still owed by someone else", () => {
    const other = run(paid, { type: "create", id: "b", name: "Ramesh", label: "Market", opening: 40000 });
    const next = run(other, {
      type: "post",
      id: "a",
      amount: 70000,
      kind: "payment",
      received: true,
      repeat: false,
    });
    expect(audit(next)).toMatchObject({ advance: 6000, due: 40000 });
    expect(slip(next, "a", today, today, (r) => r)).toContain("Advance ₹60");
    expect(() => run(next, { type: "create", id: "c", name: "RAMESH", label: "market", opening: 0 })).toThrow(
      "name",
    );
  });
  it("keeps identities and history stable when the owner changes a private label", () => {
    const changed = run(paid, { type: "profile", id: "a", name: "Ramesh", label: "Bus Stop" });
    const two = run(changed, { type: "create", id: "b", name: "Ramesh", label: "Market", opening: 0 });
    expect(() => run(two, { type: "profile", id: "b", name: "ramesh", label: "bus stop" })).toThrow("name");
    expect(changed.events).toEqual(paid.events);
    expect(audit(changed)).toEqual(audit(paid));
    expect(slip(changed, "a", today, today, (r) => r)).not.toContain("Bus Stop");
  });
  it("requires a real receipt and separate intent for repeats", () => {
    const repeated: Action = {
      type: "post",
      kind: "payment",
      id: "a",
      amount: 20000,
      received: false,
      repeat: false,
    };
    expect(() => run(paid, repeated)).toThrow("receipt");
    expect(() => run(paid, { ...repeated, received: true })).toThrow("repeat");
    expect(() => run(paid, { ...correction, kind: "payment" })).toThrow("receipt");
    expect(audit(run(paid, { ...repeated, received: true, repeat: true })).due).toBe(44000);
    expect(() =>
      apply(paid, { ...repeated, received: true, repeat: true }, paid.events[2].intent, at),
    ).toThrow("duplicate");
  });
  it.each(["promise", "dispute", "paused", "note"] as const)("keeps %s out of every statement", (state) => {
    const b = run(paid, { type: "follow", id: "a", value: { state, note: "private note 9876543210" } });
    expect(audit(b)).toEqual(audit(paid));
    expect(slip(b, "a", today, today, (r) => r)).not.toMatch(/private|Station|9876543210/);
    expect(
      slip(
        { ...b, accounts: [{ ...b.accounts[0], name: "रमेश ९८७६५४३२१०" }] },
        "a",
        today,
        today,
        (_, h) => h,
      ),
    ).not.toContain("९८७");
  });
  it("handles India midnight independently of the browser timezone", () => {
    const first = new Date("2026-12-22T18:29:59.999Z"),
      second = new Date("2026-12-22T18:30:00.000Z");
    expect(shopDay(first)).toBe(today);
    expect(shopDay(second)).toBe("2026-12-23");
    const before = run(
      start,
      { type: "post", id: "a", amount: 5000, kind: "payment", received: true, repeat: false },
      first,
    );
    const both = run(
      before,
      { type: "post", id: "a", amount: 6000, kind: "payment", received: true, repeat: false },
      second,
    );
    expect(period(both, "a", "2026-12-23", "2026-12-23")).toEqual({
      start: 45000,
      credit: 0,
      paid: 6000,
      end: 39000,
    });
    expect(() => period(both, "a", "2026-02-30", today)).toThrow();
  });
  it("requires repeat acknowledgement at exactly five minutes, then releases the check", () => {
    const again: Action = {
      type: "post",
      id: "a",
      kind: "payment",
      amount: 20000,
      received: true,
      repeat: false,
    };
    expect(() => run(paid, again, new Date(+at + 300000))).toThrow("repeat");
    expect(audit(run(paid, again, new Date(+at + 300001))).due).toBe(44000);
  });
  it("corrects the direction of a past entry without moving a paisa into today's sales", async () => {
    const update = run(paid, { ...correction, kind: "payment", amount: 31051, received: true }, tomorrow);
    const { book, totals } = await stage(await backup(update));
    expect(history(book, "a").map((r) => r.balance)).toEqual([50000, 18949, -1051]);
    expect(totals).toMatchObject({ due: 0, advance: 1051 });
    expect(period(book, "a", today, today)).toEqual({ start: 50000, credit: 0, paid: 51051, end: -1051 });
    expect(period(book, "a", "2026-12-23", "2026-12-23")).toEqual({
      start: -1051,
      credit: 0,
      paid: 0,
      end: -1051,
    });
    expect(slip(book, "a", today, today, (_, h) => h)).toContain("अग्रिम जमा ₹10.51");
  });
});

describe("file boundary", () => {
  it("orders imported entries by their original instant, even after a later correction", async () => {
    const raw = structuredClone(v1);
    raw.ledger.entries.reverse();
    const { book } = await stage(JSON.stringify(raw));
    expect(history(book, "station").map((r) => r.balance)).toEqual([50000, 84000, 64000]);
    const next = run(
      book,
      { type: "correct", id: "station", target: "two", amount: 31000, kind: "udhaar", received: false },
      tomorrow,
    );
    expect(history(next, "station").map((r) => r.balance)).toEqual([50000, 81000, 61000]);
    expect((await stage(await backup(next))).book).toEqual(next);
  });
  it("refuses to infer a shop, accept invisible identities or silently change dates", async () => {
    const bad = structuredClone(v1.ledger);
    for (const input of [
      { ...bad, shopName: undefined },
      { ...bad, customers: [{ ...bad.customers[0], name: "\u200b" }, bad.customers[1]] },
      { ...bad, customers: [{ ...bad.customers[0], createdAt: "broken" }, bad.customers[1]] },
      { ...bad, entries: [{ ...bad.entries[0], createdAt: "2026-12-10T24:00:00Z" }] },
      { ...v1, exportedAt: "2026-02-30T12:00:00Z" },
      { ...v1, balances: [{ ...v1.balances[0], lastEntryAt: null }, v1.balances[1]] },
    ])
      await expect(stage(JSON.stringify(input))).rejects.toThrow();
    const moved = structuredClone(paid);
    moved.events[2].day = "2026-12-23";
    expect(() => validate(moved)).toThrow();
  });
  it("matches all v1 IDs and totals for both raw and wrapped files", async () => {
    for (const source of [v1, v1.ledger, JSON.parse(toStatementJSON(parseLedger(v1.ledger), at))]) {
      const { book, totals } = await stage(JSON.stringify(source));
      expect(totals).toEqual({
        customers: 2,
        events: 4,
        due: 64000,
        advance: 6000,
        accounts: [
          { id: "station", count: 3, balance: 64000 },
          { id: "market", count: 1, balance: -6000 },
        ],
      });
      expect(book.events.map((e) => e.id)).toEqual(["one", "two", "three", "four"]);
      const raw = await backup(book);
      expect(raw).not.toMatch(/PRIVATE|runs|aliases|settings/);
      expect((await stage(raw)).book).toEqual(book);
    }
  });
  it("imports a fresh copy of the actual counter seed and a corrected v2 book", async () => {
    const { totals } = await stage(JSON.stringify(practiceBook(at)));
    expect(totals).toMatchObject({ customers: 8, events: 10, due: 463000, advance: 0 });
    expect((await stage(await backup(edited))).book).toEqual(edited);
  });
  it("rejects changed checksums, claims, unknown fields and truncation", async () => {
    const raw = await backup(edited);
    for (const bad of [
      raw.slice(0, -2),
      raw.replace("Ramesh", "Ram"),
      raw.replace('"due":61000', '"due":0'),
      raw.replace('"schema":2', '"schema":3'),
      raw.replace('"book":{', '"book":{"runs":[],'),
      JSON.stringify({ ...v1, totalOutstandingInr: 580 }),
      JSON.stringify({ ...v1, totalOutstandingInr: 0 }),
      JSON.stringify({ ...v1, balances: [] }),
    ])
      await expect(stage(bad)).rejects.toThrow();
  });
  it("rejects dangling or forged correction links independently of the checksum", () => {
    for (const key of ["reverses", "amount", "account", "intent", "day", "recorded", "version"]) {
      const b = structuredClone(edited);
      Object.assign(b.events[3], { [key]: "bad" });
      expect(() => validate(b)).toThrow();
    }
    expect(() => validate({ ...edited, events: edited.events.slice(0, -1) })).toThrow();
  });
  it.each(["negative", "repeat", "unknown", "fraction", "date", "name", "alias", "version"])(
    "rejects a bad v1 %s",
    async (problem) => {
      const b = structuredClone(v1.ledger);
      const e = b.entries[1];
      if (problem === "negative") e.amountPaise = -1;
      if (problem === "fraction") e.amountPaise = 0.5;
      if (problem === "repeat") e.id = b.entries[0].id;
      if (problem === "unknown") e.customerId = "unknown";
      if (problem === "date") e.createdAt = "2026-02-30T01:00:00Z";
      if (problem === "name") b.customers[0].name = b.customers[1].name;
      if (problem === "alias") b.customers[0].aliases = b.customers[1].aliases;
      if (problem === "version") b.version = 12;
      await expect(stage(JSON.stringify(b))).rejects.toThrow();
    },
  );
});
