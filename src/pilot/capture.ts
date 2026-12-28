import { emptyLedger } from "../core/ledger.js";
import { runAgent } from "../core/agent.js";
import { parseAmount } from "../core/accounts.js";
import { tokenize } from "../core/numbers.js";
import { keyName, sampleHindi, type Book } from "./book.js";
import type { ClarifyReason, Direction } from "../core/types.js";

export type Capture =
  | { error: ClarifyReason | "separate" }
  | { kind: "balance"; ids: string[] }
  | {
      ids: string[];
      kind: Direction;
      value: string;
    };

// Only spelling variants enter the deterministic parser. No historical notes,
// money, cloud configuration, new customer creation or automatic posting.
export async function capture(book: Book, input: string): Promise<Capture> {
  if (!input.trim() || input.length > 240) return { error: "unparseable" };
  const variants = new Map<string, Set<string>>();
  for (const a of book.accounts) {
    const names = [a.name, sampleHindi(book, a.name)];
    const labels = ["", a.label, sampleHindi(book, a.label)];
    for (const name of names)
      for (const label of labels) {
        const spelling = keyName(name + " " + label);
        const ids = variants.get(spelling) ?? new Set<string>();
        ids.add(a.id);
        variants.set(spelling, ids);
      }
  }
  const ledger = emptyLedger();
  const candidates = [...variants];
  ledger.customers = candidates.map(([name], i) => ({
    id: String(i),
    name,
    aliases: [],
    createdAt: "2000-01-01T00:00:00Z",
  }));
  const { outcome } = await runAgent(input, ledger);
  if (outcome.kind === "clarify") return { error: outcome.reason };
  function resolve(id: string) {
    const match = candidates[Number(id)];
    if (!match) return [];
    const ids = book.accounts.filter((a) => a.active && match[1].has(a.id)).map((a) => a.id);
    return ids.length === match[1].size ? ids : [];
  }
  if (outcome.kind === "answer") {
    // The temporary ledger contains spelling variants and no money. Only
    // take an explicitly named ID from it, never a total or a numerical answer.
    if (outcome.balances.length !== 1) return { error: "unknown_customer" };
    const { customerId, name } = outcome.balances[0];
    const phrase =
      " " +
      tokenize(input)
        .map((token) => token.norm)
        .join(" ") +
      " ";
    const ids = resolve(customerId);
    if (!ids.length || !phrase.includes(" " + name + " ")) return { error: "unknown_customer" };
    return { kind: "balance", ids };
  }
  if (outcome.kind !== "confirm" || outcome.proposals.length !== 1) return { error: "separate" };
  const [item] = outcome.proposals;
  if (!item.verified || item.isNewCustomer || !item.customerId) return { error: "unknown_customer" };
  const ids = resolve(item.customerId);
  if (!ids.length) return { error: "unknown_customer" };
  const value = (item.amountPaise / 100).toFixed(2).replace(/\.00$/, "");
  if (parseAmount(value) !== item.amountPaise) return { error: "invalid_amount" };
  return { ids, kind: item.direction, value };
}
