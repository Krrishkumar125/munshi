import { describe, expect, it } from "vitest";
import { draft, confirm, newCustomer, period, practiceBook, readNote } from "../frontend/src/counter/model";
import { balanceOf } from "../src/core/index.js";

const now = new Date(2026, 0, 1, 0, 5);
const book = practiceBook(now);
const station = book.customers[1].id;
const market = book.customers[2].id;
describe("one reviewed balance", () => {
  it.each([
    ["A", 500, "340", "200", 640],
    ["B", 600, "250", "300", 550],
    ["C", 700, "260", "400", 560],
  ] as const)("paired trial %s", (trial, opening, credit, paid, final) => {
    const b = practiceBook(now, trial);
    const before = structuredClone(b);
    const sale = draft(b, station, "udhaar", credit, now);
    expect(b).toEqual(before);
    const next = confirm(b, sale, now);
    expect(() => confirm(next, sale, now)).toThrow();
    const payment = draft(next, station, "payment", paid, now);
    const end = confirm(next, payment, now);
    expect(period(end, station, now, 1)).toEqual({
      opening: opening * 100,
      udhaar: Number(credit) * 100,
      payment: Number(paid) * 100,
      closing: final * 100,
    });
    expect(period(end, station, now, 7)).toMatchObject({ opening: 0, closing: final * 100 });
    expect(balanceOf(end, market)).toBe(68000);
    expect(end.entries.slice(-2).map((e) => e.note)).toEqual(["", ""]);
    expect(b).toEqual(before);
  });
  it("blocks a stale review and a changed amount, flags a distinct identical payment", () => {
    const original = draft(book, station, "payment", "200", now);
    const stale = draft(book, station, "payment", "20", now);
    const next = confirm(book, original, now);
    expect(() => confirm(next, stale, now)).toThrow();
    expect(() => confirm(book, { ...original, amountPaise: 20100 }, now)).toThrow();
    const repeat = draft(next, station, "payment", "200", now);
    expect(repeat.requiresOverride).toBe(true);
    expect(repeat.id).not.toBe(original.id);
    expect(() => confirm(next, repeat, now)).toThrow();
    expect(balanceOf(confirm(next, repeat, now, true), station)).toBe(10000);
  });
  it("distinguishes a settled account from an advance, including fractional rupees", () => {
    const first = draft(book, station, "payment", "५००.०१", now);
    expect(first.warnings.map((w) => w.kind)).toContain("advance");
    const next = confirm(book, first, now);
    expect(period(next, station, now, 1).closing).toBe(-1);
    expect(period(next, station, new Date(2026, 0, 2), 1).opening).toBe(-1);
    expect(draft(next, station, "udhaar", "0.01", now).balanceAfterPaise).toBe(0);
  });
  it.each(["", "-10", "1.333", "0", "1,200", "10000000", "200abc"])("no keypad rounding for %s", (s) => {
    expect(() => draft(book, station, "udhaar", s, now)).toThrow();
  });
  it.each(["Ramesh", "रमेश", "RAMESH  Station", "रमेश स्टेशन", "", "12345678"])(
    "rejects duplicate or incomplete name %s",
    (s) => {
      expect(newCustomer(book, s, now)).toBeNull();
    },
  );
  it.each([
    "Ramesh ne 200 diye",
    "Ramesh Market ne 200 diye",
    "रमेश ने तीन सौ जमा किए",
    "Ramesh Station ne 200 diye aur Sunita ne 300 diye",
    "Ramesh Station ko 100 udhaar aur 50 jama kiye",
    "Ramesh Station 200 pending",
    "Ramesh Station ne 200 dene ka wada kiya",
    "रमेश स्टेशन ने ३०० दिए नहीं",
    "रमेश स्टेशन ने ३०० का सामान वापस किया",
    "₹200",
    "200 ya 300",
    "1 kilo",
  ])("no single transaction for %s", async (text) => {
    expect(await readNote(book, station, text, null)).toHaveProperty("error");
  });
  it.each(["₹२००", "दो सौ रुपये", "do sau", "200"])(
    "amount-only speech needs a direction for %s",
    async (text) => {
      expect(await readNote(book, station, text, null)).toHaveProperty("error");
      expect(await readNote(book, station, text, "payment")).toEqual({ direction: "payment", input: "200" });
    },
  );
  it("cannot replace a selected direction with a conflicting one", async () => {
    const text = "रमेश स्टेशन को दो सौ उधार";
    expect(await readNote(book, station, text, "payment")).toHaveProperty("error");
    expect(await readNote(book, station, text, null)).toEqual({ direction: "udhaar", input: "200" });
  });
});
