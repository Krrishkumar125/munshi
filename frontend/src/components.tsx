import { useEffect, useState, type ReactNode } from "react";
import { formatINR, type AgentRun, type ClarifyOption, type Direction, type EntryOverride, type Lang, type Outcome, type Proposal, type ReminderDraft, type Span } from "../../src/core/index.js";
import type { Strings } from "./i18n";

export function Highlight({ text, offset, marks }: { text: string; offset: number; marks: { span?: Span; cls: string; title: string }[] }) {
  const ms = marks
    .filter((m): m is { span: Span; cls: string; title: string } => !!m.span)
    .map((m) => ({ ...m, s: Math.max(0, m.span[0] - offset), e: Math.min(text.length, m.span[1] - offset) }))
    .filter((m) => m.e > m.s)
    .sort((a, b) => a.s - b.s);
  const parts: ReactNode[] = [];
  let pos = 0;
  ms.forEach((m, i) => {
    if (m.s < pos) return;
    if (m.s > pos) parts.push(text.slice(pos, m.s));
    parts.push(<mark key={i} className={m.cls} title={m.title}>{text.slice(m.s, m.e)}</mark>);
    pos = m.e;
  });
  if (pos < text.length) parts.push(text.slice(pos));
  return <span className="source">{parts}</span>;
}

const ICON: Record<string, string> = { ok: "OK", warn: "!", fail: "X", skipped: "-" };

