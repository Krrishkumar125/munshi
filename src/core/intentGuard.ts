import { ITEMS, norm, tokenize } from "./numbers.js";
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
const settled = new Set(["jama", "diye", "diya", "mila", "mile", "paid", "received", "chukaya", "चुकाया", "जमा", "मिले", "दिए", "दिये"]);

export function statusHold(input: string): ClarifyReason | null {
  const tokens = tokenize(input);
  const words = tokens.filter(t => t.kind === "word").map(t => t.norm);
  if (words.some(w => uncertain.has(w)) || nonReceipt.test(words.join(" "))) return "unconfirmed_payment";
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
