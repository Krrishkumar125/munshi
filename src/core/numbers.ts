import type { Span } from "./types.js";

export type TokenKind = "word" | "num" | "sep" | "rupee";

export interface Token {
  text: string;
  norm: string;
  kind: TokenKind;
  start: number;
  end: number;
}

const DEV_DIGITS = "\u0966\u0967\u0968\u0969\u096A\u096B\u096C\u096D\u096E\u096F";

/** Same-length replacement of Devanagari digits so spans stay valid. */
export function normalizeDigits(s: string): string {
  return s.replace(/[\u0966-\u096F]/g, (d) => String(DEV_DIGITS.indexOf(d)));
}

export function norm(word: string): string {
  return word.normalize("NFC").toLowerCase();
}

const TOKEN_RE = /(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?)|([\p{L}\p{M}]+)|(\u20B9)|([,;\u0964\n!?|]|\.(?!\d))/gu;

const SEP_WORDS = new Set(["aur", "and", "phir", "fir", "then", "usme", "usmein", "उसमें", "उसमे", "\u0914\u0930", "\u092B\u093F\u0930"].map(norm));

export function tokenize(input: string): Token[] {
  const text = normalizeDigits(input);
  const out: Token[] = [];
  for (const m of text.matchAll(TOKEN_RE)) {
    const start = m.index ?? 0;
    const raw = input.slice(start, start + m[0].length);
    let kind: TokenKind;
    if (m[1]) kind = "num";
    else if (m[2]) kind = SEP_WORDS.has(norm(m[2])) ? "sep" : "word";
    else if (m[3]) kind = "rupee";
    else kind = "sep";
    // "Rs. 500": a dot right after rs is an abbreviation, not a sentence break.
    if (kind === "sep" && m[0] === "." && out.length && ["rs", "ru"].includes(out[out.length - 1].norm)) continue;
    out.push({ text: raw, norm: kind === "num" ? m[0].replace(/,/g, "") : norm(raw), kind, start, end: start + m[0].length });
  }
  return out;
}

function table(entries: [number, string[]][]): Map<string, number> {
  const m = new Map<string, number>();
  for (const [v, words] of entries) for (const w of words) m.set(norm(w), v);
  return m;
}

