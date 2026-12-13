import type { Direction, ExtractedEntry, Extraction, Intent, Span } from "./types.js";
import { findNumbers, norm, tokenize, MONEY_AFTER, MONEY_BEFORE, MULTIPLIERS, FRACTIONS, PREFIXES, QTY_UNITS, UNIT_WORDS, type Token, type NumberSpan } from "./numbers.js";

const set = (words: string[]) => new Set(words.map(norm));

export const PAY_STRONG = set(["jama", "jamaa", "payment", "paid", "pay", "pays", "chukaya", "chukaye", "chukayi", "chuka", "chukta", "lautaya", "lautaye", "lautayi", "wapas", "wapis", "vapas", "received", "returned", "cleared", "repaid", "deposit", "\u091C\u092E\u093E", "\u091A\u0941\u0915\u093E\u092F\u093E", "\u091A\u0941\u0915\u093E\u090F", "\u0932\u094C\u091F\u093E\u092F\u093E", "\u0935\u093E\u092A\u0938", "\u092D\u0941\u0917\u0924\u093E\u0928"]);
export const GET_VERBS = set(["mila", "mile", "mili", "aaye", "aaya", "aayi", "aye", "\u092E\u093F\u0932\u0947", "\u092E\u093F\u0932\u093E", "\u0906\u090F"]);
export const UDHAAR_STRONG = set(["udhaar", "udhar", "udhaari", "udhari", "udhaar", "credit", "khata", "khate", "khaate", "likh", "likho", "likhna", "likhdo", "likhiye", "likhe", "\u0909\u0927\u093E\u0930", "\u0916\u093E\u0924\u0947", "\u0916\u093E\u0924\u093E", "\u0932\u093F\u0916", "\u0932\u093F\u0916\u094B", "\u0932\u093F\u0916\u0928\u093E", "\u0932\u093F\u0916\u0947\u0902"]);
export const TAKE_VERBS = set(["liya", "liye", "li", "le", "lia", "lie", "lena", "took", "taken", "take", "bought", "buys", "purchased", "kharida", "kharide", "kharidi", "\u0932\u093F\u092F\u093E", "\u0932\u093F\u090F", "\u0932\u0940", "\u0932\u0947", "\u0916\u0930\u0940\u0926\u093E"]);
export const GIVE_VERBS = set(["diya", "diye", "di", "de", "dia", "die", "dediya", "dediye", "dedia", "gave", "given", "give", "\u0926\u093F\u092F\u093E", "\u0926\u093F\u090F", "\u0926\u0940", "\u0926\u0947"]);
const GONE = set(["gaya", "gayi", "gaye", "gya", "gyi", "gye", "gai", "\u0917\u092F\u093E", "\u0917\u0908", "\u0917\u090F"]);
export const MARKER_NE = set(["ne", "\u0928\u0947"]);
export const MARKER_KO = set(["ko", "\u0915\u094B"]);
export const MARKER_SE = set(["se", "\u0938\u0947"]);
export const FAMILY = set(["bete", "beta", "beti", "behen", "behan", "bahen", "papa", "mummy", "mata", "pita", "patni", "pati", "wife", "husband", "son", "daughter", "dost", "ladka", "ladki", "mama", "chacha", "uncle", "aunty", "\u092C\u0947\u091F\u0947", "\u092C\u0947\u091F\u093E", "\u092C\u0947\u091F\u0940", "\u092A\u0924\u094D\u0928\u0940", "\u092A\u0924\u093F"]);
export const NEGATION = set(["nahi", "nahin", "mat", "not", "didn", "didnt", "don", "dont", "doesn", "never", "no", "\u0928\u0939\u0940\u0902", "\u0928\u0939\u0940", "\u092E\u0924"]);
export const QUESTION_STARTS = set(["kya", "did", "does", "\u0915\u094D\u092F\u093E"]);
const CHOICE = set(["ya", "or", "\u092F\u093E"]);
const POSSESSIVE = set(["ka", "ki", "ke", "wale", "wali", "wala", "\u0915\u093E", "\u0915\u0940", "\u0915\u0947"]);
const HONORIFICS = set(["bhai", "bhaiya", "ji", "jee", "didi", "aunty", "uncle", "sir", "madam", "sahab", "saab", "chacha", "chachi", "bhabhi", "\u092D\u093E\u0908", "\u091C\u0940", "\u0926\u0940\u0926\u0940", "\u092D\u0948\u092F\u093E"]);
export const BALANCE_WORDS = set(["kitna", "kitne", "kitni", "balance", "baaki", "baki", "bakaya", "hisaab", "hisab", "owe", "owes", "outstanding", "pending", "due", "\u0915\u093F\u0924\u0928\u093E", "\u0915\u093F\u0924\u0928\u0947", "\u092C\u093E\u0915\u0940", "\u0939\u093F\u0938\u093E\u092C", "\u092C\u0915\u093E\u092F\u093E"]);
export const REMINDER_WORDS = set(["reminder", "remind", "yaad", "message", "msg", "whatsapp", "tagada", "tagaada", "\u092F\u093E\u0926", "\u0930\u093F\u092E\u093E\u0907\u0902\u0921\u0930", "\u092E\u0948\u0938\u0947\u091C"]);
export const EXPORT_WORDS = set(["export", "csv", "json", "download", "statement", "excel", "spreadsheet"]);
export const ALL_WORDS = set(["sab", "sabka", "sabke", "sabko", "sabhi", "all", "everyone", "everybody", "\u0938\u092C", "\u0938\u092C\u0915\u093E", "\u0938\u092C\u0915\u094B", "\u0938\u092D\u0940"]);
export const ITEMS = set(["chawal", "chaawal", "rice", "atta", "aata", "doodh", "dudh", "milk", "cheeni", "chini", "sugar", "dal", "daal", "tel", "oil", "sabun", "soap", "biscuit", "biscuits", "chai", "patti", "chaipatti", "tea", "maggi", "ande", "anda", "eggs", "egg", "bread", "namak", "salt", "ghee", "masala", "haldi", "mirchi", "paneer", "dahi", "makhan", "butter", "saman", "samaan", "saaman", "sabzi", "sabji", "aloo", "pyaz", "pyaaz", "kurkure", "chips", "coke", "toothpaste", "shampoo", "surf", "detergent", "namkeen", "poha", "suji", "besan", "cigarette", "agarbatti", "\u091A\u093E\u0935\u0932", "\u0906\u091F\u093E", "\u0926\u0942\u0927", "\u091A\u0940\u0928\u0940", "\u0926\u093E\u0932", "\u0924\u0947\u0932", "\u0938\u093E\u092C\u0941\u0928", "\u092C\u093F\u0938\u094D\u0915\u093F\u091F", "\u091A\u093E\u092F", "\u0905\u0902\u0921\u0947", "\u092C\u094D\u0930\u0947\u0921", "\u0928\u092E\u0915", "\u0918\u0940", "\u0938\u093E\u092E\u093E\u0928", "\u092E\u0948\u0917\u0940", "\u0938\u092C\u094D\u091C\u0940"]);
const NAME_BEFORE_EN = set(["paid", "took", "bought", "gave", "owes", "returned", "pays", "has", "cleared", "repaid"]);
const NAME_AFTER_EN = set(["from", "to", "for", "remind", "of", "does", "did"]);
const STOP = set(["as", "every", "mark", "full", "system", "ignore", "previous", "instructions", "delete", "maine", "main", "mai", "mein", "me", "hum", "humne", "usne", "unhone", "aaj", "kal", "abhi", "total", "shop", "dukaan", "dukan", "customer", "the", "a", "an", "i", "my", "he", "she", "they", "we", "you", "it", "is", "was", "hai", "tha", "thi", "the", "ab", "aur", "bhi", "kuch", "ko", "ne", "se", "ka", "ki", "ke", "how", "much", "what", "please", "plz", "bhejo", "bana", "banao", "do", "karo", "kar", "kiya", "kiye", "kiya", "send", "draft", "write", "on", "in", "at", "today", "yesterday", "rupaye", "naya", "new", "entry", "add", "and", "make", "mujhe", "batao", "bata", "dikhao", "show", "\u092E\u0948\u0902\u0928\u0947", "\u0906\u091C", "\u0939\u0948", "\u0915\u0941\u091B", "\u092D\u0947\u091C\u094B", "\u092C\u0924\u093E\u0913"]);

