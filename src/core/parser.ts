import type { Direction, ExtractedEntry, Extraction, Intent, Span } from "./types.js";
import { findNumbers, norm, tokenize, ITEMS, MONEY_AFTER, MONEY_BEFORE, MULTIPLIERS, FRACTIONS, PREFIXES, QTY_UNITS, UNIT_WORDS, type Token, type NumberSpan } from "./numbers.js";

const set = (words: string[]) => new Set(words.map(norm));

export const PAY_STRONG = set([
  "jama", "jamah", "chukai", "लौटाए", "चुकाए", "चुकाई", "मिलगए", "jamaa", "payment",
  "paid", "pay", "pays", "chukaya", "chukaye", "chukayi", "chuka", "chukta", "lautaya",
  "lautaye", "lautayi", "wapas", "wapis", "vapas", "received", "returned", "cleared", "repaid",
  "deposit", "जमा", "चुकाया", "लौटाया", "वापस", "भुगतान",
]);
export const GET_VERBS = set([
  "mila", "miley", "milgaye", "मिली", "आया", "मिला", "मिलें", "mile", "mili",
  "aaye", "aaya", "aayi", "aye", "मिले", "आए", "aagaye", "aagaya",
]);
export const UDHAAR_STRONG = set([
  "udhaar", "उधारी", "उधार", "क्रेडिट", "udhar", "udhaari", "udhari", "credit", "khata",
  "khate", "khaate", "likh", "likho", "likhna", "likhdo", "likhiye", "likhe", "खाते",
  "खाता", "लिख", "लिखो", "लिखना", "लिखें",
]);
export const TAKE_VERBS = set([
  "liya", "लिये", "खरीदे", "खरीदी", "लिया", "liye", "li", "le", "lia",
  "lie", "lena", "took", "taken", "take", "bought", "buys", "purchased", "kharida",
  "kharide", "kharidi", "लिए", "ली", "ले", "खरीदा",
]);
export const GIVE_VERBS = set([
  "diya", "diye", "दिये", "देदी", "di", "de", "dia", "die", "dediya",
  "dediye", "dedia", "gave", "given", "give", "दिया", "दिए", "दी", "दे",
]);
const SENT = set([
  "bheja", "bheje", "bheji", "bhejey", "भेजे", "भेजा", "भेजी", "sent",
]);
const GONE = set([
  "gaya", "gayi", "gaye", "gya", "gyi", "gye", "gai", "गया", "गई",
  "गए", "गये",
]);
export const MARKER_NE = set([
  "ne", "ने",
]);
export const MARKER_KO = set([
  "ko", "को",
]);
export const MARKER_SE = set([
  "se", "से",
]);
export const FAMILY = set([
  "bete", "beta", "beti", "behen", "behan", "bahen", "papa", "mummy", "mata",
  "pita", "patni", "pati", "wife", "husband", "son", "daughter", "dost", "ladka",
  "ladki", "mama", "chacha", "uncle", "aunty", "बेटे", "बेटा", "बेटी", "पत्नी",
  "पति",
]);
export const NEGATION = set([
  "nahi", "nhi", "nahii", "naheen", "nai", "नहिं", "ना", "बिना", "without",
  "hasn", "wasn", "nahin", "mat", "not", "didn", "didnt", "don", "dont",
  "doesn", "never", "no", "नहीं", "नही", "मत",
]);
export const QUESTION_STARTS = set([
  "kya", "did", "does", "क्या",
]);
const CHOICE = set([
  "ya", "or", "या",
]);
const POSSESSIVE = set([
  "ka", "ki", "ke", "wale", "wali", "wala", "का", "की", "के",
]);
const HONORIFICS = set([
  "bhai", "bhaiya", "ji", "jee", "didi", "aunty", "uncle", "sir", "madam",
  "sahab", "saab", "chacha", "chachi", "bhabhi", "भाई", "जी", "दीदी", "भैया",
]);
export const BALANCE_WORDS = set([
  "kitna", "kitne", "kitni", "balance", "baaki", "baki", "bakaya", "hisaab", "hisab",
  "owe", "owes", "outstanding", "pending", "due", "कितना", "कितने", "बाकी", "हिसाब",
  "बकाया",
]);
export const REMINDER_WORDS = set([
  "reminder", "remind", "yaad", "message", "msg", "whatsapp", "tagada", "tagaada", "याद",
  "रिमाइंडर", "मैसेज",
]);
export const EXPORT_WORDS = set([
  "export", "csv", "json", "download", "statement", "excel", "spreadsheet",
]);
export const ALL_WORDS = set([
  "sab", "sabka", "sabke", "sabko", "sabhi", "all", "everyone", "everybody", "सब",
  "सबका", "सबको", "सभी",
]);