export const UNIT_WORDS = table([
  [1, ["ek", "one", "\u090F\u0915"]],
  [2, ["do", "two", "\u0926\u094B"]],
  [3, ["teen", "three", "\u0924\u0940\u0928"]],
  [4, ["char", "chaar", "four", "\u091A\u093E\u0930"]],
  [5, ["paanch", "panch", "paach", "five", "\u092A\u093E\u0902\u091A", "\u092A\u093E\u0901\u091A"]],
  [6, ["chhe", "chh", "chhah", "chheh", "छः", "छे", "che", "chah", "six", "\u091B\u0939", "\u091B\u0903"]],
  [7, ["saat", "seven", "\u0938\u093E\u0924"]],
  [8, ["aath", "eight", "\u0906\u0920"]],
  [9, ["nau", "nine", "\u0928\u094C"]],
  [10, ["das", "ten", "\u0926\u0938"]],
  [11, ["gyarah", "gyara", "ग्यारह", "eleven"]],
  [12, ["barah", "bara", "बारह", "twelve"]],
  [13, ["terah", "तेरह", "thirteen"]],
  [14, ["chaudah", "chauda", "चौदह", "fourteen"]],
  [15, ["pandrah", "pandra", "पंद्रह", "पन्द्रह", "fifteen"]],
  [16, ["solah", "sola", "सोलह", "sixteen"]],
  [17, ["satrah", "satra", "सत्रह", "seventeen"]],
  [18, ["atharah", "athara", "अठारह", "eighteen"]],
  [19, ["unnis", "unnees", "उन्नीस", "nineteen"]],
  [20, ["bees", "bis", "बीस", "twenty"]],
  [21, ["ikkis", "ikkees", "इक्कीस"]], [22, ["bais", "baais", "बाईस"]],
  [23, ["teis", "तेईस"]], [24, ["chaubis", "chaubees", "चौबीस"]],
  [25, ["pachchis", "pachis", "pachees", "pachchees", "twentyfive", "पच्चीस"]],
  [26, ["chhabbis", "chhabbees", "छब्बीस"]], [27, ["sattais", "सत्ताईस"]],
  [28, ["atthais", "अट्ठाईस", "अठाईस"]], [29, ["untis", "untees", "उनतीस"]],
  [30, ["tees", "tis", "तीस", "thirty"]],
  [31, ["iktis", "iktees", "इकतीस"]], [32, ["battis", "battees", "बत्तीस"]],
  [33, ["taintis", "taintees", "तैंतीस"]], [34, ["chauntis", "chauntees", "चौंतीस"]],
  [35, ["paintis", "paintees", "पैंतीस"]], [36, ["chhattis", "छत्तीस"]],
  [37, ["saintis", "सैंतीस"]], [38, ["adtees", "अड़तीस"]],
  [39, ["untalis", "उनतालीस"]], [40, ["chalis", "chaalis", "चालीस", "forty"]],
  [41, ["iktalis", "इकतालीस"]], [42, ["bayalis", "बयालीस"]],
  [43, ["taintalis", "तैंतालीस"]], [44, ["chavalis", "चवालीस"]],
  [45, ["paintalis", "paintaalis", "पैंतालीस"]], [46, ["chhiyalis", "छियालीस"]],
  [47, ["saintalis", "सैंतालीस"]], [48, ["adtalis", "अड़तालीस"]],
  [49, ["unchaas", "unchas", "उनचास"]], [50, ["pachas", "pachaas", "pachass", "पचास", "fifty"]],
  [51, ["ikyavan", "इक्यावन"]], [52, ["bavan", "bawan", "बावन"]],
  [53, ["tirpan", "तिरेपन", "तिरपन"]], [54, ["chauvan", "चौवन"]],
  [55, ["pachpan", "पचपन"]], [56, ["chhappan", "छप्पन"]],
  [57, ["sattavan", "सत्तावन"]], [58, ["atthavan", "अट्ठावन"]],
  [59, ["unsath", "उनसठ"]], [60, ["saath", "sixty", "साठ"]],
  [61, ["iksath", "इकसठ"]], [62, ["basath", "बासठ"]],
  [63, ["tirsath", "तिरसठ"]], [64, ["chaunsath", "चौंसठ"]],
  [65, ["painsath", "पैंसठ"]], [66, ["chhiyasath", "छियासठ"]],
  [67, ["sadsath", "सड़सठ"]], [68, ["adsath", "अड़सठ"]],
  [69, ["unhattar", "उनहत्तर"]], [70, ["sattar", "seventy", "सत्तर"]],
  [71, ["ikhattar", "इकहत्तर"]], [72, ["bahattar", "बहत्तर"]],
  [73, ["tihattar", "तिहत्तर"]], [74, ["chauhattar", "चौहत्तर"]],
  [75, ["pachhattar", "pachattar", "पचहत्तर", "पचहतर"]], [76, ["chhihattar", "छिहत्तर"]],
  [77, ["satahattar", "सतहत्तर"]], [78, ["athahattar", "अठहत्तर"]],
  [79, ["unasi", "unaasi", "उनासी"]], [80, ["assi", "eighty", "अस्सी"]],
  [81, ["ikyasi", "इक्यासी"]], [82, ["bayasi", "बयासी"]],
  [83, ["tirasi", "तिरासी"]], [84, ["chaurasi", "चौरासी"]],
  [85, ["pachasi", "pachaasi", "पचासी"]], [86, ["chhiyasi", "छियासी"]],
  [87, ["sattasi", "सत्तासी"]], [88, ["atthasi", "अट्ठासी"]],
  [89, ["navasi", "नवासी"]], [90, ["nabbe", "nabbey", "ninety", "नब्बे"]],
  [91, ["ikyanve", "इक्यानवे"]], [92, ["baanve", "बानवे"]],
  [93, ["tiranve", "तिरानवे"]], [94, ["chauranve", "चौरानवे"]],
  [95, ["pachanve", "pachaanve", "पचानवे"]], [96, ["chhiyanve", "छियानवे"]],
  [97, ["sattanve", "सत्तानवे"]], [98, ["atthanve", "अट्ठानवे"]],
  [99, ["ninyanve", "ninnaanve", "निन्यानवे", "निन्यानबे"]],
]);

/** Words that are also common verbs or particles; only numbers when context says so. */
const WEAK_UNITS = new Set(["ek", "do", "saath", "\u0926\u094B", "one"].map(norm));