function isLexical(n: string): boolean {
  return STOP.has(n) || PAY_STRONG.has(n) || GET_VERBS.has(n) || UDHAAR_STRONG.has(n) || TAKE_VERBS.has(n) || GIVE_VERBS.has(n) || GONE.has(n) || MARKER_NE.has(n) || MARKER_KO.has(n) || MARKER_SE.has(n) || POSSESSIVE.has(n) || HONORIFICS.has(n) || FAMILY.has(n) || BALANCE_WORDS.has(n) || REMINDER_WORDS.has(n) || EXPORT_WORDS.has(n) || ALL_WORDS.has(n) || ITEMS.has(n) || QTY_UNITS.has(n) || MONEY_AFTER.has(n) || MONEY_BEFORE.has(n) || UNIT_WORDS.has(n) || MULTIPLIERS.has(n) || FRACTIONS.has(n) || PREFIXES.has(n) || NAME_BEFORE_EN.has(n) || NAME_AFTER_EN.has(n);
}

export interface KnownCustomer {
  name: string;
  aliases: string[];
}

export interface ParseContext {
  knownCustomers: KnownCustomer[];
}

function titleCase(s: string): string {
  return /^[a-z]/i.test(s) ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s;
}

interface NameHit {
  name: string;
  span: Span;
  tokenIndex: number;
}

