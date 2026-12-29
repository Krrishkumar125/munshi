import { audit, keyName, sampleHindi, type Account, type Book } from "./book.js";

export const groups = ["all", "due", "advance", "settled"] as const;
export type BalanceGroup = (typeof groups)[number];

function groupFor(balance: number): Exclude<BalanceGroup, "all"> {
  if (balance === 0) return "settled";
  return balance > 0 ? "due" : "advance";
}

// A search may narrow the list but must never select a customer for a write.
// Keep private labels out of reports, speech, the URL and stored search history.
export function directory(book: Book) {
  const totals = audit(book);
  const rows = book.accounts.map((a, index) => {
    const b = totals.accounts[index].balance;
    const aliases = [a.name, a.label].map((part) => [keyName(part), keyName(sampleHindi(book, part))]);
    return { a, b, group: groupFor(b), aliases };
  });
  return { totals, rows };
}

export function findRows(rows: ReturnType<typeof directory>["rows"], search: string, group: BalanceGroup) {
  const words = keyName(search).split(" ").filter(Boolean);
  const counts = { all: 0, due: 0, advance: 0, settled: 0 };
  const visible: { a: Account; b: number }[] = [];
  for (const row of rows) {
    if (!words.every((word) => row.aliases.some((part) => part.some((s) => s.includes(word))))) continue;
    counts.all++;
    counts[row.group]++;
    if (group === "all" || row.group === group) visible.push(row);
  }
  return { counts, visible };
}
