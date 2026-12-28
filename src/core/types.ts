export type Direction = "udhaar" | "payment";
export type Lang = "en" | "hinglish" | "hi";
export type Intent = "record" | "balance" | "reminder" | "export" | "unknown";
export type Span = [number, number];

export interface Customer {
  id: string;
  name: string;
  aliases: string[];
  createdAt: string;
}

export interface Entry {
  id: string;
  customerId: string;
  direction: Direction;
  /** Integer paise. All money math is done in integers. */
  amountPaise: number;
  item?: string;
  quantity?: number;
  unit?: string;
  note: string;
  createdAt: string;
}

export interface RunSummary {
  id: string;
  at: string;
  input: string;
  outcome: string;
  provider: string;
}

export interface Ledger {
  version: 1;
  shopName: string;
  language: Lang;
  customers: Customer[];
  entries: Entry[];
  runs: RunSummary[];
}

export interface ExtractedEntry {
  clauseIndex: number;
  clauseText: string;
  clauseSpan: Span;
  customer: string | null;
  customerSpan?: Span;
  direction: Direction | null;
  directionWord?: string;
  directionSpan?: Span;
  /** Rupees, may be fractional before conversion to paise. */
  amount: number | null;
  amountSpan?: Span;
  amountCandidates: number[];
  /** When a per-unit rate was found, e.g. "2 kilo ... 60 rupaye kilo". */
  rate?: number;
  item?: string;
  quantity?: number;
  unit?: string;
  /** Other customers named in the same clause. A clause with two names and one amount is never guessed. */
  otherCustomers?: string[];
}

export interface Extraction {
  intent: Intent;
  entries: ExtractedEntry[];
  queryCustomer: string | null;
  queryCustomerSpan?: Span;
  queryAll: boolean;
}

export type StepStatus = "ok" | "warn" | "fail" | "skipped";

export interface TraceStep {
  tool: string;
  why: string;
  status: StepStatus;
  summary: string;
  details: string[];
  durationMs: number;
}

export interface PlanStep {
  tool: string;
  why: string;
}

export type WarningKind = "duplicate" | "advance" | "large" | "new_customer" | "edited";

export interface ProposalWarning {
  kind: WarningKind;
  message: string;
}

export interface Proposal {
  id: string;
  clauseIndex: number;
  sourceText: string;
  sourceSpan: Span;
  customerName: string;
  customerId: string | null;
  isNewCustomer: boolean;
  direction: Direction;
  amountPaise: number;
  item?: string;
  quantity?: number;
  unit?: string;
  spans: { amount?: Span; customer?: Span; direction?: Span };
  verified: boolean;
  verificationNote: string;
  balanceBeforePaise: number;
  balanceAfterPaise: number;
  warnings: ProposalWarning[];
  /** True when the owner must explicitly choose "Save anyway" (possible duplicate). */
  requiresOverride: boolean;
}

export type ClarifyReason = "ambiguous_direction" | "missing_amount" | "unknown_customer" | "ambiguous_amount" | "unparseable" | "multiple_customers" | "invalid_amount" | "self_correction" | "negation" | "question" | "unsupported_date" | "goods_return" | "unconfirmed_payment" | "prior_balance";

export interface ClarifyOption {
  label: string;
  override: EntryOverride;
}

export interface EntryOverride {
  direction?: Direction;
  amount?: number;
  customer?: string;
}

export interface CustomerBalance {
  customerId: string;
  name: string;
  balancePaise: number;
  lastEntryAt: string | null;
}

export interface ReminderDraft {
  customerName: string;
  balancePaise: number;
  texts: Record<Lang, string>;
}

export type Outcome =
  | { kind: "confirm"; proposals: Proposal[] }
  | { kind: "clarify"; reason: ClarifyReason; clauseIndex: number; question: string; options: ClarifyOption[]; acceptsAmount: boolean; acceptsCustomer: boolean }
  | { kind: "answer"; text: string; balances: CustomerBalance[] }
  | { kind: "reminder"; drafts: ReminderDraft[]; note: string }
  | { kind: "export"; csv: string; json: string; note: string };

export interface ProviderAttempt {
  provider: string;
  status: "ok" | "failed" | "skipped" | "rejected";
  note: string;
}

export interface AgentRun {
  id: string;
  input: string;
  at: string;
  plan: PlanStep[];
  steps: TraceStep[];
  outcome: Outcome;
  provider: string;
  providerAttempts: ProviderAttempt[];
}
