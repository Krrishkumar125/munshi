import { describe, it, expect } from "vitest";
import { report, type Study, type Offer } from "../scripts/renewals.js";
import empty from "../docs/renewals.example.json";

const first = {
  paidOn: "2026-01-01",
  deliveredOn: "2026-01-02",
  amountPaise: 7900,
  refundedPaise: 0,
  supportMinutes: 3,
};
const renewal = { ...first, paidOn: "2026-02-07", deliveredOn: "2026-02-07" };
const offer = (code: string, fields: Partial<Offer> = {}): Offer => ({
  code,
  channel: "referral",
  eligible: true,
  requested: true,
  outside: true,
  activatedAlone: true,
  offeredOn: "2026-01-01",
  ...fields,
});
const study = (...offers: Offer[]): Study => ({
  offers,
  costsPaise: { tax: 100, paymentFees: 100, speech: 0, hosting: 100, support: 50, otherDirect: 150 },
  acquisitionMinutes: 120,
  freeSupportMinutes: 30,
});
describe("manual renewal evidence", () => {
  it("does not turn an empty log into conversion or contribution data", () => {
    expect(report(empty)).toMatchObject({
      offers: 0,
      first: { buyers: 0, rate: null },
      renewal: { pending: 0, rate: null },
      cashPaise: { contribution: null, direct: null, receipts: null },
      support: { first: { medianMinutes: null } },
    });
  });
  it("keeps refusals, excludes favours, partial refunds, discounts and undelivered payments from conversion", () => {
    const r = report(
      study(
        offer("P01", { first, renewal }),
        offer("P02", { first: { ...first, refundedPaise: 50 } }),
        offer("P03", { first: { ...first, amountPaise: 4900 }, outside: false }),
        offer("P04", { first: { ...first, deliveredOn: undefined }, activatedAlone: null }),
        offer("P05", { refusal: "cost", requested: false, activatedAlone: false }),
        offer("P06", { eligible: false, first, renewal }),
      ),
      "2026-02-08",
    );
    expect(r).toMatchObject({
      offers: 5,
      excluded: 1,
      refusals: 1,
      requests: 4,
      outside: 4,
      unaidedOutside: 2,
      first: { buyers: 1, rate: 0.2 },
      renewal: { mature: 1, renewed: 1, rate: 1 },
      cashPaise: { receipts: 36500, refunds: 50, direct: 500, contribution: 35950 },
    });
  });
  it("uses delivery to start the 30 days and waits for all seven renewal days", () => {
    const s = study(offer("P01", { first, renewal }));
    expect(report(s, "2026-02-07").renewal).toEqual({ mature: 0, pending: 1, renewed: 0, rate: null });
    expect(report(s, "2026-02-08").renewal).toEqual({ mature: 1, pending: 0, renewed: 1, rate: 1 });
  });
  it("never counts an early, late or refunded payment or a new buyer as a renewal", () => {
    const r = report(
      study(
        offer("P01", { first, renewal: { ...renewal, paidOn: "2026-02-01" } }),
        offer("P02", { first, renewal: { ...renewal, paidOn: "2026-01-31" } }),
        offer("P03", { first, renewal: { ...renewal, paidOn: "2026-02-08", deliveredOn: "2026-02-08" } }),
        offer("P04", { first, renewal: { ...renewal, refundedPaise: 7900 } }),
        offer("P05", { first: renewal }),
      ),
      "2026-02-09",
    );
    expect(r.renewal).toEqual({ mature: 4, pending: 1, renewed: 1, rate: 0.25 });
  });
  it("reports support by completed month and keeps missing measurements unknown", () => {
    const s = study(
      offer("P01", { first, renewal }),
      offer("P02", { first: { ...first, supportMinutes: 7 } }),
    );
    const r = report(s, "2026-02-09");
    expect(r.support.first).toEqual({
      completed: 2,
      open: 0,
      missing: 0,
      totalMinutes: 10,
      medianMinutes: 5,
    });
    expect(r.support.second).toMatchObject({ open: 1, medianMinutes: null });
    expect(r.acquisitionMinutes).toBe(120);
    expect(r.freeSupportMinutes).toBe(30);
    s.offers[1].first!.supportMinutes = null;
    s.costsPaise.tax = null;
    const result = report(s, "2026-04-01");
    expect(result.support.first).toMatchObject({ missing: 1, medianMinutes: null });
    expect(result.support.second.medianMinutes).toBe(3);
    expect(result.cashPaise.contribution).toBeNull();
  });
  it("rejects duplicate owners, unrelated renewals, invalid dates, and inconsistent money", () => {
    for (const s of [
      study(offer("P01"), offer("P01")),
      study(offer("P01", { renewal })),
      study(offer("P01", { offeredOn: "2026-02-31" })),
      study(offer("P01", { first: { ...first, refundedPaise: 7901 } })),
      study(offer("P01", { first: { ...first, amountPaise: 1.5 } })),
      study(offer("P01", { first, refusal: "price" })),
      study(offer("P01", { first: { ...first, deliveredOn: "2026-12-15" } })),
      study(...Array.from({ length: 11 }, (_, i) => offer("P" + (10 + i)))),
    ])
      expect(() => report(s, "2026-04-01")).toThrow("Check");
  });
});