const NAME_BEFORE_EN = set([
  "paid", "took", "bought", "gave", "owes", "returned", "pays", "has", "cleared",
  "repaid",
]);
const NAME_AFTER_EN = set([
  "from", "to", "for", "remind", "of", "does", "did",
]);
const STOP = set([
  "upi", "यूपीआई", "paytm", "phonepe", "gpay", "cash", "नकद", "कैश", "online",
  "ऑनलाइन", "bank", "बैंक", "account", "खाते", "usme", "usmein", "उसमें", "उसमे",
  "उसने", "इसमें", "में", "दुकान", "mal", "maal", "माल", "रुपए", "as",
  "every", "mark", "full", "system", "ignore", "previous", "instructions", "delete", "maine",
  "main", "mai", "mein", "me", "hum", "humne", "usne", "unhone", "aaj",
  "kal", "abhi", "total", "shop", "dukaan", "dukan", "customer", "the", "a",
  "an", "i", "my", "he", "she", "they", "we", "you", "it",
  "is", "was", "hai", "tha", "thi", "ab", "aur", "bhi", "kuch",
  "ko", "ne", "se", "ka", "ki", "ke", "how", "much", "what",
  "please", "plz", "bhejo", "bana", "banao", "do", "karo", "kar", "kiya",
  "kiye", "send", "draft", "write", "on", "in", "at", "today", "yesterday",
  "rupaye", "naya", "new", "entry", "add", "and", "make", "mujhe", "batao",
  "bata", "dikhao", "show", "मैंने", "आज", "है", "कुछ", "भेजो", "बताओ",
]);