export const FRACTIONS = table([
  [1.5, ["dedh", "derh", "dedhh", "डेढ़", "डेढ", "डेड़", "देढ़", "देढ"]],
  [2.5, ["dhai", "dhaai", "adhai", "adhaai", "addhai", "ढाई", "अढ़ाई", "अढाई"]],
]);

export const PREFIXES = table([
  [0.25, ["sava", "savaa", "sawa", "sawaa", "\u0938\u0935\u093E"]],
  [0.5, ["sadhe", "saadhe", "sadhey", "saadhey", "साढे", "\u0938\u093E\u0922\u093C\u0947"]],
  [-0.25, ["paune", "pauney", "paunay", "\u092A\u094C\u0928\u0947"]],
]);

export const MULTIPLIERS = table([
  [100, ["sau", "hundred", "\u0938\u094C"]],
  [1000, ["hazaar", "hazar", "hajar", "hazzar", "hajaar", "thousand", "\u0939\u091C\u093C\u093E\u0930", "\u0939\u091C\u093E\u0930"]],
  [100000, ["lakh", "lac", "\u0932\u093E\u0916"]],
]);

export const MONEY_AFTER = new Set(["rupaye", "rupaiye", "rupay", "rupees", "rupee", "rupiya", "rupya", "rupye", "rs", "rupe", "inr", "\u0930\u0941\u092A\u092F\u0947", "\u0930\u0941\u092A\u090F", "\u0930\u0941\u092A\u092F\u093E", "\u0930\u0941"].map(norm));
export const MONEY_BEFORE = new Set(["rs", "inr", "ru", "\u0930\u0941"].map(norm));

export const QTY_UNITS = new Set([
  "dabba", "dabbe", "dibba", "डिब्बा", "डिब्बे", "डब्बा", "डब्बे", "box", "boxes",
  "carton", "sachet", "पैकेट", "पैकेट्स", "किग्रा", "ग्राम", "नग", "पीस", "kilo",
  "kilos", "kg", "kgs", "gram", "grams", "gm", "gms", "g", "ltr",
  "litre", "liter", "litres", "liters", "ml", "packet", "packets", "pack", "pkt",
  "packat", "dozen", "darjan", "bottle", "bottles", "botal", "piece", "pieces", "pc",
  "pcs", "nag", "bori", "katta", "किलो", "लीटर", "दर्जन", "बोतल",
].map(norm));

export const ITEMS = new Set([
  "coffee", "कॉफी", "दूध", "दही", "चाय", "ब्रेड", "bread", "biscuit", "बिस्कुट",
  "नमक", "मैगी", "शैम्पू", "shampoo", "मैदा", "maida", "biscut", "sabzi", "सब्ज़ी",
  "सब्जी", "चीनी", "शक्कर", "शैंपू", "चायपत्ती", "पनीर", "मिठाई", "नमकीन", "saboon",
  "biskut", "shakkar", "shakar", "chocolate", "namkin", "chawal", "chaawal", "rice", "atta",
  "aata", "doodh", "dudh", "milk", "cheeni", "chini", "sugar", "dal", "daal",
  "tel", "oil", "sabun", "soap", "biscuits", "chai", "patti", "chaipatti", "tea",
  "maggi", "ande", "anda", "eggs", "egg", "namak", "salt", "ghee", "masala",
  "haldi", "mirchi", "paneer", "dahi", "makhan", "butter", "saman", "samaan", "saaman",
  "sabji", "aloo", "pyaz", "pyaaz", "kurkure", "chips", "coke", "toothpaste", "surf",
  "detergent", "namkeen", "poha", "suji", "besan", "cigarette", "agarbatti", "चावल", "आटा",
  "दाल", "तेल", "साबुन", "बिस्किट", "अंडे", "घी", "सामान",
].map(norm));

export type NumberRole = "money" | "quantity" | "bare";

export interface NumberSpan {
  value: number;
  span: Span;
  tokenStart: number;
  tokenEnd: number; // exclusive
  role: NumberRole;
  unit?: string;
  /** Money followed by a unit word, e.g. "60 rupaye kilo": a per-unit rate. */
  perUnit?: string;
}

function isNumberish(t: Token | undefined): boolean {
  if (!t) return false;
  if (t.kind === "num") return true;
  return t.kind === "word" && (UNIT_WORDS.has(t.norm) || MULTIPLIERS.has(t.norm) || FRACTIONS.has(t.norm) || PREFIXES.has(t.norm));
}

