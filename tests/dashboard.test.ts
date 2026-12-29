import { describe, expect, it } from "vitest";
import { homeView, counterKey, classicKey } from "../frontend/src/routes";
import { collectionSample } from "../src/pilot/collections.js";
import { apply } from "../src/pilot/book.js";
import { directory, findRows } from "../src/pilot/directory.js";
import { capture } from "../src/pilot/capture.js";

const date = new Date("2026-12-29T20:00Z");
const book = collectionSample(date);

describe("returning owners keep their books", () => {
  it.each([
    ["", {}, "dukaan"],
    ["#collections", {}, "collections"],
    ["", { [counterKey]: "not valid" }, "practice"],
    ["", { [classicKey]: "" }, "classic"],
    ["", { [classicKey]: "old", [counterKey]: "new" }, "classic"],
    ["#classic", { [counterKey]: "old" }, "classic"],
    ["#counter", { [classicKey]: "old" }, "practice"],
  ] as const)("selects %s %o as %s", (hash, data, view) => {
    expect(homeView(hash, (key) => (data as Record<string, string>)[key] ?? null)).toBe(view);
  });
  it("keeps recovery accessible if browser storage is blocked", () => {
    expect(
      homeView("", () => {
        throw new Error("blocked");
      }),
    ).toBe("classic");
  });
});

describe("balance filters", () => {
  const { rows } = directory(book);
  it.each(["STATION   रमेश", "स्टे Ramesh", "रमेश Station", "ramesh sta", "Ramesh\u200B  स्टेशन"])(
    "searches private labels in either order for %s",
    (input) => {
      const results = findRows(rows, input, "due");
      expect(results.visible.map(({ a }) => a.id)).toEqual(["demo-0"]);
      expect(results.counts).toEqual({ all: 1, due: 1, settled: 0, advance: 0 });
    },
  );
  it("preserves both namesakes and excludes private note text", () => {
    const changed = apply(
      book,
      { type: "follow", id: "demo-0", value: { state: "note", note: "Private word" } },
      "note",
      date,
    );
    expect(findRows(rows, "Ramesh", "all").visible).toHaveLength(2);
    expect(findRows(directory(changed).rows, "Private", "all").visible).toHaveLength(0);
  });
  it("separates settled balances and advances down to a single paisa", () => {
    const paid = (amount: number) =>
      apply(
        book,
        { type: "post", id: "demo-0", kind: "payment", received: true, repeat: false, amount },
        "paid",
        date,
      );
    for (const [amount, group] of [
      [63999, "due"],
      [64000, "settled"],
      [64001, "advance"],
    ] as const) {
      const index = directory(paid(amount));
      expect(findRows(index.rows, "Station", group).visible[0].b).toBe(64000 - amount);
      expect(index.totals.advance).toBe(18000 + Math.max(0, amount - 64000));
      expect(index.totals.due).toBe(324000 + Math.max(0, 64000 - amount));
    }
  });
});

describe("read-only questions with no customer", () => {
  it.each([
    ["आज कितने पैसे मिले?", "paid"],
    ["Aaj kitne paise mile?", "paid"],
    ["आज कितना जमा हुआ।", "paid"],
    ["aaj kitna udhar diya", "credit"],
    ["आज कितना उधार दिया है?", "credit"],
    ["आज kitna udhaar diya?", "credit"],
    ["कुल बकाया कितना है?", "due"],
    ["Total kitna baaki hai", "due"],
    ["कुल एडवांस कितना है?", "advance"],
    ["Kul advance kitna hai", "advance"],
  ])("%s only selects a metric", async (text, metric) => {
    const before = structuredClone(book);
    expect(await capture(book, text)).toEqual({ kind: "summary", metric });
    expect(book).toEqual(before);
  });
  it.each([
    "Ramesh ka kitna baaki hai?",
    "Sunita ko 500 udhaar",
    "aaj kitne paise mile 100",
    "आज कितने पैसे मिले और रमेश को 200 उधार",
  ])("does not treat %s as a shop total", async (input) => {
    expect(await capture(book, input)).not.toHaveProperty("metric");
  });
});