export function PlanAndTrace({ run, reveal, t }: { run: AgentRun; reveal: number; t: Strings }) {
  return (
    <div className="grid2">
      <section className="card">
        <h3>{t.plan}</h3>
        <ol className="plan">
          {run.plan.map((p, i) => (
            <li key={p.tool} className={i < reveal ? "done" : i === reveal ? "active" : ""}>
              <code>{p.tool}</code>
              <span className="why">{p.why}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="card">
        <h3>{t.trace}</h3>
        <div className="providers">
          {run.providerAttempts.map((a, i) => (
            <span key={i} className={"pill " + a.status} title={a.note}>
              {a.provider}: {a.status}
            </span>
          ))}
        </div>
        <ol className="trace">
          {run.steps.slice(0, reveal).map((s, i) => (
            <li key={i} className={"step " + s.status}>
              <div className="stephead">
                <span className={"badge " + s.status}>{ICON[s.status]}</span>
                <code>{s.tool}</code>
                <span className="ms">{s.durationMs} ms</span>
              </div>
              <div className="summary">{s.summary}</div>
              {s.details.length > 0 && (
                <details>
                  <summary>why and details</summary>
                  <p className="why">{s.why}</p>
                  <ul>{s.details.map((d, j) => <li key={j}>{d}</li>)}</ul>
                </details>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export function ConfirmCard({ p, input, t, onSave, onCancel, onEdit }: { p: Proposal; input: string; t: Strings; onSave: () => void; onCancel: () => void; onEdit: (next: Proposal) => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(p.customerName);
  const [dir, setDir] = useState<Direction>(p.direction);
  const [amount, setAmount] = useState(String(p.amountPaise / 100));
  const [ack, setAck] = useState(false);
  useEffect(() => {
    setName(p.customerName);
    setDir(p.direction);
    setAmount(String(p.amountPaise / 100));
  }, [p]);
  const amt = Number(amount);
  const valid = name.trim().length > 0 && Number.isFinite(amt) && amt > 0 && amt < 10000000;
  const offset = p.sourceSpan[0];
  const text = input.slice(p.sourceSpan[0], p.sourceSpan[1]) || p.sourceText;
  return (
    <div className={"confirm " + p.direction}>
      <div className="confirmhead">
        <span className={"dir " + p.direction}>{p.direction === "udhaar" ? "UDHAAR (credit)" : "JAMA (payment)"}</span>
        <strong className="amount">{formatINR(p.amountPaise)}</strong>
      </div>
      <div className="who">
        {p.customerName} {p.isNewCustomer && <span className="pill new">new customer</span>}
        {p.item && <span className="item"> | {p.quantity !== undefined ? p.quantity + " " + (p.unit ?? "") + " " : ""}{p.item}</span>}
      </div>
      <p className="quote">
        "<Highlight text={text} offset={offset} marks={[{ span: p.spans.amount, cls: "m-amount", title: "amount" }, { span: p.spans.customer, cls: "m-customer", title: "customer" }, { span: p.spans.direction, cls: "m-direction", title: "direction word" }]} />"
      </p>
      <div className={"verify " + (p.verified ? "ok" : "no")}>{p.verified ? "\u2714 " : "\u26A0 "}{p.verificationNote}</div>
      <div className="balance">
        Balance: {formatINR(p.balanceBeforePaise)} <span className="arrow">→</span> <strong>{formatINR(p.balanceAfterPaise)}</strong>
      </div>
      {p.warnings.filter((w) => w.kind !== "new_customer").map((w, i) => (
        <div key={i} className={"warning " + w.kind}>⚠ {w.message}</div>
      ))}
      {editing ? (
        <div className="editor">
          <label>Customer <input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label>Type
            <select value={dir} onChange={(e) => setDir(e.target.value as Direction)}>
              <option value="udhaar">Udhaar (credit)</option>
              <option value="payment">Jama (payment)</option>
            </select>
          </label>
          <label>Amount (₹) <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
          <div className="row">
            <button className="primary" disabled={!valid} onClick={() => { onEdit({ ...p, customerName: name.trim(), direction: dir, amountPaise: Math.round(amt * 100) }); setEditing(false); }}>Apply edit</button>
            <button onClick={() => setEditing(false)}>{t.cancel}</button>
          </div>
        </div>
      ) : (
        <div className="row">
          {p.requiresOverride && (
            <label className="ack"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I checked, this is not a duplicate</label>
          )}
          <button className="primary" disabled={p.requiresOverride && !ack} onClick={onSave}>{p.requiresOverride ? t.saveAnyway : t.confirmSave}</button>
          <button onClick={() => setEditing(true)}>{t.edit}</button>
          <button className="ghost" onClick={onCancel}>{t.cancel}</button>
        </div>
      )}
    </div>
  );
}

export function ClarifyCard({ outcome, onAnswer }: { outcome: Extract<Outcome, { kind: "clarify" }>; onAnswer: (o: EntryOverride) => void }) {
  const [amount, setAmount] = useState("");
  const [customer, setCustomer] = useState("");
  const amt = Number(amount);
  return (
    <div className="clarify">
      <div className="qhead">Munshi needs one answer before saving anything</div>
      <p className="question">{outcome.question}</p>
      <div className="row wrap">
        {outcome.options.map((o: ClarifyOption, i) => (
          <button key={i} className="primary" onClick={() => onAnswer(o.override)}>{o.label}</button>
        ))}
      </div>
      {outcome.acceptsAmount && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (amt > 0) onAnswer({ amount: amt }); }}>
          <input inputMode="decimal" placeholder="Amount in ₹" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount in rupees" />
          <button className="primary" disabled={!(amt > 0 && amt < 10000000)}>Use this amount</button>
        </form>
      )}
      {outcome.acceptsCustomer && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (customer.trim()) onAnswer({ customer: customer.trim() }); }}>
          <input placeholder="Customer name" value={customer} onChange={(e) => setCustomer(e.target.value)} aria-label="Customer name" />
          <button className="primary" disabled={!customer.trim()}>Use this name</button>
        </form>
      )}
    </div>
  );
}

export function CopyButton({ text, t }: { text: string; t: Strings }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return <button className="primary" onClick={copy}>{done ? t.copied : t.copy}</button>;
}

const LANG_LABEL: Record<Lang, string> = { en: "English", hinglish: "Hinglish", hi: "\u0939\u093F\u0928\u094D\u0926\u0940" };

export function ReminderList({ drafts, lang, setLang, t }: { drafts: ReminderDraft[]; lang: Lang; setLang: (l: Lang) => void; t: Strings }) {
  return (
    <div className="reminders">
      <div className="row">
        {(Object.keys(LANG_LABEL) as Lang[]).map((l) => (
          <button key={l} className={l === lang ? "tab active" : "tab"} onClick={() => setLang(l)}>{LANG_LABEL[l]}</button>
        ))}
      </div>
      {drafts.map((d) => (
        <div key={d.customerName} className="reminder">
          <div className="who">{d.customerName} <span className="amount small">{formatINR(d.balancePaise)}</span></div>
          <p className="draft" lang={lang === "hi" ? "hi" : "en"}>{d.texts[lang]}</p>
          <div className="row">
            <CopyButton text={d.texts[lang]} t={t} />
            <span className="muted">Draft only. You send it yourself.</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Modal({ title, children, confirmLabel, danger, onConfirm, onClose }: { title: string; children: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <div>{children}</div>
        <div className="row end">
          <button onClick={onClose}>Cancel</button>
          <button className={danger ? "danger" : "primary"} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