function isContextForWeak(t: Token | undefined): boolean {
  if (!t) return false;
  return MULTIPLIERS.has(t.norm) || MONEY_AFTER.has(t.norm) || QTY_UNITS.has(t.norm) || ITEMS.has(t.norm) || FRACTIONS.has(t.norm);
}

/** Parse one number phrase starting at token i. Returns null when token i does not start a number. */
export function parseNumberAt(tokens: Token[], i: number): { value: number; end: number } | null {
  let total = 0;
  let current = 0;
  let prefixAdd = 0;
  let consumed = false;
  let last: "num" | "unit" | "mult" | "prefix" | null = null;
  let j = i;
  while (j < tokens.length) {
    const t = tokens[j];
    if (t.kind === "num") {
      if (last === "num" || last === "unit") break;
      let v = parseFloat(t.norm);
      if (!Number.isFinite(v)) break;
      const nx = tokens[j + 1];
      if (nx && nx.kind === "word" && nx.norm === "k" && nx.start === t.end) {
        v *= 1000;
        j++;
      }
      current += v + prefixAdd;
      prefixAdd = 0;
      last = "num";
    } else if (t.kind === "word" && UNIT_WORDS.has(t.norm)) {
      if (last === "num" || last === "unit") break;
      if (WEAK_UNITS.has(t.norm) && !isContextForWeak(tokens[j + 1])) break;
      current += (UNIT_WORDS.get(t.norm) ?? 0) + prefixAdd;
      prefixAdd = 0;
      last = "unit";
    } else if (t.kind === "word" && FRACTIONS.has(t.norm)) {
      if (last === "num" || last === "unit") break;
      current += FRACTIONS.get(t.norm) ?? 0;
      last = "unit";
    } else if (t.kind === "word" && PREFIXES.has(t.norm)) {
      if (consumed && last !== "mult") break;
      if (!isNumberish(tokens[j + 1])) break;
      prefixAdd = PREFIXES.get(t.norm) ?? 0;
      last = "prefix";
    } else if (t.kind === "word" && MULTIPLIERS.has(t.norm)) {
      const m = MULTIPLIERS.get(t.norm) ?? 1;
      const base = current || 1 + prefixAdd;
      prefixAdd = 0;
      if (m === 100) {
        current = base * 100;
      } else {
        total += base * m;
        current = 0;
      }
      last = "mult";
    } else break;
    consumed = true;
    j++;
  }
  if (!consumed || last === "prefix") return null;
  const value = Math.round((total + current) * 100) / 100;
  if (value <= 0) return null;
  return { value, end: j };
}

/** Find every number phrase in a token range and classify it as money, quantity or bare. */
export function findNumbers(tokens: Token[], from = 0, to = tokens.length): NumberSpan[] {
  const out: NumberSpan[] = [];
  const range = to === tokens.length ? tokens : tokens.slice(0, to);
  let i = from;
  while (i < to) {
    const parsed = parseNumberAt(range, i);
    if (!parsed) {
      i++;
      continue;
    }
    const first = tokens[i];
    const lastTok = tokens[parsed.end - 1];
    const before = tokens[i - 1];
    const after = tokens[parsed.end];
    const after2 = tokens[parsed.end + 1];
    let role: NumberRole = "bare";
    let unit: string | undefined;
    let perUnit: string | undefined;
    let tokenEnd = parsed.end;
    if ((before && (before.kind === "rupee" || MONEY_BEFORE.has(before.norm))) || (after && MONEY_AFTER.has(after.norm))) {
      role = "money";
      if (after && MONEY_AFTER.has(after.norm) && after2 && QTY_UNITS.has(after2.norm)) perUnit = after2.norm;
    } else if (after && ITEMS.has(after.norm)) {
      // "1 tel" describes the item count. Only a currency marker can make it a price.
      role = "quantity";
    } else if (after && QTY_UNITS.has(after.norm)) {
      role = "quantity";
      unit = after.norm;
      tokenEnd = parsed.end + 1;
    }
    const spanStart = before && before.kind === "rupee" ? before.start : first.start;
    out.push({ value: parsed.value, span: [spanStart, role === "quantity" ? tokens[tokenEnd - 1].end : lastTok.end], tokenStart: i, tokenEnd: parsed.end, role, unit, perUnit });
    i = parsed.end;
  }
  return out;
}

/** Parse a whole string as numbers; convenience for tests and the verifier. */
export function numbersIn(text: string): NumberSpan[] {
  return findNumbers(tokenize(text));
}
