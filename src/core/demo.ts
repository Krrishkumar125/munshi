import type { Customer, Entry, Ledger } from "./types.js";

/** A fictional shop with fictional customers. No real people or data. */
export function demoLedger(now: Date = new Date()): Ledger {
  const day = 24 * 60 * 60 * 1000;
  const at = (daysAgo: number, hour = 18) => {
    const d = new Date(now.getTime() - daysAgo * day);
    d.setUTCHours(hour - 5, 30, 0, 0);
    return d.toISOString();
  };
  const c = (id: string, name: string, aliases: string[]): Customer => ({ id, name, aliases, createdAt: at(30) });
  const customers = [
    c("c_ramesh", "Ramesh", ["ramesh bhai", "\u0930\u092E\u0947\u0936"]),
    c("c_sunita", "Sunita", ["sunita didi", "\u0938\u0941\u0928\u0940\u0924\u093E"]),
    c("c_mohan", "Mohan", ["mohan ji", "\u092E\u094B\u0939\u0928"]),
    c("c_priya", "Priya", ["\u092A\u094D\u0930\u093F\u092F\u093E"]),
    c("c_vikram", "Vikram", ["vicky", "\u0935\u093F\u0915\u094D\u0930\u092E"]),
    c("c_geeta", "Geeta", ["geeta didi", "gita", "\u0917\u0940\u0924\u093E"]),
  ];
  let n = 0;
  const e = (customerId: string, direction: Entry["direction"], rupees: number, daysAgo: number, note: string, item?: string): Entry => ({ id: "e_demo_" + ++n, customerId, direction, amountPaise: rupees * 100, item, note, createdAt: at(daysAgo) });
  const entries: Entry[] = [
    e("c_ramesh", "udhaar", 850, 12, "Ramesh ne mahine ka saman liya 850", "saman"),
    e("c_ramesh", "udhaar", 400, 5, "Ramesh ne 5 kilo atta 400", "atta"),
    e("c_sunita", "udhaar", 680, 9, "Sunita ne 680 ka saman liya", "saman"),
    e("c_sunita", "payment", 200, 3, "Sunita ne 200 jama kiye"),
    e("c_mohan", "udhaar", 300, 4, "Mohan ko 300 ka doodh udhaar", "doodh"),
    e("c_priya", "udhaar", 520, 15, "Priya ne 520 ka saman liya", "saman"),
    e("c_priya", "payment", 520, 2, "Priya ne pura 520 chukaya"),
    e("c_vikram", "udhaar", 1650, 20, "Vikram ne ghee aur tel liya 1650", "ghee"),
    e("c_vikram", "udhaar", 500, 6, "Vikram ne 500 ka saman liya", "saman"),
    e("c_geeta", "udhaar", 90, 1, "Geeta didi ne 90 ka doodh liya", "doodh"),
  ];
  return { version: 1, shopName: "Sharma Kirana Store", language: "hinglish", customers, entries, runs: [] };
}

export const TRY_SENTENCES: { label: string; text: string }[] = [
  { label: "Udhaar with quantity", text: "Ramesh ne 2 kilo chawal liya 120 rupaye" },
  { label: "Two entries at once", text: "Sunita ne dedh sau jama kiye aur Mohan ne 1 packet maggi 14 rupaye li" },
  { label: "Hindi", text: "\u0935\u093F\u0915\u094D\u0930\u092E \u0928\u0947 \u092A\u093E\u0901\u091A \u0938\u094C \u0926\u093F\u090F" },
  { label: "Unclear: udhaar or jama?", text: "Ramesh ko 500" },
  { label: "Missing amount", text: "Sunita ne kuch saman liya" },
  { label: "Balance + reminder", text: "Ramesh ko reminder bhejo" },
];
