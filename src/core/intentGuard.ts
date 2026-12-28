import { FRACTIONS, ITEMS, MULTIPLIERS, PREFIXES, norm, tokenize } from "./numbers.js";
import type { ClarifyReason } from "./types.js";

// A message, screenshot, future promise or pending transfer is not a receipt.
// Check the entire note before asking any extractor, including optional providers.
const uncertain = new Set([
  "unsuccessful", "unsuccessfull", "incomplete", "stuck", "रुका", "रुकी", "लटका", "लटकी",
  "pending", "pendng", "processing", "initiated", "waiting", "awaiting", "unverified", "unconfirmed",
  "failed", "fail", "failure", "declined", "rejected", "cancelled", "canceled", "reversed", "reversal",
  "refund", "refunded", "screenshot", "screenshots", "ss", "screengrab", "photo", "दावा", "फोटो",
  "पेंडिंग", "पेन्डिंग", "लंबित", "लम्बित", "प्रोसेसिंग", "फेल", "असफल", "विफल", "रद्द", "अटका",
  "अटकी", "स्क्रीनशॉट", "स्क्रीनशाट", "atka", "atki", "ruk", "ruka", "bounced", "bounce",
  "promise", "promised", "promises", "vaada", "vaade", "wada", "waada", "vada", "वादा",
  "will", "would", "later", "dega", "degi", "denge", "dunga", "dungi", "doonga", "degaa",
  "karega", "karegi", "karenge", "bhejega", "bhejegi", "milega", "milenge", "aayega",
  "देगा", "देगी", "देंगे", "दूँगा", "दूंगा", "दूंगी", "करूँगा", "करेगा", "करेगी", "करेंगे",
  "भेजेगा", "भेजेंगे", "मिलेगा", "मिलेंगे", "आएगा", "बाद", "baad", "baadme",
].map(norm));
const nonReceipt = /(?:^| )(?:screen shot|स्क्रीन शॉट|karna hai|karne ko|dene ko|dena hai|aana hai|hona hai|milna hai|kar raha|kar rahi|karne wala|in progress|on hold|kar diya kya|देना है|देने को|करने को|करना है|आना है|मिलना है|कर रहा|कर रही|अभी तक|के बाद)(?: |$)/;
const returns = new Set(["wapas","vaapas","vapas","wapis","return","returned","वापस","लौटा","लौटाया","लौटाए","लौटाई","lautaya","lautaye","lautayi"]);
const goods = new Set(["saman","samaan","maal","goods","item","items","सामान","माल"]);
const previous = new Set(["purana", "purane", "purani", "pichla", "pichhla", "previous", "opening", "पुराना", "पुरानी", "पिछला"]);
const dues = new Set(["udhaar", "udhar", "baki", "baaki", "bakaya", "balance", "due", "dues", "बकाया", "बाकी", "उधार"]);
const settled = new Set([
  "jama", "diye", "diya", "dia", "mila", "mile", "paid", "received", "chukaya", "bheje", "bheja",
  "चुकाया", "जमा", "मिले", "मिला", "दिए", "दिये", "दिया", "भेजे", "भेजा",
]);
const remaining = new Set([
  "baki", "baaki", "bakaya", "baakii", "बकाया", "बाकी", "बाकि", "बाक़ी", "शेष",
  "remaining", "left", "outstanding", "due", "balance", "bacha", "bache", "बचा", "बचे",
].map(norm));
const zero = new Set(["zero", "shunya", "शून्य", "जीरो", "ज़ीरो"].map(norm));
const obligation = /(?:^| )(?:(?:dena|dene|lena|lene|milne|bhejna|bhejne|karna|karni|karne|aane) (?:hai|hain|tha|thi|the)|(?:देना|देने|लेना|लेने|मिलने|भेजना|भेजने|करना|करनी|करने|आने) (?:है|हैं|था|थी|थे)|yet to pay|still to pay)(?: |$)/;

export function statusHold(input: string): ClarifyReason | null {
  const tokens = tokenize(input);
  const words = tokens.filter(t => t.kind === "word").map(t => t.norm);
  const phrase = words.join(" ");
  if (words.some(w => uncertain.has(w)) || nonReceipt.test(phrase) || obligation.test(phrase))
    return "unconfirmed_payment";
  // "Paise de diye, ab 100 baaki hai" names the remainder, not the amount received.
  // Keep explicit repayments such as "purana baki 100 jama kiya" available.
  const paymentAt = words.findIndex(w => settled.has(w));
  if (words.some((w, i) => remaining.has(w) && (
    (paymentAt !== -1 && paymentAt < i) ||
    /^(?:hai|hain|tha|the|reh|rah|है|हैं|था|थे|रह|रहा|हुआ)$/.test(words[i + 1] ?? "")
  ))) return "prior_balance";
  for (let i = 1; i < tokens.length; i++) {
    const prev = tokens[i - 1], token = tokens[i];
    // An explicit zero must never become the implicit one in "sau" or "hazaar".
    if (MULTIPLIERS.has(token.norm) && (zero.has(prev.norm) || (prev.kind === "num" && Number(prev.norm) === 0)))
      return "invalid_amount";
    // A speech engine may render "sava sau" as "sava 100". Do not add 25 paise.
    if (PREFIXES.has(prev.norm) && (PREFIXES.has(token.norm) || FRACTIONS.has(token.norm) ||
        (token.kind === "num" && (!Number.isInteger(Number(token.norm)) || Number(token.norm) >= 100))))
      return "invalid_amount";
  }
  // Keep separate clauses separate: money returned and a new sale can coexist.
  let item = false;
  let returned = false;
  for (const t of tokens) {
    if (t.kind === "sep") { item = returned = false; continue; }
    item ||= ITEMS.has(t.norm) || goods.has(t.norm);
    returned ||= returns.has(t.norm);
    if (item && returned) return "goods_return";
  }
  if (words.some(w => previous.has(w)) && words.some(w => dues.has(w)) && !words.some(w => settled.has(w))) {
    return "prior_balance";
  }
  return null;
}