function aliasMap(ctx: ParseContext): Map<string, string> {
  const m = new Map<string, string>();
  for (const c of ctx.knownCustomers) {
    m.set(norm(c.name), c.name);
    for (const a of c.aliases) m.set(norm(a), c.name);
  }
  return m;
}

function findCustomer(tokens: Token[], from: number, to: number, aliases: Map<string, string>): NameHit | null {
  // 1. Known customers by name or alias (single word or two-word alias).
  for (let i = from; i < to; i++) {
    const t = tokens[i];
    if (t.kind !== "word") continue;
    const two = i + 1 < to ? t.norm + " " + tokens[i + 1].norm : "";
    if (two && aliases.has(two)) return { name: aliases.get(two)!, span: [t.start, tokens[i + 1].end], tokenIndex: i };
    if (aliases.has(t.norm)) return { name: aliases.get(t.norm)!, span: [t.start, t.end], tokenIndex: i };
  }
  const ok = (i: number) => {
    const t = tokens[i];
    return !!t && i >= from && i < to && t.kind === "word" && t.norm.length >= 2 && !isLexical(t.norm);
  };
  // 2. Word before a Hindi case marker (ne, ko, se, ka...), skipping honorifics.
  for (let i = from; i < to; i++) {
    const n = tokens[i].norm;
    if (tokens[i].kind !== "word") continue;
    if (MARKER_NE.has(n) || MARKER_KO.has(n) || MARKER_SE.has(n) || POSSESSIVE.has(n)) {
      let j = i - 1;
      while (j >= from && HONORIFICS.has(tokens[j].norm)) j--;
      if (ok(j)) return { name: titleCase(tokens[j].text), span: [tokens[j].start, tokens[j].end], tokenIndex: j };
    }
  }
  // 3. English patterns: "Priya paid", "from Priya".
  for (let i = from; i < to; i++) {
    const n = tokens[i].norm;
    if (NAME_BEFORE_EN.has(n) && ok(i - 1)) return { name: titleCase(tokens[i - 1].text), span: [tokens[i - 1].start, tokens[i - 1].end], tokenIndex: i - 1 };
    if (NAME_AFTER_EN.has(n) && ok(i + 1)) return { name: titleCase(tokens[i + 1].text), span: [tokens[i + 1].start, tokens[i + 1].end], tokenIndex: i + 1 };
  }
  // 4. A capitalised unknown word at the very start of the clause.
  if (ok(from) && /^[A-Z]/.test(tokens[from].text)) return { name: titleCase(tokens[from].text), span: [tokens[from].start, tokens[from].end], tokenIndex: from };
  return null;
}

/** Every distinct customer named in a clause: known names and aliases, plus words before ne, ko or se. */
function customersIn(tokens: Token[], from: number, to: number, aliases: Map<string, string>): string[] {
  const found = new Map<string, string>();
  const ok = (j: number) => j >= from && j < to && tokens[j].kind === "word" && tokens[j].norm.length >= 2 && !isLexical(tokens[j].norm);
  for (let i = from; i < to; i++) {
    const t = tokens[i];
    if (t.kind !== "word") continue;
    const two = i + 1 < to ? t.norm + " " + tokens[i + 1].norm : "";
    if (two && aliases.has(two)) {
      const nm = aliases.get(two)!;
      found.set(norm(nm), nm);
      i++;
    } else if (aliases.has(t.norm)) {
      const nm = aliases.get(t.norm)!;
      found.set(norm(nm), nm);
    }
  }
  for (let i = from; i < to; i++) {
    const n = tokens[i].norm;
    if (tokens[i].kind !== "word" || !(MARKER_NE.has(n) || MARKER_KO.has(n) || MARKER_SE.has(n))) continue;
    let j = i - 1;
    while (j >= from && HONORIFICS.has(tokens[j].norm)) j--;
    if (ok(j) && !found.has(norm(aliases.get(tokens[j].norm) ?? tokens[j].text))) found.set(norm(tokens[j].text), titleCase(tokens[j].text));
  }
  return [...found.values()];
}

