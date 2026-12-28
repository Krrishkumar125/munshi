import { expect, it, describe, vi } from "vitest";
import { applyProposals, coerceExtraction, demoLedger, runAgent, type Provider } from "../src/core/index.js";

const shop = demoLedger();
shop.customers.push({
  id: "test",
  name: "Mishra Kirana Store",
  aliases: ["मिश्रा किराना स्टोर"],
  createdAt: new Date().toISOString(),
});

describe("collections beyond the benchmark", () => {
  it.each([
    "Sunita ne aadhe de diye, ab 300 baaki hai",
    "Sunita ne 200 jama dene hain",
    "रमेश ने पैसे दे दिए अभी १०० बाक़ी हैं",
    "सुनीता ने पैसे दिए, अब २०० देने हैं",
    "Sunita ne 0 sau diye",
    "Sunita ne zero hazaar diye",
    "मोहन ने शून्य सौ रुपये जमा किए",
    "Ramesh ne sava 100 jama kiye",
    "सुनीता ने साढ़े ३०० रुपये दिए",
    "Ramesh paid ₹700, UPI failed",
    "रमेश ने ९०० का स्क्रीनशॉट भेजा",
    "रमेश का १०० का पेमेंट पेंडिंग है",
    "Ramesh ne Rs 220 ka screen shot bheja",
    "Sunita ne 100 jama karne ko kaha",
    "मिश्रा किराना स्टोर 250 जमा करेगा",
    "Mohan 400 cash shaam ko dega",
    "रमेश ने कहा शाम को ५०० देगा",
    "Ramesh paid 450 but reversed",
    "Ramesh ne 50 jama kiye aur 100 pending hai",
    "Sunita ka purana udhaar 400",
    "सुनीता का पुराना उधार ₹३४०",
    "Mohan ne 500 jama kiye, payment processing",
    "Ramesh ka 300 ka UPI fail ho gaya",
  ])("blocks before a provider or override can change the meaning of %s", async (input) => {
    const extract = vi.fn();
    const run = await runAgent(input, shop, {
      providers: [{ name: "mock", extract }],
      overrides: { 0: { amount: 100, direction: "payment" } },
    });
    expect(extract).not.toHaveBeenCalled();
    expect(run.outcome).toMatchObject({ kind: "clarify", options: [], acceptsAmount: false });
  });
  it.each([
    "Ramesh ne 50 paise jama kiye",
    "रमेश ने पचास पैसे दिए",
    "Ramesh ne - 300 diye",
    "Ramesh ne − 500 jama kiye",
    "रमेश ने - ३०० दिए",
    "Ramesh ko 200 ka cash payment kiya",
    "Ramesh ne chai 200 ki wapas ki",
    "Ramesh ko 1 coffee diya",
    "Sunita ko 2 shampoo diye",
    "Ramesh ko 1 widget diya",
    "रमेश ने दो सौ की चीनी लौटाई",
    "रमेश ने ३०० जमा किए क्या",
    "रमेश ने १५० का माल लौटाया",
    "Mohan ne 300 nhi diye",
    "Mohan ne 300 ya 350 rupaye diye",
    "Sunita ko 1 tel diya",
    "Priya ne 2 dabbe liye",
    "Sunita ne ₹-250 diye",
    "Sunita ne 12,00 jama kiye",
    "Mohan ne 2.755 jama kiye",
    "Mohan ne 900.25.50 jama kiye",
    "Priya ₹300 dega",
    "Sunita ne 200 jama kiye " + "a".repeat(1000) + " pending",
    "Mishra Kirana Store aur Sunita ne 100 diye",
  ])("does not propose money for %s", async (input) => {
    expect((await runAgent(input, shop)).outcome.kind).toBe("clarify");
  });
  it.each([
    ["Ramesh se 200 mile likh do", "c_ramesh", "payment", 20000],
    ["Ramesh ne 300 diye likh lo", "c_ramesh", "payment", 30000],
    ["रमेश से तीन सौ मिले लिख दो", "c_ramesh", "payment", 30000],
    ["Ramesh se 300 aa gaye", "c_ramesh", "payment", 30000],
    ["रमेश से तीन सौ आ गए", "c_ramesh", "payment", 30000],
    ["Ramesh ko 1 coffee diya, ₹130 udhaar", "c_ramesh", "udhaar", 13000],
    ["मिश्रा किराना स्टोर ने दो सौ पैंतीस रुपये जमा किए", "test", "payment", 23500],
    ["मिश्रा किराना स्टोर को एक डिब्बा तेल दिया, पचासी रुपये उधार", "test", "udhaar", 8500],
    ["Mishra Kirana Store ne 250 UPI se bheje", "test", "payment", 25000],
    ["Sunita didi ne 1 bottle tel liya 125 rupees", "c_sunita", "udhaar", 12500],
    ["रमेश ने सवा सौ रुपये दिए", "c_ramesh", "payment", 12500],
    ["गीता ने साढ़े तीन सौ रुपये जमा किए", "c_geeta", "payment", 35000],
    ["मोहन ने एक हज़ार दो सौ पचहत्तर रुपये दिए", "c_mohan", "payment", 127500],
    ["Mohan ne paune do sau diye", "c_mohan", "payment", 17500],
    ["Ramesh se ₹250.05 UPI se mile", "c_ramesh", "payment", 25005],
    ["Ramesh ko 1 tel aur 2 kilo chawal, 450 udhaar", "c_ramesh", "udhaar", 45000],
    ["Mohan ko 2 packet namkeen aur 1 dabba ghee 435 rupaye udhaar", "c_mohan", "udhaar", 43500],
  ])("one verified amount for %s", async (input, customerId, direction, amountPaise) => {
    const { outcome } = await runAgent(input, shop);
    expect(outcome).toMatchObject({
      kind: "confirm",
      proposals: [{ customerId, direction, amountPaise, verified: true }],
    });
  });
  it("keeps read-only pending questions available", async () => {
    expect((await runAgent("Ramesh ka pending kitna hai?", shop)).outcome.kind).toBe("answer");
  });
  it("ignores a provider swapping money between two real names", async () => {
    const swapped: Provider = {
      name: "mock",
      extract: async (input) =>
        coerceExtraction(
          {
            intent: "record",
            entries: [
              { customer: "Ramesh", amount: 200, direction: "payment" },
              { customer: "Sunita", amount: 100, direction: "payment" },
            ],
          },
          input,
        ),
    };
    const r = await runAgent("Ramesh ne 100 diye aur Sunita ne 200 diye", shop, { providers: [swapped] });
    expect(r.provider).toBe("deterministic");
    expect(r.outcome).toMatchObject({
      kind: "confirm",
      proposals: [{ amountPaise: 10000 }, { amountPaise: 20000 }],
    });
  });
  it("warns on a real repeat without discarding the second sale", async () => {
    const now = new Date();
    const text = "रमेश को तीन सौ रुपये उधार";
    const first = (await runAgent(text, shop, { now })).outcome;
    if (first.kind !== "confirm") throw new Error("missing first entry");
    const saved = applyProposals(shop, first.proposals, now);
    const second = (await runAgent(text, saved, { now })).outcome;
    expect(second).toMatchObject({
      kind: "confirm",
      proposals: [{ requiresOverride: true, balanceAfterPaise: 185000 }],
    });
  });
});
