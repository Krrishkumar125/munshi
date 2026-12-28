import type { AgentRun, ClarifyOption, Direction, EntryOverride, ExtractedEntry, Extraction, Intent, Ledger, Outcome, PlanStep, Proposal, ProposalWarning, ProviderAttempt, StepStatus, TraceStep } from "./types.js";
import { statusHold } from "./intentGuard.js";
import { NEGATION, QUESTION_STARTS, parseUtterance, type ParseContext } from "./parser.js";
import { verifyEntry, type EntryVerification } from "./verify.js";
import { applyProposals, balanceOf, balances, findCustomer, makeId, recentDuplicates, signed } from "./ledger.js";
import { formatINR, toPaise } from "./money.js";
import { draftReminder } from "./reminder.js";
import { toCSV, toStatementJSON } from "./export.js";
import { norm, normalizeDigits, numbersIn, tokenize } from "./numbers.js";

export interface Provider {
  name: string;
  extract(input: string, ctx: ParseContext): Promise<Extraction>;
}

/** Throw this from a provider that is simply not configured; it is shown as skipped, not failed. */
export class ProviderUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderUnavailable";
  }
}

export const deterministicProvider: Provider = {
  name: "deterministic",
  extract: async (input, ctx) => parseUtterance(input, ctx),
};

export interface RunOptions {
  now?: Date;
  /** Tried in order before the built-in deterministic parser, which always runs last. */
  providers?: Provider[];
  /** Owner answers to earlier clarifying questions, keyed by entry index. */
  overrides?: Record<number, EntryOverride>;
  idGen?: (prefix: string) => string;
}

export const LARGE_AMOUNT_PAISE = 25000 * 100;
export const MAX_INPUT_CHARS = 1000;

export const TOOLS = {
  parse: { tool: "parse_hinglish_utterance", why: "Understand who, what, how much, and whether it is udhaar (credit) or jama (payment)" },
  verify: { tool: "verify_amounts_deterministic", why: "Prove every amount and name really appears in your words, so nothing is invented" },
  lookup: { tool: "lookup_customer_ledger", why: "Read the current balance, aliases and recent entries for this customer" },
  check: { tool: "self_check_output", why: "Re-check arithmetic, ambiguity and duplicates before showing you anything" },
  propose: { tool: "propose_action_with_confirmation", why: "Nothing is saved until you press Confirm, and unclear notes get a question instead of a guess" },
  remind: { tool: "draft_payment_reminder", why: "Write a polite reminder you can copy; it is never sent automatically" },
  exp: { tool: "export_statement", why: "Prepare a CSV and JSON statement you can download" },
} as const;

export function planFor(intent: Intent): PlanStep[] {
  const T = TOOLS;
  switch (intent) {
    case "record":
      return [T.parse, T.verify, T.lookup, T.check, T.propose];
    case "balance":
      return [T.parse, T.verify, T.lookup, T.check, T.propose];
    case "reminder":
      return [T.parse, T.verify, T.lookup, T.check, T.remind];
    case "export":
      return [T.parse, T.lookup, T.exp];
    default:
      return [T.parse, T.propose];
  }
}

export function contextOf(ledger: Ledger): ParseContext {
  return { knownCustomers: ledger.customers.map((c) => ({ name: c.name, aliases: c.aliases })) };
}

function describe(e: ExtractedEntry): string {
  const who = e.customer ?? "(no name)";
  const dir = e.direction ?? "(direction unclear)";
  const amt = e.amount === null ? (e.amountCandidates.length > 1 ? "(several amounts: " + e.amountCandidates.join(", ") + ")" : "(no amount)") : formatINR(toPaise(e.amount));
  const what = [e.quantity !== undefined ? e.quantity + " " + (e.unit ?? "") : "", e.item ?? ""].join(" ").trim();
  return who + " | " + dir + " | " + amt + (what ? " | " + what : "");
}

const dirLabel = (d: Direction) => (d === "udhaar" ? "udhaar (credit)" : "jama (payment)");

