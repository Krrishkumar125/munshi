import { useEffect, useMemo, useState } from "react";
import {
  addAlias, applyProposals, deleteCustomer, deleteEntry, draftReminder, formatINR,
  norm, parseAmount, paymentProposal, statement, toCSV, type Ledger, type CustomerBalance, type Lang,
} from "../../src/core/index.js";
import { ReminderList } from "./components";
import { download } from "./storage";
import { STRINGS } from "./i18n";

export type Decision = { title: string; body: string; confirmLabel: string; danger?: boolean; action: () => void };
type Props = {
  ledger: Ledger;
  accounts: CustomerBalance[];
  open: string | null;
  select: (key: string | null) => void;
  commit: (next: Ledger) => boolean;
  ask: (decision: Decision) => void;
  notify: (message: string) => void;
  lang: Lang;
  setLang: (lang: Lang) => void;
};
const date = (s: string) => new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export function Accounts(props: Props) {
  const { ledger, accounts, open, select } = props;
  const t = STRINGS[ledger.language];
  const hi = ledger.language === "hi";
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [oldest, setOldest] = useState(false);
  const customers = useMemo(() => new Map(ledger.customers.map(c => [c.id, c])), [ledger]);
  const matches = accounts.filter(b => {
    const names = [b.name, ...customers.get(b.customerId)!.aliases];
    return names.some(n => norm(n).includes(norm(search.trim()))) &&
      (filter === "all" || (filter === "due" ? b.balancePaise > 0 : filter === "advance" ? b.balancePaise < 0 : b.balancePaise === 0));
  });
  if (oldest) matches.sort((a,b) => Date.parse(a.lastEntryAt ?? "1970-01-01") - Date.parse(b.lastEntryAt ?? "1970-01-01"));
  return <section className="card accounts">
    <div className="split"><h2>{t.customers} · {matches.length}</h2>
      <select aria-label="Customer order" value={oldest ? "old" : "balance"} onChange={e => setOldest(e.target.value === "old")}>
        <option value="balance">{hi ? "सर्वाधिक बकाया" : "Highest balance"}</option>
        <option value="old">{hi ? "पुराने लेनदेन पहले" : "Oldest activity"}</option>
      </select>
    </div>
    <div className="filters">
      <input type="search" aria-label="Find customer" placeholder={hi ? "नाम या उपनाम खोजें" : "Search name or nickname"} value={search} onChange={e => setSearch(e.target.value)}/>
      <select aria-label="Balance filter" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="all">{hi ? "सभी खाते" : "All accounts"}</option>
        <option value="due">{hi ? "बकाया" : "To collect"}</option>
        <option value="advance">{hi ? "अग्रिम" : "Advances"}</option>
        <option value="settled">{hi ? "चुकता" : "Settled"}</option>
      </select>
    </div>
    {!matches.length && <p>{accounts.length ? hi ? "कोई खाता नहीं मिला" : "No matching customers" : t.empty}</p>}
    <ul className="customers">
      {matches.map(b => <li key={b.customerId} className={"customer " + (b.customerId === open ? "current" : "")}>
        <button className="custrow" aria-expanded={open === b.customerId} onClick={() => select(open === b.customerId ? null : b.customerId)}>
          <span className="avatar">{b.name[0]}</span>
          <span className="cname">{b.name}<small>{b.lastEntryAt && date(b.lastEntryAt)}</small></span>
          <strong className={b.balancePaise > 0 ? "owe" : b.balancePaise < 0 ? "adv" : "muted"}>
            {b.balancePaise < 0 && (hi ? "अग्रिम " : "Advance ")}{formatINR(Math.abs(b.balancePaise))}
          </strong>
          <span aria-hidden="true">{open === b.customerId ? "−" : "+"}</span>
        </button>
        {open === b.customerId && <Account {...props} balance={b}/>}
      </li>)}
    </ul>
  </section>;
}