function isLexical(n: string): boolean {
  return STOP.has(n) || SENT.has(n) || PAY_STRONG.has(n) || GET_VERBS.has(n) || UDHAAR_STRONG.has(n) || TAKE_VERBS.has(n) || GIVE_VERBS.has(n) || GONE.has(n) || MARKER_NE.has(n) || MARKER_KO.has(n) || MARKER_SE.has(n) || POSSESSIVE.has(n) || HONORIFICS.has(n) || FAMILY.has(n) || BALANCE_WORDS.has(n) || REMINDER_WORDS.has(n) || EXPORT_WORDS.has(n) || ALL_WORDS.has(n) || ITEMS.has(n) || QTY_UNITS.has(n) || MONEY_AFTER.has(n) || MONEY_BEFORE.has(n) || UNIT_WORDS.has(n) || MULTIPLIERS.has(n) || FRACTIONS.has(n) || PREFIXES.has(n) || NAME_BEFORE_EN.has(n) || NAME_AFTER_EN.has(n);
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

// Keep the exact token range of the longest known alias. A marker after
// "Gupta Ji" or "Sharma Store" must not create a second customer.
type AliasIndex = { names: Map<string, string>; prefixes: Set<string> };
function aliasMap(ctx: ParseContext): AliasIndex {
  const names = new Map<string, string>();
  const prefixes = new Set<string>();
  for (const customer of ctx.knownCustomers) {
    for (const label of [customer.name, ...customer.aliases]) {
      const words = norm(label).trim().split(/\s+/);
      names.set(words.join(" "), customer.name);
      for (let n = 1; n < words.length; n++) prefixes.add(words.slice(0, n).join(" "));
    }
  }
  return { names, prefixes };
}

function knownNames(tokens: Token[], from: number, to: number, index: AliasIndex): NameHit[] {
  const hits: NameHit[] = [];
  for (let i = from; i < to; i++) {
    let key = "";
    let hit: NameHit | undefined;
    let end = i;
    for (let j = i; j < to && tokens[j].kind === "word"; j++) {
      key = key ? key + " " + tokens[j].norm : tokens[j].norm;
      const name = index.names.get(key);
      if (name) {
        hit = { name, tokenIndex: i, span: [tokens[i].start, tokens[j].end] };
        end = j;
      }
      if (!index.prefixes.has(key)) break;
    }
    if (hit) hits.push(hit);
    i = end;
  }
  return hits;
}

function findCustomer(tokens: Token[], from: number, to: number, aliases: AliasIndex): NameHit | null {
  const known = knownNames(tokens, from, to, aliases)[0];
  if (known) return known;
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
function customersIn(tokens: Token[], from: number, to: number, aliases: AliasIndex): string[] {
  const found = new Map<string, string>();
  const consumed = new Set<number>();
  for (const hit of knownNames(tokens, from, to, aliases)) {
    found.set(norm(hit.name), hit.name);
    for (let i = hit.tokenIndex; i < to && tokens[i].start < hit.span[1]; i++) consumed.add(i);
  }
  for (let i = from; i < to; i++) {
    const n = tokens[i].norm;
    if (tokens[i].kind !== "word" || !(MARKER_NE.has(n) || MARKER_KO.has(n) || MARKER_SE.has(n))) continue;
    let j = i - 1;
    while (j >= from && !consumed.has(j) && HONORIFICS.has(tokens[j].norm)) j--;
    if (j >= from && !consumed.has(j) && tokens[j].kind === "word" && tokens[j].norm.length >= 2 && !isLexical(tokens[j].norm)) {
      found.set(tokens[j].norm, titleCase(tokens[j].text));
    }
  }
  return [...found.values()];
}

interface DirectionHit {
  direction: Direction | null;
  word?: string;
  span?: Span;
}

const ENTRY_WORDS = set(["khata", "khate", "khaate", "likh", "likho", "likhna", "likhdo", "likhiye", "likhe",
  "खाते", "खाता", "लिख", "लिखो", "लिखना", "लिखें"]);
function findDirection(tokens: Token[], from: number, to: number, name: NameHit | null): DirectionHit {
  let hasNe = false, hasKo = false, hasSe = false, gone = false, choice = false;
  let sent: Token | undefined;
  let pay: Token | undefined, udh: Token | undefined, take: Token | undefined, give: Token | undefined, get: Token | undefined;
  for (let i = from; i < to; i++) {
    const t = tokens[i];
    const n = t.norm;
    if (MARKER_NE.has(n)) hasNe = true;
    else if (MARKER_KO.has(n)) hasKo = true;
    else if (MARKER_SE.has(n)) hasSe = true;
    if (GONE.has(n)) gone = true;
    if (CHOICE.has(n)) choice = true;
    if (SENT.has(n)) sent = t;
    if (!pay && PAY_STRONG.has(n)) pay = t;
    if (UDHAAR_STRONG.has(n) && (!udh || ENTRY_WORDS.has(udh.norm))) udh = t;
    if ((n === "aa" || n === "आ") && i+1 < to && GONE.has(tokens[i+1].norm)) get = t;
    if (!take && TAKE_VERBS.has(n)) take = t;
    if (!give && GIVE_VERBS.has(n)) give = t;
    if (!get && GET_VERBS.has(n)) get = t;
  }
  const hit = (d: Direction, t: Token): DirectionHit => ({ direction: d, word: t.text, span: [t.start, t.end] });
  // "jama kiye ya udhaar liya": the owner offered both answers, so neither is chosen.
  if (choice && pay && (udh || take)) return { direction: null };
  // "Ramesh ne 200 diye udhaar" could be a repayment or new credit.
  if (give && hasNe && udh && !ENTRY_WORDS.has(udh.norm) && !pay) return { direction: null };
  if (sent && (hasNe || hasSe) && !hasKo) return hit("payment", sent);
  // A payment to a customer is not necessarily money received by the shop.
  if (pay && hasKo && !hasNe && !hasSe) return { direction: null };
  if (pay) return hit("payment", pay);
  // "likh do" requests an entry. It must not reverse "paise mile" or "ne diye".
  if (udh && !ENTRY_WORDS.has(udh.norm)) return hit("udhaar", udh);
  if (take) return hit(hasSe && !hasNe ? "payment" : "udhaar", take);
  if (get) return hit(hasKo && !hasSe ? "udhaar" : "payment", get);
  if (give) {
    if (hasNe || (hasSe && !hasKo)) return hit("payment", give);
    if (hasKo) return hit("udhaar", give);
    if (gone) return hit("payment", give);
    // English: "Ramesh gave 200" is a payment, "gave Ramesh 200" is goods or cash handed out.
    if (name && give.start > name.span[1] && /^[a-z]/i.test(give.text)) return hit("payment", give);
    if (name && give.start < name.span[0] && /^[a-z]/i.test(give.text)) return hit("udhaar", give);
  }
  return udh ? hit("udhaar", udh) : { direction: null };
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

function splitClauses(tokens: Token[], aliases: AliasIndex): Clause[] {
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
    const quantities = nums.filter(n => n.role === "quantity");
    const qty = quantities.length === 1 ? quantities[0] : undefined;
    const money = nums.filter((n) => n.role !== "quantity");
    let amount: number | null = null;
    let amountSpan: Span | undefined;
    let rate: number | undefined;
    const pick = money.length === 1 ? money[0] : undefined;
    // "1 <unrecognised product> diya" could be an item count, not a rupee.
    const following = pick && tokens[pick.tokenEnd];
    const uncertainQuantity = pick?.role === "bare" && following?.kind === "word"
      && !isLexical(following.norm) && tokens.slice(pick.tokenEnd + 1, c.to)
        .some(t => GIVE_VERBS.has(t.norm) || TAKE_VERBS.has(t.norm));
    if (pick && !uncertainQuantity) {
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
      item: quantities.length > 1 ? undefined : findItem(tokens, c.from, c.to),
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