export async function runAgent(rawInput: string, ledger: Ledger, opts: RunOptions = {}): Promise<AgentRun> {
  const now = opts.now ?? new Date();
  const idGen = opts.idGen ?? makeId;
  const input = rawInput.trim().slice(0, MAX_INPUT_CHARS);
  const ctx = contextOf(ledger);
  const steps: TraceStep[] = [];
  const attempts: ProviderAttempt[] = [];
  const t = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const push = (s: { tool: string; why: string }, status: StepStatus, summary: string, details: string[], t0: number) =>
    steps.push({ tool: s.tool, why: s.why, status, summary, details, durationMs: Math.round((t() - t0) * 10) / 10 });

  const hold = statusHold(input);
  // Preserve read-only queries such as "Ramesh ka pending kitna hai?".
  const det = parseUtterance(input, ctx);
  const plan = planFor(det.intent);
  const finish = (outcome: Outcome, provider: string): AgentRun => ({ id: idGen("run"), input, at: now.toISOString(), plan, steps, outcome, provider, providerAttempts: attempts });

  if (rawInput.trim().length > MAX_INPUT_CHARS || (hold && det.intent === "record")) {
    const reason = rawInput.trim().length > MAX_INPUT_CHARS ? "unparseable" : hold!;
    const question = reason === "unconfirmed_payment"
      ? "Payment not confirmed. Check the actual receipt before recording it. Nothing saved."
      : reason === "goods_return" ? "This sounds like a return of goods. Check the original sale before recording any money."
      : reason === "prior_balance" ? "That could be an outstanding balance. Enter just the new transaction amount."
      : reason === "invalid_amount" ? "The amount is unclear. Enter the full amount in rupees using digits."
      : "Note too long. Please repeat just one transaction.";
    push(TOOLS.check, "warn", question, [], t());
    return finish({ kind: "clarify", reason, clauseIndex: 0, question, options: [], acceptsAmount: false, acceptsCustomer: false }, "deterministic");
  }

  // Step 1: parse, trying hosted model providers first and the deterministic parser last.
  let t0 = t();
  let extraction: Extraction = det;
  let provider = "deterministic";
  for (const p of opts.providers ?? []) {
    try {
      const ex = await p.extract(input, ctx);
      extraction = ex;
      provider = p.name;
      attempts.push({ provider: p.name, status: "ok", note: "returned " + ex.entries.length + " entr" + (ex.entries.length === 1 ? "y" : "ies") });
      break;
    } catch (err) {
      const e = err as Error;
      attempts.push({ provider: p.name, status: e && e.name === "ProviderUnavailable" ? "skipped" : "failed", note: e && e.message ? e.message.slice(0, 160) : "unknown error" });
    }
  }
  if (provider === "deterministic") attempts.push({ provider: "deterministic", status: "ok", note: "pure-code Hinglish parser" });
  const parseDetails = attempts.map((a) => "provider " + a.provider + ": " + a.status + " (" + a.note + ")");
  if (extraction.intent !== det.intent) {
    parseDetails.push("model intent '" + extraction.intent + "' differs from rule-based intent '" + det.intent + "'; using '" + det.intent + "'");
    extraction = det.intent === "record" ? det : { ...extraction, intent: det.intent, queryCustomer: extraction.queryCustomer ?? det.queryCustomer, queryAll: extraction.queryAll || det.queryAll };
    if (det.intent === "record") provider = "deterministic";
  }
  const intent = det.intent;
  if (intent === "record") extraction.entries.forEach((e) => parseDetails.push("entry " + (e.clauseIndex + 1) + ": " + describe(e)));
  else parseDetails.push(extraction.queryCustomer ? "customer asked about: " + extraction.queryCustomer : "about: all customers");
  const failedProviders = attempts.filter((a) => a.status === "failed").length;
  push(TOOLS.parse, failedProviders ? "warn" : "ok", "Intent: " + intent + (intent === "record" ? ", " + extraction.entries.length + " entr" + (extraction.entries.length === 1 ? "y" : "ies") : "") + " (via " + provider + ")", parseDetails, t0);

  if (intent === "unknown") {
    t0 = t();
    push(TOOLS.propose, "warn", "Asked a question instead of guessing", ["no customer, amount or request found"], t0);
    return finish({ kind: "clarify", reason: "unparseable", clauseIndex: 0, question: "I could not find a customer, an amount, or a request in that. Try: \"Ramesh ne 200 ka saman liya\" or \"Sunita ka kitna baaki hai?\"", options: [], acceptsAmount: false, acceptsCustomer: false }, provider);
  }

  if (intent === "export") {
    t0 = t();
    push(TOOLS.lookup, "ok", ledger.customers.length + " customers, " + ledger.entries.length + " entries", [], t0);
    t0 = t();
    const csv = toCSV(ledger);
    const json = toStatementJSON(ledger, now);
    push(TOOLS.exp, "ok", "CSV with " + ledger.entries.length + " rows and a JSON statement are ready", ["CSV columns: date, customer, type, amount_inr, item, quantity, unit, note, customer_balance_inr"], t0);
    return finish({ kind: "export", csv, json, note: "Statement ready for " + ledger.shopName + "." }, provider);
  }

  if (intent === "balance" || intent === "reminder") {
    t0 = t();
    let who = extraction.queryCustomer;
    const vDetails: string[] = [];
    if (who && provider !== "deterministic") {
      const v = verifyEntry(input, { clauseIndex: 0, clauseText: input, clauseSpan: [0, input.length], customer: who, direction: null, amount: null, amountCandidates: [] }, ctx);
      if (!v.customerOk) {
        vDetails.push("model name '" + who + "' not in input; using rule-based result");
        who = det.queryCustomer;
        attempts.push({ provider, status: "rejected", note: "customer name not found in input" });
        provider = "deterministic";
      }
    }
    vDetails.push(who ? "customer '" + who + "' found in input" : "no single customer named: answering for all");
    push(TOOLS.verify, "ok", "Names checked against your words", vDetails, t0);

    t0 = t();
    const cust = findCustomer(ledger, who);
    const all = balances(ledger);
    if (who && !cust) {
      push(TOOLS.lookup, "warn", "No customer named " + who + " in the ledger", ["known: " + (ledger.customers.map((c) => c.name).join(", ") || "none")], t0);
      const options: ClarifyOption[] = ledger.customers.slice(0, 6).map((c) => ({ label: c.name, override: { customer: c.name } }));
      return finish({ kind: "answer", text: "No customer named " + who + " in your ledger yet." + (options.length ? " Known customers: " + ledger.customers.map((c) => c.name).join(", ") + "." : ""), balances: [] }, provider);
    }
    const targets = cust ? all.filter((b) => b.customerId === cust.id) : intent === "reminder" ? all.filter((b) => b.balancePaise > 0) : all;
    push(TOOLS.lookup, "ok", cust ? cust.name + ": balance " + formatINR(balanceOf(ledger, cust.id)) : targets.length + " customers", targets.slice(0, 8).map((b) => b.name + ": " + formatINR(b.balancePaise)), t0);

    t0 = t();
    const checkDetails: string[] = [];
    let mismatch = false;
    for (const b of targets) {
      const own = ledger.entries.filter((e) => e.customerId === b.customerId);
      const udh = own.filter((e) => e.direction === "udhaar").reduce((s, e) => s + e.amountPaise, 0);
      const pay = own.filter((e) => e.direction === "payment").reduce((s, e) => s + e.amountPaise, 0);
      const ok = udh - pay === b.balancePaise && own.reduce((s, e) => s + signed(e), 0) === b.balancePaise;
      if (!ok) mismatch = true;
      checkDetails.push(b.name + ": udhaar " + formatINR(udh) + " - jama " + formatINR(pay) + " = " + formatINR(udh - pay) + (ok ? " (OK)" : " (MISMATCH)"));
    }
    push(TOOLS.check, mismatch ? "fail" : "ok", mismatch ? "Arithmetic mismatch found" : "Balances recomputed two ways and match", checkDetails.slice(0, 10), t0);

    if (intent === "balance") {
      t0 = t();
      let text: string;
      if (cust) {
        const b = targets[0].balancePaise;
        text = b > 0 ? cust.name + " owes you " + formatINR(b) + "." : b < 0 ? cust.name + " has " + formatINR(-b) + " advance with you." : cust.name + " has no pending balance.";
      } else {
        const owing = targets.filter((b) => b.balancePaise > 0);
        const total = owing.reduce((s, b) => s + b.balancePaise, 0);
        text = "Total udhaar outstanding: " + formatINR(total) + " across " + owing.length + " customer" + (owing.length === 1 ? "" : "s") + "." + (owing.length ? " Highest: " + owing.slice(0, 3).map((b) => b.name + " " + formatINR(b.balancePaise)).join(", ") + "." : "");
      }
      push(TOOLS.propose, "ok", "Read-only answer, nothing to confirm", [text], t0);
      return finish({ kind: "answer", text, balances: targets }, provider);
    }
    t0 = t();
    const drafts = targets.map((b) => draftReminder(b.name, b.balancePaise, ledger.shopName, b.lastEntryAt));
    push(TOOLS.remind, "ok", drafts.length + " reminder draft" + (drafts.length === 1 ? "" : "s") + " ready to copy", drafts.map((d) => d.customerName + ": " + formatINR(d.balancePaise)), t0);
    return finish({ kind: "reminder", drafts, note: drafts.length ? "Drafts only. Copy and send them yourself; Munshi never sends messages." : "Nobody has a pending balance, so no reminder is needed." }, provider);
  }

  // Record intent from here on.
  // A spaced list separator ("Ramesh - 500 jama") differs from a signed amount.
  const NEGATIVE = /(?:^|[\s(₹])-(?:rs\.?|₹)?\d|−\s*(?:rs\.?|₹)?\s*\d|(?:^|\s)(?:minus|माइनस)\s/i;
  const spacedSign = /(?:^|(?:^|\s)(?:ne|ko|se|ने|को|से)\s+|[₹(]\s*)-\s+(?:rs\.?|₹)?\s*\d/i;
  const CORRECTION = /\b(nahi\s+nahi|nahin\s+nahin|no\s+no|matlab|sorry|oops|galat|i\s+mean|actually)\b/i;
  const words = tokenize(input.replace(/\u2019/g, "'")).filter((x) => x.kind === "word");
  const negated = words.some((x) => NEGATION.has(x.norm));
  const asked = /[?？]/.test(input) || QUESTION_STARTS.has(words[0]?.norm) || words.some(x => x.norm === "kya" || x.norm === "क्या");
  const numericText = normalizeDigits(input);
  const subunits = numbersIn(input).some(n =>
    /^(?:\s*)(?:paise|paisa|पैसे|पैसा)(?=\s|$|[.,।])/iu.test(input.slice(n.span[1])));
  const invalidFormat = subunits || /\d+\.\d{3,}|(?:^|[^0-9])\.\d|\d\.\d+\.\d/.test(numericText)
    || (numericText.match(/\d+(?:,\d+)+/g) ?? []).some(n => !/^\d{1,3}(?:(?:,\d{2})*,\d{3}|(?:,\d{3})+)$/.test(n))
    || det.entries.some(e => e.amount !== null && !Number.isSafeInteger(toPaise(e.amount)));
  const dated = /\b(?:kal|parso|parson|yesterday|tomorrow|last week)\b|(?:^|\s)(?:कल|परसों)(?=\s|$)/i.test(input);
  const early = dated && extraction.entries.some(e => e.amount !== null)
    ? { reason: "unsupported_date" as const, why: "the note names another day", question: "This ledger records entries for today. I can't backdate or schedule a payment. Please check the date before recording it." }
    : invalidFormat
    ? { reason: "invalid_amount" as const, why: "invalid units, decimals or grouping", question: "Check the amount in rupees. Use digits without commas and at most two decimal places." }
    : NEGATIVE.test(numericText) || spacedSign.test(numericText)
    ? { reason: "invalid_amount" as const, why: "a negative amount was found", question: "Amounts cannot be negative. To reduce what someone owes, record a payment (jama) with the positive amount, for example: \"Ramesh ne 500 jama kiye\"." }
    : CORRECTION.test(input)
      ? { reason: "self_correction" as const, why: "the note corrects itself", question: "This note seems to correct itself, so I will not guess which number is final. Please type the final version once, for example: \"Ramesh ne 60 ka saman liya\"." }
      : negated
        ? { reason: "negation" as const, why: "the note says something did not happen", question: "This note says something did not happen (a word like nahi or not). I will not record it. If it did happen, type it without the negative, for example: \"Ramesh ne 200 ka saman liya\"." }
        : asked
          ? { reason: "question" as const, why: "the note is a question, not an entry", question: "That looks like a question, so I did not record anything. To record it, state it as a fact, for example: \"Ramesh ne 200 ka saman liya\". To check a balance, ask: \"Ramesh ka kitna baaki hai?\"" }
          : null;
  if (early) {
    t0 = t();
    push(TOOLS.check, "warn", "Not safe to save: " + early.why, ["no entry was built from this note"], t0);
    t0 = t();
    push(TOOLS.propose, "warn", "Asked a clarifying question instead of guessing", [early.question], t0);
    return finish({ kind: "clarify", reason: early.reason, clauseIndex: 0, question: early.question, options: [], acceptsAmount: false, acceptsCustomer: false }, provider);
  }
  // Step 2: verify every model-extracted amount and name against exact spans of the input.
  t0 = t();
  let checks: EntryVerification[] = extraction.entries.map((e) => verifyEntry(input, e, ctx));
  const vDetails: string[] = [];
  let vStatus: StepStatus = "ok";
  if (provider !== "deterministic") {
    const bad = extraction.entries.some((e, i) => (e.amount !== null && !checks[i].amountOk) || (e.customer !== null && !checks[i].customerOk));
    // Ground each amount in its own clause. Individually plausible amounts
    // can still be swapped between customers or reverse a payment.
    const conflicts = extraction.entries.length !== det.entries.length || det.entries.some((d, i) => {
      const model = extraction.entries[i];
      return d.amount !== model.amount ||
        (d.direction && model.direction !== d.direction) ||
        (d.customer && norm(d.customer) !== norm(model.customer ?? ""));
    });
    if (bad || conflicts) {
      vStatus = "warn";
      checks.forEach((c) => vDetails.push(...c.notes.filter((n) => n.includes("NOT"))));
      vDetails.push("model output rejected: switched to the deterministic parser");
      attempts.push({ provider, status: "rejected", note: "unverified amount, customer or direction" });
      extraction = det;
      provider = "deterministic";
      checks = extraction.entries.map((e) => verifyEntry(input, e, ctx));
    } else {
      // A model must not resolve a direction the rule-based reading found unclear.
      extraction.entries.forEach((e) => {
        const twin = det.entries.find((d) => d.amount === e.amount && d.customer !== null && e.customer !== null && norm(d.customer) === norm(e.customer));
        if (twin && twin.direction === null && e.direction !== null) {
          vDetails.push("model guessed '" + e.direction + "' for " + e.customer + " but no direction word is present; asking instead");
          e.direction = null;
        }
        if (twin) {
          e.clauseText = twin.clauseText;
          e.clauseSpan = twin.clauseSpan;
          e.directionSpan = twin.directionSpan;
        }
      });
    }
  }
  // Two customers in one clause with one amount: the rule-based reading always decides, never a model.
  if (provider !== "deterministic" && det.entries.some((e) => e.otherCustomers?.length)) {
    vDetails.push("several customers named in one clause: switched to the deterministic parser to ask");
    attempts.push({ provider, status: "rejected", note: "several customers in one clause" });
    extraction = det;
    provider = "deterministic";
    checks = extraction.entries.map((e) => verifyEntry(input, e, ctx));
  }
  extraction.entries.forEach((e, i) => {
    if (checks[i].amountSpan) e.amountSpan = checks[i].amountSpan;
    if (checks[i].customerSpan) e.customerSpan = checks[i].customerSpan;
  });
  checks.forEach((c) => vDetails.push(...c.notes));
  // Owner answers to clarifying questions.
  const overridden = new Set<number>();
  for (const [k, o] of Object.entries(opts.overrides ?? {})) {
    const e = extraction.entries[Number(k)];
    if (!e) continue;
    if (o.direction) e.direction = o.direction;
    if (o.customer) {
      e.customer = o.customer;
      e.otherCustomers = undefined;
    }
    if (o.amount !== undefined && Number.isFinite(o.amount) && o.amount > 0) {
      e.amount = o.amount;
      overridden.add(Number(k));
    }
    vDetails.push("entry " + (Number(k) + 1) + ": owner clarified " + Object.keys(o).join(", "));
  }
  push(TOOLS.verify, vStatus, checks.every((c, i) => extraction.entries[i].amount === null || c.amountOk) ? "Every amount found in your words" : "Some amounts could not be verified", vDetails, t0);

  // Step 3: ledger lookup.
  t0 = t();
  const lookDetails: string[] = [];
  for (const e of extraction.entries) {
    const c = findCustomer(ledger, e.customer);
    if (!e.customer) lookDetails.push("entry " + (e.clauseIndex + 1) + ": no customer name");
    else if (!c) lookDetails.push(e.customer + ": new customer, balance " + formatINR(0));
    else {
      const recent = ledger.entries.filter((x) => x.customerId === c.id).slice(-3).map((x) => (x.direction === "udhaar" ? "+" : "-") + formatINR(x.amountPaise));
      lookDetails.push(c.name + ": balance " + formatINR(balanceOf(ledger, c.id)) + (recent.length ? ", recent " + recent.join(" ") : ""));
    }
  }
  push(TOOLS.lookup, "ok", extraction.entries.length + " customer lookup" + (extraction.entries.length === 1 ? "" : "s"), lookDetails, t0);

  // Step 4: self-check. Refuse to guess, then verify arithmetic and duplicates.
  t0 = t();
  const checkDetails: string[] = [];
  const needs = extraction.entries.findIndex((e) => !e.customer || e.amount === null || !e.direction || !!e.otherCustomers?.length);
  if (!extraction.entries.length || needs >= 0) {
    const e = extraction.entries[needs >= 0 ? needs : 0];
    let outcome: Outcome;
    if (!e) {
      outcome = { kind: "clarify", reason: "unparseable", clauseIndex: 0, question: "I could not find an entry in that. Try: \"Ramesh ne 200 ka saman liya\".", options: [], acceptsAmount: false, acceptsCustomer: false };
    } else if (e.otherCustomers?.length) {
      const names = [e.customer ?? "", ...e.otherCustomers].filter(Boolean);
      outcome = { kind: "clarify", reason: "multiple_customers", clauseIndex: e.clauseIndex, question: names.join(" and ") + " are named in one note with a single amount. Who is it for? To record both, send two separate notes.", options: names.map((n) => ({ label: n, override: { customer: n } })), acceptsAmount: false, acceptsCustomer: false };
    } else if (!e.customer) {
      outcome = { kind: "clarify", reason: "unknown_customer", clauseIndex: e.clauseIndex, question: "Which customer is \"" + e.clauseText + "\" for?", options: ledger.customers.slice(0, 6).map((c) => ({ label: c.name, override: { customer: c.name } })), acceptsAmount: false, acceptsCustomer: true };
    } else if (e.amount === null && e.amountCandidates.length > 1) {
      outcome = { kind: "clarify", reason: "ambiguous_amount", clauseIndex: e.clauseIndex, question: "I see more than one number for " + e.customer + ". Which is the amount?", options: e.amountCandidates.map((a) => ({ label: formatINR(toPaise(a)), override: { amount: a } })), acceptsAmount: true, acceptsCustomer: false };
    } else if (e.amount === null) {
      outcome = { kind: "clarify", reason: "missing_amount", clauseIndex: e.clauseIndex, question: "How much was it for " + e.customer + "? I will not guess an amount.", options: [], acceptsAmount: true, acceptsCustomer: false };
    } else {
      const amt = formatINR(toPaise(e.amount));
      outcome = { kind: "clarify", reason: "ambiguous_direction", clauseIndex: e.clauseIndex, question: "Is " + amt + " for " + e.customer + " new credit (udhaar) or payment received (jama)?", options: [{ label: "Udhaar: " + e.customer + " took " + amt, override: { direction: "udhaar" } }, { label: "Jama: " + e.customer + " paid " + amt, override: { direction: "payment" } }], acceptsAmount: false, acceptsCustomer: false };
    }
    checkDetails.push("ambiguity found: " + (outcome.kind === "clarify" ? outcome.reason : "") + (e ? " in \"" + e.clauseText + "\"" : ""));
    push(TOOLS.check, "warn", "Not safe to save yet: one detail is missing or unclear", checkDetails, t0);
    t0 = t();
    push(TOOLS.propose, "warn", "Asked a clarifying question instead of guessing", [outcome.kind === "clarify" ? outcome.question : ""], t0);
    return finish(outcome, provider);
  }

  const running = new Map<string, number>();
  const proposals: Proposal[] = extraction.entries.map((e, i) => {
    const c = findCustomer(ledger, e.customer);
    const key = c ? c.id : "new:" + norm(e.customer!);
    const before = running.has(key) ? running.get(key)! : c ? balanceOf(ledger, c.id) : 0;
    const amountPaise = toPaise(e.amount!);
    const dir = e.direction!;
    const after = before + (dir === "udhaar" ? amountPaise : -amountPaise);
    running.set(key, after);
    const warnings: ProposalWarning[] = [];
    let requiresOverride = false;
    if (!c) warnings.push({ kind: "new_customer", message: e.customer + " is new and will be added to your ledger" });
    const dupLedger = c ? recentDuplicates(ledger, c.id, dir, amountPaise, now) : [];
    const dupBatch = extraction.entries.slice(0, i).some((o) => o.customer && (c ? findCustomer(ledger, o.customer)?.id === c.id : norm(o.customer) === norm(e.customer!)) && o.direction === dir && o.amount === e.amount);
    if (dupLedger.length || dupBatch) {
      requiresOverride = true;
      warnings.push({ kind: "duplicate", message: dupLedger.length ? "Same " + dirLabel(dir) + " of " + formatINR(amountPaise) + " for " + e.customer + " was saved less than 5 minutes ago" : "This exact entry appears twice in your note" });
    }
    if (dir === "payment" && after < 0) warnings.push({ kind: "advance", message: "Payment is more than the balance: " + e.customer + " will have " + formatINR(-after) + " advance" });
    if (amountPaise > LARGE_AMOUNT_PAISE) warnings.push({ kind: "large", message: "Unusually large amount, please double-check" });
    const amountOk = checks[i] ? checks[i].amountOk : false;
    const customerOk = checks[i] ? checks[i].customerOk : false;
    const verified = amountOk && customerOk && !overridden.has(i);
    return {
      id: idGen("prop"),
      clauseIndex: e.clauseIndex,
      sourceText: e.clauseText,
      sourceSpan: e.clauseSpan,
      customerName: c ? c.name : e.customer!,
      customerId: c ? c.id : null,
      isNewCustomer: !c,
      direction: dir,
      amountPaise,
      item: e.item,
      quantity: e.quantity,
      unit: e.unit,
      spans: { amount: e.amountSpan, customer: e.customerSpan, direction: e.directionSpan },
      verified,
      verificationNote: overridden.has(i) ? "Amount entered by you" : verified ? (e.rate !== undefined ? "Amount verified: " + e.quantity + " x " + formatINR(toPaise(e.rate)) : "Amount verified in input") : "Not verified, please check",
      balanceBeforePaise: before,
      balanceAfterPaise: after,
      warnings,
      requiresOverride,
    };
  });
  // Independent arithmetic check: actually apply to a copy and compare every balance.
  const sim = applyProposals(ledger, proposals, now, (p) => "sim_" + p + "_" + Math.random().toString(36).slice(2, 8));
  let arithmeticOk = true;
  const lastAfter = new Map<string, number>();
  proposals.forEach((p) => lastAfter.set(norm(p.customerName), p.balanceAfterPaise));
  for (const [name, after] of lastAfter) {
    const c = findCustomer(sim, name);
    const real = c ? balanceOf(sim, c.id) : NaN;
    const ok = real === after;
    if (!ok) arithmeticOk = false;
    checkDetails.push(name + ": expected " + formatINR(after) + ", recomputed " + formatINR(real) + (ok ? " (OK)" : " (MISMATCH)"));
  }
  proposals.forEach((p) => {
    checkDetails.push(p.customerName + ": " + formatINR(p.balanceBeforePaise) + (p.direction === "udhaar" ? " + " : " - ") + formatINR(p.amountPaise) + " = " + formatINR(p.balanceAfterPaise));
    p.warnings.forEach((w) => checkDetails.push("warning: " + w.message));
  });
  const warnCount = proposals.reduce((s, p) => s + p.warnings.filter((w) => w.kind !== "new_customer").length, 0);
  push(TOOLS.check, !arithmeticOk ? "fail" : warnCount ? "warn" : "ok", !arithmeticOk ? "Arithmetic mismatch: blocked" : warnCount ? "Arithmetic OK, " + warnCount + " warning" + (warnCount === 1 ? "" : "s") + " to review" : "Arithmetic OK, no duplicates", checkDetails, t0);
  if (!arithmeticOk) throw new Error("Arithmetic self-check failed");

  t0 = t();
  push(TOOLS.propose, "ok", proposals.length + " entr" + (proposals.length === 1 ? "y" : "ies") + " waiting for your Confirm", proposals.map((p) => p.customerName + ": " + dirLabel(p.direction) + " " + formatINR(p.amountPaise)), t0);
  return finish({ kind: "confirm", proposals }, provider);
}

/** Re-run checks after the owner edits a proposal on the confirm card. */
export function recheckProposals(ledger: Ledger, proposals: Proposal[], now: Date = new Date()): Proposal[] {
  const running = new Map<string, number>();
  return proposals.map((p, i) => {
    const c = findCustomer(ledger, p.customerName);
    const key = c ? c.id : "new:" + norm(p.customerName);
    const before = running.has(key) ? running.get(key)! : c ? balanceOf(ledger, c.id) : 0;
    const after = before + (p.direction === "udhaar" ? p.amountPaise : -p.amountPaise);
    running.set(key, after);
    const warnings = p.warnings.filter((w) => w.kind === "edited");
    let requiresOverride = false;
    if (!c) warnings.push({ kind: "new_customer", message: p.customerName + " is new and will be added to your ledger" });
    const dupBatch = proposals.slice(0, i).some((o) => (c ? findCustomer(ledger, o.customerName)?.id === c.id : norm(o.customerName) === norm(p.customerName)) && o.direction === p.direction && o.amountPaise === p.amountPaise);
    if ((c && recentDuplicates(ledger, c.id, p.direction, p.amountPaise, now).length) || dupBatch) {
      requiresOverride = true;
      warnings.push({ kind: "duplicate", message: "Possible duplicate of a recent entry" });
    }
    if (p.direction === "payment" && after < 0) warnings.push({ kind: "advance", message: p.customerName + " will have " + formatINR(-after) + " advance" });
    if (p.amountPaise > LARGE_AMOUNT_PAISE) warnings.push({ kind: "large", message: "Unusually large amount, please double-check" });
    return { ...p, customerId: c ? c.id : null, isNewCustomer: !c, customerName: c ? c.name : p.customerName, balanceBeforePaise: before, balanceAfterPaise: after, warnings, requiresOverride };
  });
}
