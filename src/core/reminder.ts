import type { Lang, ReminderDraft } from "./types.js";
import { formatINR } from "./money.js";

function fmtDate(iso: string | null, lang: Lang): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

/** Polite, finished reminder text. Numbers come only from the ledger, never from a model. */
export function draftReminder(customerName: string, balancePaise: number, shopName: string, lastEntryAt: string | null): ReminderDraft {
  const amt = formatINR(balancePaise);
  const en = fmtDate(lastEntryAt, "en");
  const hi = fmtDate(lastEntryAt, "hi");
  if (balancePaise <= 0) {
    return {
      customerName,
      balancePaise,
      texts: {
        en: "Namaste " + customerName + ", thank you for shopping at " + shopName + ". You have no pending balance with us.",
        hinglish: "Namaste " + customerName + " ji, " + shopName + " ki taraf se dhanyavaad. Aapka koi baaki nahi hai.",
        hi: "\u0928\u092E\u0938\u094D\u0924\u0947 " + customerName + " \u091C\u0940, " + shopName + " \u0915\u0940 \u0913\u0930 \u0938\u0947 \u0927\u0928\u094D\u092F\u0935\u093E\u0926\u0964 \u0906\u092A\u0915\u093E \u0915\u094B\u0908 \u092C\u093E\u0915\u0940 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964",
      },
    };
  }
  return {
    customerName,
    balancePaise,
    texts: {
      en: "Namaste " + customerName + ", a gentle reminder from " + shopName + ". Your pending balance is " + amt + (en ? " (last entry on " + en + ")" : "") + ". Please clear it whenever convenient. Thank you!",
      hinglish: "Namaste " + customerName + " ji, " + shopName + " se yaad dila rahe hain: aapka " + amt + " baaki hai" + (en ? " (aakhri entry " + en + ")" : "") + ". Jab suvidha ho, chuka dijiye. Dhanyavaad!",
      hi: "\u0928\u092E\u0938\u094D\u0924\u0947 " + customerName + " \u091C\u0940, " + shopName + " \u0915\u0940 \u0913\u0930 \u0938\u0947 \u092F\u093E\u0926 \u0926\u093F\u0932\u093E \u0930\u0939\u0947 \u0939\u0948\u0902: \u0906\u092A\u0915\u093E " + amt + " \u092C\u093E\u0915\u0940 \u0939\u0948" + (hi ? " (\u0906\u0916\u093F\u0930\u0940 \u090F\u0902\u091F\u094D\u0930\u0940 " + hi + ")" : "") + "\u0964 \u0938\u0941\u0935\u093F\u0927\u093E \u0905\u0928\u0941\u0938\u093E\u0930 \u092D\u0941\u0917\u0924\u093E\u0928 \u0915\u0930 \u0926\u0940\u091C\u093F\u090F\u0964 \u0927\u0928\u094D\u092F\u0935\u093E\u0926!",
    },
  };
}
