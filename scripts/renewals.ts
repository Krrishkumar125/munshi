import { addDays, dayValid, shopDay } from "../src/pilot/book.js";
import { daysPerPass, priceINR } from "../src/pilot/collections.js";

// Separate research log. Never infer purchases from local demo activations.
type Receipt = {
  paidOn: string;
  deliveredOn?: string;
  amountPaise: number;
  refundedPaise: number;
  supportMinutes?: number | null;
};
export type Offer = {
  code: string;
  channel: string;
  eligible: boolean;
  outside: boolean;
  requested: boolean | null;
  activatedAlone: boolean | null;
  offeredOn: string;
  refusal?: string;
  first?: Receipt;
  renewal?: Receipt;
};
const costs = ["tax", "paymentFees", "speech", "hosting", "support", "otherDirect"] as const;
export type Study = {
  offers: Offer[];
  costsPaise: Record<(typeof costs)[number], number | null>;
  acquisitionMinutes: number | null;
  freeSupportMinutes: number | null;
};

function check(ok: unknown, field: string): asserts ok {
  if (!ok) throw new Error("Check " + field);
}
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const measured = (n: number | null) => n === null || count(n);
const date = (s: string) => typeof s === "string" && dayValid(s);
const tag = (s: string) => typeof s === "string" && /^[a-z][a-z_-]{0,29}$/.test(s);
const rate = (n: number, d: number) => (d ? n / d : null);
const full = (r?: Receipt): r is Receipt & { deliveredOn: string } =>
  !!r?.deliveredOn && r.amountPaise === priceINR * 100 && r.refundedPaise === 0;

function support(periods: Receipt[], asOf: string) {
  const complete = periods.filter((r) => addDays(r.deliveredOn!, daysPerPass) <= asOf);
  const mins = complete.flatMap((r) => r.supportMinutes ?? []).sort((a, b) => a - b);
  const n = mins.length,
    known = n > 0 && n === complete.length;
  return {
    completed: complete.length,
    open: periods.length - complete.length,
    missing: complete.length - n,
    totalMinutes: known ? mins.reduce((a, b) => a + b, 0) : null,
    medianMinutes: known ? (mins[Math.floor((n - 1) / 2)] + mins[Math.floor(n / 2)]) / 2 : null,
  };
}

// asOf is the start of an Indian day for maturity, and the latest permitted
// observation date. A buyer enters both rate counts only after 30 + 7 days.
export function report(log: Study, asOf = shopDay()) {
  check(date(asOf) && log && Array.isArray(log.offers) && log.costsPaise, "study");
  const amounts = costs.map((k) => log.costsPaise[k]);
  check(
    amounts.every(measured) && measured(log.acquisitionMinutes) && measured(log.freeSupportMinutes),
    "costs or minutes",
  );
  const codes = new Set<string>();
  let offers = 0,
    refusals = 0,
    outside = 0,
    unaidedOutside = 0,
    requests = 0;
  let receipts = 0,
    refunds = 0,
    mature = 0,
    renewed = 0;
  const buyers: Receipt[] = [],
    next: Receipt[] = [];
  for (const [index, o] of log.offers.entries()) {
    const row = "offer " + (index + 1);
    check(
      o && typeof o.code === "string" && /^P[0-9]{2,4}$/.test(o.code) && !codes.has(o.code),
      row + " code",
    );
    codes.add(o.code);
    check(tag(o.channel) && date(o.offeredOn) && o.offeredOn <= asOf, row + " channel/date");
    check(
      typeof o.eligible === "boolean" &&
        typeof o.outside === "boolean" &&
        [o.requested, o.activatedAlone].every((x) => x === null || typeof x === "boolean"),
      row + " evidence",
    );
    check(o.refusal === undefined || (tag(o.refusal) && !o.first), row + " refusal");
    check(o.renewal === undefined || !!o.first?.deliveredOn, row + " original delivery");
    for (const r of [o.first, o.renewal]) {
      if (r === undefined) continue;
      const earliest = r === o.first ? o.offeredOn : o.first!.deliveredOn!;
      check(r && date(r.paidOn) && r.paidOn >= earliest && r.paidOn <= asOf, row + " payment");
      check(
        r.deliveredOn === undefined ||
          (date(r.deliveredOn) && r.deliveredOn >= r.paidOn && r.deliveredOn <= asOf),
        row + " delivery",
      );
      check(
        count(r.amountPaise) &&
          r.amountPaise > 0 &&
          count(r.refundedPaise) &&
          r.refundedPaise <= r.amountPaise,
        row + " paise",
      );
      check(measured(r.supportMinutes ?? null), row + " minutes");
      if (o.eligible) {
        receipts += r.amountPaise;
        refunds += r.refundedPaise;
      }
    }
    if (!o.eligible) continue;
    offers++;
    if (o.refusal) refusals++;
    if (o.requested) requests++;
    if (o.outside) outside++;
    if (o.outside && o.activatedAlone) unaidedOutside++;
    if (!full(o.first)) continue;
    buyers.push(o.first);
    const expiry = addDays(o.first.deliveredOn, daysPerPass);
    const end = addDays(expiry, 7);
    if (full(o.renewal)) next.push(o.renewal);
    if (end > asOf) continue;
    mature++;
    if (full(o.renewal) && o.renewal.paidOn >= expiry && o.renewal.paidOn < end) renewed++;
  }
  check(offers <= 10, "one cohort of up to ten eligible offers");
  const direct = amounts.includes(null) ? null : amounts.reduce<number>((a, b) => a + b!, 0);
  const net = direct !== null && offers ? receipts - refunds - direct : null;
  check(
    [receipts, refunds, direct, net].every((n) => n === null || Number.isSafeInteger(n)),
    "money range",
  );
  return {
    asOf,
    offers,
    excluded: codes.size - offers,
    refusals,
    requests,
    outside,
    unaidedOutside,
    first: { buyers: buyers.length, rate: rate(buyers.length, offers) },
    renewal: { mature, renewed, pending: buyers.length - mature, rate: rate(renewed, mature) },
    support: { first: support(buyers, asOf), second: support(next, asOf) },
    acquisitionMinutes: log.acquisitionMinutes,
    freeSupportMinutes: log.freeSupportMinutes,
    cashPaise: {
      receipts: offers ? receipts : null,
      refunds: offers ? refunds : null,
      direct,
      contribution: net,
    },
  };
}
