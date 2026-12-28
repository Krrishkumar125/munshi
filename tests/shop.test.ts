import { describe, expect, it } from "vitest";
import { capture } from "../src/pilot/capture.js";
import { daybook, daybookCsv, counted, reconcile } from "../src/pilot/report.js";
import { apply, audit, emptyBook, period, slip, type Action, type Book } from "../src/pilot/book.js";
import { collectionSample } from "../src/pilot/collections.js";

const day = "2026-10-01";
const morning = new Date(day + "T03:00Z");
const book = collectionSample(morning);
const post = (b: Book, a: Action, when = morning) => apply(b, a, "case-" + b.events.length, when);
const station = "demo-0",
  market = "demo-2",
  sunita = "demo-1";

describe("Dukaan draft and balance lookup", () => {
  it.each([
    ["सुनीता ने अढ़ाई सौ रुपए जमा कर दिए", sunita, "payment", "250"],
    ["Sunita ne purana baki 300 jama kiya", sunita, "payment", "300"],
    ["Ramesh Station ko 2 kilo chini aur 1 tel diya, ₹340 udhaar likh do", station, "udhaar", "340"],
    ["रमेश स्टेशन को दो किलो चीनी और एक तेल दिया, तीन सौ चालीस रुपए उधार लिख दो", station, "udhaar", "340"],
    ["Sunita ne 0.50 hazaar diye", sunita, "payment", "500"],
    ["रमेश स्टेशन से डेढ़ सौ मिले", station, "payment", "150"],
    ["Ramesh Station को साढ़े तीन सौ उधार", station, "udhaar", "350"],
    ["रमेश मार्केट ने ढाई सौ दिए", market, "payment", "250"],
    ["Ramesh market ne 2 sau jama kiya", market, "payment", "200"],
    ["Ramesh market ne 1,200 diye", market, "payment", "1200"],
    ["Ramesh Station को 2 किलो चीनी ₹340 उधार", station, "udhaar", "340"],
    ["Ramesh station ko do kilo chawal ek tel 340 udhaar", station, "udhaar", "340"],
    ["Sunita ne do sau rupaye diye", sunita, "payment", "200"],
    ["सुनीता ने मुझे ढाई सौ दिए", sunita, "payment", "250"],
    ["सुनीता ने पाँच सौ रुपये दिए", sunita, "payment", "500"],
    ["Sunita ne 250.50 rupaye diye", sunita, "payment", "250.50"],
    ["Sharma store ko १३० उधार", "demo-7", "udhaar", "130"],
    ["Gupta ji ko 50 udhaar", "demo-3", "udhaar", "50"],
  ])("%s", async (input, id, kind, value) => {
    const before = structuredClone(book);
    expect(await capture(book, input)).toEqual({ ids: [id], kind, value });
    expect(book).toEqual(before);
  });
  it.each([
    ["रमेश को ३४० उधार", "udhaar", "340"],
    ["Ramesh se ५० रुपये मिले", "payment", "50"],
  ])("requires a person for %s", async (input, kind, value) => {
    expect(await capture(book, input)).toEqual({ kind, ids: [station, market], value });
  });
  it.each([
    ["Priya ka kitna baaki hai?", ["demo-5"]],
    ["प्रिया का कितना बाकी है?", ["demo-5"]],
    ["Ramesh ka kitna baaki hai", [station, market]],
    ["रमेश स्टेशन का कितना बाकी है?", [station]],
  ] as const)("lookup cannot post for %s", async (input, ids) => {
    expect(await capture(book, input)).toEqual({ kind: "balance", ids });
  });
  it.each([
    "Sunita ne 100 ka screenshot diya hai",
    "Ramesh 200 UPI pending",
    "Ramesh ne 200 UPI kiya par bank mein nahi aaya",
    "Ramesh ka kal 200 ka vaada hai",
    "Sunita se 250 milenge",
    "Sunita se 340 nahi mile",
    "Sunita 250 advance",
    "Sunita 2 kg chini udhaar",
    "Sunita ne 200 ka samaan wapas kiya",
    "Sunita ne 240 diye nahi 200",
    "Sunita ke 100 baaki hain",
    "Sunita 10.123 udhaar",
    "Ramesh ko 500",
    "Ramesh ne 200 diye udhaar",
    "Ramesh ne 100 kal diye",
    "Ramesh Market aur Sunita ko 100 diye",
    "Ramesh 900 udhaar aur Mohan 300 udhaar",
    "Ramesh station ko 90 aur 10 udhaar",
    "Ramesh की जगह Sunita ko 340 udhaar",
    "Suresh ko 500 udhaar",
    "मुकेश ने 100 दिए",
    "Sunita ko 100 udhaar " + "x".repeat(240),
    "   ",
  ])("withholds %s", async (input) => {
    expect(await capture(book, input)).toHaveProperty("error");
  });
  it("neither guesses the remaining namesake nor falls back to another person's balance", async () => {
    const b = structuredClone(book);
    b.accounts[2].active = false;
    expect(await capture(b, "Ramesh ko 200 udhaar")).toHaveProperty("error");
    const one = post(emptyBook("Shop"), { type: "create", id: "a", name: "Amar", label: "", opening: 2500 });
    expect(await capture(one, "kitna baaki hai?")).toHaveProperty("error");
    expect(await capture(one, "Amar ka kitna baaki hai?")).toEqual({ kind: "balance", ids: ["a"] });
  });
});