function Account({ balance: b, ledger, commit, ask, notify, select, lang, setLang }: Props & { balance: CustomerBalance }) {
  const t = STRINGS[ledger.language];
  const hi = ledger.language === "hi";
  const customer = ledger.customers.find(c => c.id === b.customerId)!;
  const own = statement(ledger, b.customerId);
  useEffect(() => {
    document.querySelector(".customer.current")?.scrollIntoView({ block: "start" });
  }, [b.customerId]);
  const [amount, setAmount] = useState("");
  const [draft, setDraft] = useState(false);
  const paise = parseAmount(amount);
  const valid = paise !== null && paise <= b.balancePaise;
  const confirmPayment = () => {
    const payment = paymentProposal(ledger, b.customerId, amount, new Date());
    const warning = payment.requiresOverride ? (hi ? "पिछले 5 मिनट में ऐसी ही जमा दर्ज हुई है। फिर भी दर्ज करें?" : "A matching payment was recorded within five minutes. Confirm only if this is a separate payment.") : "";
    ask({
      title: (hi ? "जमा की पुष्टि करें · " : "Confirm payment · ") + b.name,
      body: formatINR(payment.amountPaise) + (hi ? " जमा। बकाया " : " received. Balance ") + formatINR(b.balancePaise) + " → " + formatINR(payment.balanceAfterPaise) + ". " + warning,
      confirmLabel: payment.requiresOverride ? t.saveAnyway : t.confirmSave,
      danger: payment.requiresOverride,
      action: () => {
        if (commit(applyProposals(ledger, [payment], new Date()))) {
          setAmount("");
          setDraft(false);
          notify(t.saved + " · " + b.name + " · " + formatINR(payment.amountPaise));
        }
      },
    });
  };
  return <div className="history">
    {b.balancePaise > 0 && <div className="paymentBox">
      <strong>{hi ? "जमा दर्ज करें" : "Record a payment"}</strong>
      <form className="row wrap" onSubmit={e => { e.preventDefault(); if (valid) confirmPayment(); }}>
        <input inputMode="decimal" aria-label="Payment in rupees" placeholder="₹ 0.00" value={amount} onChange={e => setAmount(e.target.value)}/>
        <button type="button" onClick={() => setAmount((b.balancePaise / 100).toFixed(2))}>{hi ? "पूरा बकाया" : "Full amount"}</button>
        <button className="primary" disabled={!valid}>{hi ? "जाँचें" : "Review payment"}</button>
      </form>
      {amount && <p className="muted">{valid ? (hi ? "शेष बकाया " : "Remaining ") + formatINR(b.balancePaise - paise!) : (hi ? "बकाया तक की राशि दर्ज करें" : "Enter a positive amount up to the balance with at most two decimal places.")}</p>}
      <button className="link" onClick={() => setDraft(!draft)} aria-expanded={draft}>{t.reminder} · {b.name}</button>
      {draft && <ReminderList drafts={[draftReminder(b.name, b.balancePaise, ledger.shopName, b.lastEntryAt)]} lang={lang} setLang={setLang} t={t}/>}
    </div>}
    <div className="statement">
      <h3>{ledger.shopName} · {b.name}</h3>
      <div className="row wrap noPrint">
        <button onClick={() => window.print()}>{hi ? "स्टेटमेंट प्रिंट करें" : "Print statement"}</button>
        <button onClick={() => download("munshi-account.csv", toCSV({ ...ledger, customers: [customer], entries: own.map(({entry}) => ({ ...entry, note: "" })) }), "text/csv")}>{t.exportCsv}</button>
      </div>
      <div className="tablewrap">
        <table><thead><tr><th>{hi ? "दिनांक" : "Date"}</th><th>{hi ? "प्रकार" : "Type"}</th><th className="num">{hi ? "राशि" : "Amount"}</th><th className="num">{hi ? "शेष" : "Balance"}</th></tr></thead>
        <tbody>{own.map(({entry: e, balance}) => <tr key={e.id}>
          <td>{date(e.createdAt)}<details className="noPrint"><summary>{hi ? "विवरण" : "Details"}</summary><p>{e.note}</p>
            <button className="danger small" onClick={() => ask({
              title: "Delete this entry?", body: e.direction + " " + formatINR(e.amountPaise) + " · " + b.name + ". This cannot be undone.",
              confirmLabel: t.delete, danger: true, action: () => commit(deleteEntry(ledger, e.id)),
            })}>{t.delete}</button></details></td>
          <td className={e.direction}>{e.direction === "udhaar" ? hi ? "उधार" : "Udhaar" : hi ? "जमा" : "Jama"}</td>
          <td className="num">{formatINR(e.amountPaise)}</td><td className="num">{formatINR(balance)}</td>
        </tr>)}</tbody></table>
      </div>
      <p><strong>{b.balancePaise < 0 ? hi ? "अग्रिम " : "Advance " : hi ? "बकाया " : "Balance due "}{formatINR(Math.abs(b.balancePaise))}</strong></p>
    </div>
    <details className="noPrint"><summary>{hi ? "उपनाम और खाता सेटिंग" : "Nicknames and account settings"}</summary>
      <p>{customer.aliases.join(", ")}</p>
      <form className="row wrap" onSubmit={e => {
        e.preventDefault();
        const f = e.currentTarget.elements.namedItem("alias") as HTMLInputElement;
        try { if (commit(addAlias(ledger, customer.id, f.value))) f.value = ""; }
        catch (error) { notify((error as Error).message); }
      }}>
        <input name="alias" aria-label="Add alias" placeholder="Nickname" required maxLength={60}/>
        <button>Add alias</button>
      </form>
      <button className="danger" onClick={() => ask({ title: "Delete " + b.name + "?", body: "Permanently delete all " + own.length + " entries and the balance of " + formatINR(b.balancePaise) + ".", confirmLabel: t.delete, danger: true,
        action: () => { if (commit(deleteCustomer(ledger, b.customerId))) select(null); } })}>{t.delete} {b.name}</button>
    </details>
  </div>;
}