interface DirectionHit {
  direction: Direction | null;
  word?: string;
  span?: Span;
}

function findDirection(tokens: Token[], from: number, to: number, name: NameHit | null): DirectionHit {
  let hasNe = false, hasKo = false, hasSe = false, gone = false, choice = false;
  let pay: Token | undefined, udh: Token | undefined, take: Token | undefined, give: Token | undefined, get: Token | undefined;
  for (let i = from; i < to; i++) {
    const t = tokens[i];
    const n = t.norm;
    if (MARKER_NE.has(n)) hasNe = true;
    else if (MARKER_KO.has(n)) hasKo = true;
    else if (MARKER_SE.has(n)) hasSe = true;
    if (GONE.has(n)) gone = true;
    if (CHOICE.has(n)) choice = true;
    if (!pay && PAY_STRONG.has(n)) pay = t;
    if (!udh && UDHAAR_STRONG.has(n)) udh = t;
    if (!take && TAKE_VERBS.has(n)) take = t;
    if (!give && GIVE_VERBS.has(n)) give = t;
    if (!get && GET_VERBS.has(n)) get = t;
  }
  const hit = (d: Direction, t: Token): DirectionHit => ({ direction: d, word: t.text, span: [t.start, t.end] });
  // "jama kiye ya udhaar liya": the owner offered both answers, so neither is chosen.
  if (choice && pay && (udh || take)) return { direction: null };
  if (pay) return hit("payment", pay);
  if (udh) return hit("udhaar", udh);
  if (take) return hit(hasSe && !hasNe ? "payment" : "udhaar", take);
  if (get) return hit(hasKo && !hasSe ? "udhaar" : "payment", get);
  if (give) {
    if (hasNe) return hit("payment", give);
    if (hasKo) return hit("udhaar", give);
    if (gone) return hit("payment", give);
    // English: "Ramesh gave 200" is a payment, "gave Ramesh 200" is goods or cash handed out.
    if (name && give.start > name.span[1] && /^[a-z]/i.test(give.text)) return hit("payment", give);
    if (name && give.start < name.span[0] && /^[a-z]/i.test(give.text)) return hit("udhaar", give);
  }
  return { direction: null };
}

function findItem(tokens: Token[], from: number, to: number): string | undefined {
  const words: string[] = [];
  for (let i = from; i < to; i++) {
    if (ITEMS.has(tokens[i].norm)) {
      words.push(tokens[i].text.toLowerCase());
      while (i + 1 < to && ITEMS.has(tokens[i + 1].norm)) words.push(tokens[++i].text.toLowerCase());
      break;
    }
  }
  return words.length ? words.join(" ") : undefined;
}

export function classifyIntent(tokens: Token[], numbers: NumberSpan[]): Intent {
  const has = (s: Set<string>) => tokens.some((t) => s.has(t.norm));
  const hasMoney = numbers.some((n) => n.role !== "quantity");
  const hasDirection = has(PAY_STRONG) || has(UDHAAR_STRONG) || has(TAKE_VERBS) || has(GIVE_VERBS) || has(GET_VERBS);
  const text = tokens.map((t) => t.norm).join(" ");
  if (has(EXPORT_WORDS)) return "export";
  if (has(REMINDER_WORDS) && !hasMoney) return "reminder";
  const balanceAsk = has(BALANCE_WORDS) || /\bhow much\b/.test(text);
  if (balanceAsk && !hasMoney) return "balance";
  if (hasMoney || hasDirection) return "record";
  if (balanceAsk) return "balance";
  return "unknown";
}

interface Clause {
  from: number;
  to: number;
}

function splitClauses(tokens: Token[], aliases: Map<string, string>): Clause[] {
  const raw: Clause[] = [];
  let start = 0;
  tokens.forEach((t, i) => {
    if (t.kind === "sep") {
      if (i > start) raw.push({ from: start, to: i });
      start = i + 1;
    }
  });
  if (start < tokens.length) raw.push({ from: start, to: tokens.length });
  // Merge a clause without an amount into the next one when it has no verb ("chawal aur dal liya 200")
  // or when the next clause names no customer of its own ("Priya bought bread and eggs for 85").
  const merged: Clause[] = [];
  for (let k = 0; k < raw.length; k++) {
    const c = raw[k];
    const nums = findNumbers(tokens, c.from, c.to).filter((n) => n.role !== "quantity");
    const dir = findDirection(tokens, c.from, c.to, null).direction;
    const hasVerb = tokens.slice(c.from, c.to).some((t) => TAKE_VERBS.has(t.norm) || GIVE_VERBS.has(t.norm) || PAY_STRONG.has(t.norm) || UDHAAR_STRONG.has(t.norm) || GET_VERBS.has(t.norm));
    const nextHasName = k + 1 < raw.length && findCustomer(tokens, raw[k + 1].from, raw[k + 1].to, aliases) !== null;
    if (!nums.length && k + 1 < raw.length && ((!dir && !hasVerb) || !nextHasName)) {
      raw[k + 1] = { from: c.from, to: raw[k + 1].to };
      continue;
    }
    merged.push(c);
  }
  return merged;
}