describe("Daily check in Indian calendar days", () => {
  it("keeps advances separate from receivables and openings separate from transactions", () => {
    const b = post(book, { type: "create", id: "another", name: "Radha", label: "", opening: -7654 });
    const next = post(b, {
      type: "post",
      id: station,
      kind: "payment",
      received: true,
      repeat: false,
      amount: 68099,
    });
    const report = daybook(next, day, day);
    expect(report).toMatchObject({
      openingDue: 388000,
      openingAdvance: 25654,
      due: 324000,
      advance: 29753,
      paid: 68099,
      credit: 0,
      count: 1,
    });
    expect(report.rows.find((r) => r.id === station)).toMatchObject({ start: 64000, end: -4099, count: 1 });
    expect(report.due).toEqual(audit(next).due);
    expect(report.advance).toEqual(audit(next).advance);
  });
  it("ties a chain of corrections to the original day, counting the edits on their recorded day", () => {
    const original = book.events.find((e) => e.kind === "udhaar")!;
    const changed = post(book, {
      type: "correct",
      id: station,
      target: original.id,
      kind: "payment",
      amount: 28000,
      received: true,
    });
    const corrected = post(changed, {
      type: "correct",
      id: station,
      target: changed.events.at(-1)!.id,
      kind: "udhaar",
      amount: 31005,
      received: false,
    });
    expect(daybook(corrected, original.day, original.day)).toMatchObject({
      corrections: 0,
      count: 1,
      credit: 31005,
      paid: 0,
    });
    expect(daybook(corrected, day, day)).toMatchObject({
      corrections: 2,
      count: 0,
      credit: 0,
      paid: 0,
      due: 385005,
    });
    for (const [start, end] of [
      ["2026-09-01", "2026-09-30"],
      [day, day],
      [original.day, original.day],
      [original.day, day],
    ]) {
      const report = daybook(corrected, start, end);
      for (const row of report.rows) expect(row).toMatchObject(period(corrected, row.id, start, end));
      expect(report.openingDue - report.openingAdvance + report.credit - report.paid).toBe(
        report.due - report.advance,
      );
    }
  });
  it("splits a receipt one millisecond after credit at IST midnight", () => {
    const a = post(
      book,
      { type: "post", id: market, kind: "udhaar", amount: 10001, repeat: false, received: false },
      new Date(day + "T18:29:59.999Z"),
    );
    const b = post(
      a,
      { type: "post", id: market, kind: "payment", amount: 10001, repeat: false, received: true },
      new Date(day + "T18:30:00Z"),
    );
    expect(daybook(b, day, day)).toMatchObject({ count: 1, due: 398001, paid: 0, credit: 10001 });
    expect(daybook(b, "2026-10-02", "2026-10-02")).toMatchObject({
      count: 1,
      openingDue: 398001,
      due: 388000,
      credit: 0,
      paid: 10001,
    });
    expect(() => daybook(b, "2026-10-02", day)).toThrow("date");
    expect(() => daybook(b, "2026-09-31", day)).toThrow("date");
  });
  it("exports only dates, row numbers and exact figures, including zeros", () => {
    const b = structuredClone(book);
    b.accounts[0].name = "=SUM(1,1)";
    b.accounts[0].follow!.note = "secret";
    const lines = daybookCsv(daybook(b, "2026-09-28", day))
      .trimEnd()
      .split("\r\n");
    expect(lines).toHaveLength(9);
    expect(lines[1]).toBe("2026-09-28,2026-10-01,1,500.00,0.00,340.00,200.00,640.00,0.00,2");
    expect(lines[6]).toContain(",6,0.00,180.00,0.00,0.00,0.00,180.00,0");
    for (const line of lines.slice(1)) expect(line).toMatch(/^[0-9.,-]+$/);
    const hi = slip(book, station, "2026-09-28", day, (_, h) => h);
    expect(hi).toContain("रमेश");
    expect(hi).not.toMatch(/Station|स्टेशन|मार्केट|शर्मा/);
  });
  it("requires both counts, including explicit zero, and reports signed paise", () => {
    expect(counted("९८७.६")).toBe(98760);
    expect(counted(" 0 ")).toBe(0);
    expect(reconcile("", "0", 0)).toBeNull();
    expect(reconcile("0", "२००", 20000)).toEqual({ sum: 20000, difference: 0 });
    expect(reconcile("100.99", "99", 20000)).toEqual({ sum: 19999, difference: -1 });
    expect(reconcile("0.01", "200", 20000)).toEqual({ sum: 20001, difference: 1 });
    for (const invalid of ["1e3", "000.001", "-1", "  ", "+4", "2.", ".5", "99999999999999"])
      expect(counted(invalid)).toBeNull();
  });
});
