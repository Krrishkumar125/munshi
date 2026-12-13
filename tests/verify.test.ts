import { describe, expect, it } from "vitest";
import { parseUtterance, verifyEntry, coerceExtraction } from "../src/core/index.js";

const ctx = { knownCustomers: [{ name: "Ramesh", aliases: ["\u0930\u092E\u0947\u0936"] }] };

describe("deterministic amount verifier", () => {
  it("accepts an amount that appears in the input", () => {
    const ex = parseUtterance("Ramesh ne 500 diye", ctx);
    const v = verifyEntry("Ramesh ne 500 diye", ex.entries[0], ctx);
    expect(v.amountOk).toBe(true);
    expect(v.customerOk).toBe(true);
  });

  it("rejects a model amount that is not in the input", () => {
    const fake = coerceExtraction({ intent: "record", entries: [{ customer: "Ramesh", direction: "payment", amount: 5000 }] }, "Ramesh ne 500 diye");
    const v = verifyEntry("Ramesh ne 500 diye", fake.entries[0], ctx);
    expect(v.amountOk).toBe(false);
  });

  it("rejects a model customer that is not in the input", () => {
    const fake = coerceExtraction({ intent: "record", entries: [{ customer: "Suresh", direction: "payment", amount: 500 }] }, "Ramesh ne 500 diye");
    expect(verifyEntry("Ramesh ne 500 diye", fake.entries[0], ctx).customerOk).toBe(false);
  });

  it("matches a Devanagari alias for a known customer", () => {
    const fake = coerceExtraction({ intent: "record", entries: [{ customer: "Ramesh", direction: "udhaar", amount: 200 }] }, "\u0930\u092E\u0947\u0936 \u0928\u0947 200 \u0932\u093F\u092F\u093E");
    expect(verifyEntry("\u0930\u092E\u0947\u0936 \u0928\u0947 200 \u0932\u093F\u092F\u093E", fake.entries[0], ctx).customerOk).toBe(true);
  });

  it("verifies rate x quantity", () => {
    const s = "Ramesh ne 2 kilo chawal liya 60 rupaye kilo";
    const ex = parseUtterance(s, ctx);
    expect(ex.entries[0].amount).toBe(120);
    expect(verifyEntry(s, ex.entries[0], ctx).amountOk).toBe(true);
  });
});