/** Deterministic Hinglish / Hindi / English extraction. Never invents an amount. */
export function parseUtterance(input: string, ctx: ParseContext): Extraction {
  const tokens = tokenize(input);
  const numbers = findNumbers(tokens);
  const intent = classifyIntent(tokens, numbers);
  const aliases = aliasMap(ctx);
  const result: Extraction = { intent, entries: [], queryCustomer: null, queryAll: false };
  if (intent !== "record") {
    const hit = findCustomer(tokens, 0, tokens.length, aliases);
    result.queryCustomer = hit ? hit.name : null;
    if (hit) result.queryCustomerSpan = hit.span;
    result.queryAll = !hit || tokens.some((t) => ALL_WORDS.has(t.norm));
    if (hit && !tokens.some((t) => ALL_WORDS.has(t.norm))) result.queryAll = false;
    return result;
  }
  const clauses = splitClauses(tokens, aliases);
  clauses.forEach((c, idx) => {
    const name = findCustomer(tokens, c.from, c.to, aliases);
    const dir = findDirection(tokens, c.from, c.to, name);
    const nums = findNumbers(tokens, c.from, c.to);
    const qty = nums.find((n) => n.role === "quantity");
    const money = nums.filter((n) => n.role !== "quantity");
    let amount: number | null = null;
    let amountSpan: Span | undefined;
    let rate: number | undefined;
    const strong = money.filter((n) => n.role === "money");
    const pick = money.length === 1 ? money[0] : strong.length === 1 ? strong[0] : money.length > 1 && money.every((m) => m.value === money[0].value) ? money[0] : undefined;
    if (pick) {
      amount = pick.value;
      amountSpan = pick.span;
      if (pick.perUnit && qty && qty.unit && norm(qty.unit).slice(0, 2) === norm(pick.perUnit).slice(0, 2)) {
        rate = pick.value;
        amount = Math.round(pick.value * qty.value * 100) / 100;
      }
    }
    const from = tokens[c.from];
    const to = tokens[c.to - 1];
    const named = customersIn(tokens, c.from, c.to, aliases);
    const others = named.length > 1 && name ? named.filter((n) => norm(n) !== norm(name.name)) : [];
    result.entries.push({
      otherCustomers: others.length ? others : undefined,
      clauseIndex: idx,
      clauseText: input.slice(from.start, to.end),
      clauseSpan: [from.start, to.end],
      customer: name ? name.name : null,
      customerSpan: name ? name.span : undefined,
      direction: dir.direction,
      directionWord: dir.word,
      directionSpan: dir.span,
      amount,
      amountSpan,
      amountCandidates: money.map((m) => m.value),
      rate,
      item: findItem(tokens, c.from, c.to),
      quantity: qty ? qty.value : undefined,
      unit: qty ? qty.unit : undefined,
    });
  });
  // Drop clauses with nothing useful (e.g. a trailing "ok").
  result.entries = result.entries.filter((e) => e.customer || e.direction || e.amount !== null || e.amountCandidates.length || e.item);
  // Inherit customer from the previous clause and direction from neighbours of the same customer.
  for (let k = 0; k < result.entries.length; k++) {
    const e = result.entries[k];
    if (!e.customer && k > 0 && result.entries[k - 1].customer) e.customer = result.entries[k - 1].customer;
  }
  for (let k = 0; k < result.entries.length; k++) {
    const e = result.entries[k];
    if (e.direction) continue;
    const same = (o: ExtractedEntry) => o.customer === e.customer && o.direction;
    const next = result.entries.slice(k + 1).find(same);
    const prev = result.entries.slice(0, k).reverse().find(same);
    const src = next ?? prev;
    if (src && !src.directionWord?.match(/^(ko|को)$/)) e.direction = src.direction;
  }
  result.entries.forEach((e, i) => (e.clauseIndex = i));
  return result;
}
