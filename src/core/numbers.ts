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

const SEP_WORDS = new Set(["aur", "and", "phir", "fir", "then", "\u0914\u0930", "\u092B\u093F\u0930"].map(norm));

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
  [6, ["chhe", "che", "chah", "chhah", "six", "\u091B\u0939", "\u091B\u0903"]],
  [7, ["saat", "seven", "\u0938\u093E\u0924"]],
  [8, ["aath", "eight", "\u0906\u0920"]],
  [9, ["nau", "nine", "\u0928\u094C"]],
  [10, ["das", "ten", "\u0926\u0938"]],
  [11, ["gyarah", "gyara", "eleven"]],
  [12, ["barah", "bara", "twelve"]],
  [15, ["pandrah", "pandra", "fifteen"]],
  [20, ["bees", "twenty", "\u092C\u0940\u0938"]],
  [25, ["pachchis", "pachis", "pachees", "twentyfive", "\u092A\u091A\u094D\u091A\u0940\u0938"]],
  [30, ["tees", "thirty", "\u0924\u0940\u0938"]],
  [40, ["chalis", "chaalis", "forty", "\u091A\u093E\u0932\u0940\u0938"]],
  [50, ["pachas", "pachaas", "pachass", "fifty", "\u092A\u091A\u093E\u0938"]],
  [60, ["saath", "sixty", "\u0938\u093E\u0920"]],
  [70, ["sattar", "seventy", "\u0938\u0924\u094D\u0924\u0930"]],
  [80, ["assi", "eighty", "\u0905\u0938\u094D\u0938\u0940"]],
  [90, ["nabbe", "ninety", "\u0928\u092C\u094D\u092C\u0947"]],
]);

/** Words that are also common verbs or particles; only numbers when context says so. */
const WEAK_UNITS = new Set(["ek", "do", "saath", "\u0926\u094B", "one"].map(norm));

export const FRACTIONS = table([
  [1.5, ["dedh", "derh", "\u0921\u0947\u0922\u093C", "\u0921\u0947\u0922"]],
  [2.5, ["dhai", "dhaai", "\u0922\u093E\u0908"]],
]);

export const PREFIXES = table([
  [0.25, ["sava", "savaa", "\u0938\u0935\u093E"]],
  [0.5, ["sadhe", "saadhe", "sadhe", "\u0938\u093E\u0922\u093C\u0947"]],
  [-0.25, ["paune", "\u092A\u094C\u0928\u0947"]],
]);

export const MULTIPLIERS = table([
  [100, ["sau", "hundred", "\u0938\u094C"]],
  [1000, ["hazaar", "hazar", "hajar", "hazzar", "hazaar", "thousand", "\u0939\u091C\u093C\u093E\u0930", "\u0939\u091C\u093E\u0930"]],
  [100000, ["lakh", "lac", "\u0932\u093E\u0916"]],
]);

export const MONEY_AFTER = new Set(["rupaye", "rupaiye", "rupay", "rupees", "rupee", "rupiya", "rupya", "rupye", "rs", "rupe", "inr", "\u0930\u0941\u092A\u092F\u0947", "\u0930\u0941\u092A\u090F", "\u0930\u0941\u092A\u092F\u093E", "\u0930\u0941"].map(norm));
export const MONEY_BEFORE = new Set(["rs", "inr", "ru", "\u0930\u0941"].map(norm));

export const QTY_UNITS = new Set(["kilo", "kilos", "kg", "kgs", "gram", "grams", "gm", "gms", "g", "ltr", "litre", "liter", "litres", "liters", "ml", "packet", "packets", "pack", "pkt", "packat", "dozen", "darjan", "bottle", "bottles", "botal", "piece", "pieces", "pc", "pcs", "nag", "bori", "katta", "\u0915\u093F\u0932\u094B", "\u0932\u0940\u091F\u0930", "\u092A\u0948\u0915\u0947\u091F", "\u0926\u0930\u094D\u091C\u0928", "\u0917\u094D\u0930\u093E\u092E", "\u092C\u094B\u0924\u0932"].map(norm));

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
  return MULTIPLIERS.has(t.norm) || MONEY_AFTER.has(t.norm) || QTY_UNITS.has(t.norm) || FRACTIONS.has(t.norm);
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
  let i = from;
  while (i < to) {
    const parsed = parseNumberAt(tokens.slice(0, to), i);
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
