import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addAlias, applyProposals, balances, clearLedger, deleteCustomer, deleteEntry, demoLedger, draftReminder, formatINR, parseLedger,
  recheckProposals, recordRun, runEval, toCSV, toStatementJSON, totalOutstanding, TRY_SENTENCES,
  type AgentRun, type EntryOverride, type EvalReport, type Lang, type Ledger, type Proposal, type ReminderDraft,
} from "../../src/core/index.js";
import { runClientAgent, checkHealth } from "./agentClient";
import { AiTab } from "./AiTab";
import { ClarifyCard, ConfirmCard, CopyButton, Modal, PlanAndTrace, ReminderList } from "./components";
import { STRINGS } from "./i18n";
import { listen, speechSupported } from "./speech";
import { download, forgetEverything, loadLedger, loadSettings, saveLedger, saveSettings, type Settings } from "./storage";

type Tab = "agent" | "ledger" | "eval" | "ai" | "settings";
type ModalState = { title: string; body: string; confirmLabel: string; danger?: boolean; action: () => void } | null;

const STEP_MS = 260;

export default function App() {
  const firstVisit = useRef(false);
  const [ledger, setLedger] = useState<Ledger>(() => {
    const stored = loadLedger();
    if (stored) return stored;
    firstVisit.current = true;
    return demoLedger();
  });
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [tab, setTab] = useState<Tab>("agent");
  const [input, setInput] = useState("");
  const [run, setRun] = useState<AgentRun | null>(null);
  const [reveal, setReveal] = useState(0);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [overrides, setOverrides] = useState<Record<number, EntryOverride>>({});
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string>(firstVisit.current ? "Demo shop loaded with fictional customers. Clear the ledger in the Ledger tab to start fresh." : "");
  const [modal, setModal] = useState<ModalState>(null);
  const [listening, setListening] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState("");
  const [reminderLang, setReminderLang] = useState<Lang>(settings.reminderLang);
  const [ledgerReminder, setLedgerReminder] = useState<ReminderDraft[] | null>(null);
  const [openCustomer, setOpenCustomer] = useState<string | null>(null);
  const [evalReport, setEvalReport] = useState<EvalReport | null>(null);
  const [evalSource, setEvalSource] = useState("");
  const [health, setHealth] = useState("");
  const stopRef = useRef<(() => void) | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const t = STRINGS[ledger.language];

  useEffect(() => saveLedger(ledger), [ledger]);
  useEffect(() => saveSettings({ ...settings, reminderLang }), [settings, reminderLang]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!run || reveal >= run.steps.length) return;
    const id = setTimeout(() => setReveal((r) => r + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [run, reveal]);

  const bals = useMemo(() => balances(ledger), [ledger]);
  const total = useMemo(() => totalOutstanding(ledger), [ledger]);
  const done = !!run && reveal >= run.steps.length;

  const go = useCallback(async (text: string, ov: Record<number, EntryOverride> = {}) => {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const r = await runClientAgent(clean, ledger, settings, ov);
      setRun(r);
      setReveal(0);
      setOverrides(ov);
      setProposals(r.outcome.kind === "confirm" ? r.outcome.proposals : []);
      setLedger((l) => recordRun(l, r));
    } catch (err) {
      setToast("Munshi stopped safely: " + (err as Error).message + ". Nothing was saved.");
    } finally {
      setBusy(false);
    }
  }, [busy, ledger, settings]);

  const save = (ids: string[]) => {
    const chosen = proposals.filter((p) => ids.includes(p.id));
    const next = applyProposals(ledger, chosen, new Date());
    setLedger(next);
    setProposals(recheckProposals(next, proposals.filter((p) => !ids.includes(p.id))));
    setToast(t.saved + ": " + chosen.map((p) => p.customerName + " " + formatINR(p.amountPaise)).join(", "));
  };

  const edit = (next: Proposal) => {
    const marked: Proposal = { ...next, verified: false, verificationNote: "Edited by you", warnings: [{ kind: "edited", message: "Edited by you after the agent ran" }] };
    setProposals(recheckProposals(ledger, proposals.map((p) => (p.id === next.id ? marked : p))));
  };

  const mic = () => {
    if (listening) {
      stopRef.current?.();
      return;
    }
    setVoiceMsg("");
    setListening(true);
    stopRef.current = listen(settings.micLang, (text) => setInput(text), (err) => {
      setListening(false);
      if (err) setVoiceMsg(err);
    });
  };

  const exportCsv = () => download("munshi-ledger.csv", toCSV(ledger), "text/csv");
  const exportJson = () => download("munshi-statement.json", toStatementJSON(ledger, new Date()), "application/json");
  const importJson = async (f: File) => {
    try {
      const next = parseLedger(JSON.parse(await f.text()) as unknown);
      setModal({ title: "Replace your ledger?", body: "Import " + next.customers.length + " customers and " + next.entries.length + " entries. Your current ledger on this device will be replaced.", confirmLabel: "Replace ledger", danger: true, action: () => { setLedger(next); setToast("Ledger imported"); } });
    } catch (err) {
      setToast("Import failed: " + (err as Error).message);
    }
  };

  const loadEvalFile = useCallback(async () => {
    try {
      const res = await fetch("./eval-results.json", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      setEvalReport((await res.json()) as EvalReport);
      setEvalSource("Last result from npm run eval (committed with the code)");
    } catch {
      setEvalSource("No saved eval file found. Run it below.");
    }
  }, []);
  useEffect(() => {
    if (tab === "eval" && !evalReport) void loadEvalFile();
  }, [tab, evalReport, loadEvalFile]);

  const outcome = run?.outcome;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="logo">मुंशी</span>
          <div>
            <h1>Munshi</h1>
            <div className="tagline">{t.tagline}</div>
          </div>
        </div>
        <div className="shop">
          <div className="shopname">{ledger.shopName}</div>
          <div className="total">{t.outstanding}: <strong>{formatINR(total)}</strong></div>
        </div>
      </header>

      <nav className="tabs" role="tablist">
        {(["agent", "ledger", "eval", "ai", "settings"] as Tab[]).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "tab active" : "tab"} onClick={() => setTab(k)}>{t[k]}</button>
        ))}
      </nav>

      {toast && <div className="toast" role="status">{toast}</div>}

      {tab === "agent" && (
        <main>
          <section className="card inputcard">
            <form onSubmit={(e) => { e.preventDefault(); void go(input); }}>
              <textarea value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.placeholder} rows={3} maxLength={1000} aria-label="What happened at the shop"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void go(input); } }} />
              <div className="row wrap">
                <button type="submit" className="primary big" disabled={busy || !input.trim()}>{busy ? "..." : t.run}</button>
                <button type="button" className={listening ? "danger" : ""} onClick={mic} disabled={!speechSupported()} title={speechSupported() ? "Voice input" : "Voice input needs Chrome or Edge"}>
                  {listening ? "● " + t.stop : "🎤 " + t.speak}
                </button>
                <select value={settings.micLang} onChange={(e) => setSettings({ ...settings, micLang: e.target.value as Settings["micLang"] })} aria-label="Voice language">
                  <option value="hi-IN">हिन्दी / Hinglish (hi-IN)</option>
                  <option value="en-IN">English (en-IN)</option>
                </select>
              </div>
              {voiceMsg && <div className="muted">{voiceMsg}</div>}
              {!speechSupported() && <div className="muted">Voice input is not available in this browser. Typing works everywhere.</div>}
            </form>
            <div className="trylabel">{t.tryThis}:</div>
            <div className="chips">
              {TRY_SENTENCES.map((s) => (
                <button key={s.text} className="chip" onClick={() => { setInput(s.text); void go(s.text); }} title={s.text}>{s.label}</button>
              ))}
            </div>
            <div className="row wrap">
              <button onClick={() => (ledger.entries.length ? setModal({ title: t.loadDemo + "?", body: "Replace the ledger on this device with the fictional demo shop (6 customers).", confirmLabel: t.loadDemo, action: () => { setLedger(demoLedger()); setRun(null); setToast("Demo shop loaded"); } }) : (setLedger(demoLedger()), setToast("Demo shop loaded")))}>📒 {t.loadDemo}</button>
            </div>
            <div className="row wrap between">
              <label className="switch">
                <input type="checkbox" checked={settings.simulateOutage} onChange={(e) => setSettings({ ...settings, simulateOutage: e.target.checked })} />
                <span>{t.outage}</span>
              </label>
              <span className="muted mode">Mode: {settings.backendUrl ? "server (" + settings.backendUrl + ")" : "on-device, works offline"}</span>
            </div>
          </section>

          {run && (
            <>
              <div className="you">You said: <q>{run.input}</q></div>
              <PlanAndTrace run={run} reveal={reveal} t={t} />
            </>
          )}

          {run && done && outcome && (
            <section className="card result">
              {outcome.kind === "confirm" && (
                <>
                  <h3>Check and confirm {proposals.length > 1 ? "(" + proposals.length + " entries)" : ""}</h3>
                  {proposals.length === 0 && <p className="muted">All done. Nothing waiting.</p>}
                  {proposals.map((p) => (
                    <ConfirmCard key={p.id} p={p} input={run.input} t={t} onSave={() => save([p.id])} onCancel={() => setProposals(proposals.filter((x) => x.id !== p.id))} onEdit={edit} />
                  ))}
                  {proposals.length > 1 && !proposals.some((p) => p.requiresOverride) && (
                    <button className="primary big" onClick={() => save(proposals.map((p) => p.id))}>{t.confirmAll}</button>
                  )}
                </>
              )}
              {outcome.kind === "clarify" && (
                <ClarifyCard outcome={outcome} onAnswer={(o) => void go(run.input, { ...overrides, [outcome.clauseIndex]: { ...overrides[outcome.clauseIndex], ...o } })} />
              )}
              {outcome.kind === "answer" && (
                <div className="answer">
                  <p className="big">{outcome.text}</p>
                  {outcome.balances.length > 1 && (
                    <ul className="ballist">{outcome.balances.map((b) => <li key={b.customerId}><span>{b.name}</span><strong className={b.balancePaise > 0 ? "owe" : ""}>{formatINR(b.balancePaise)}</strong></li>)}</ul>
                  )}
                  {outcome.balances.length === 1 && outcome.balances[0].balancePaise > 0 && (
                    <button onClick={() => void go(outcome.balances[0].name + " ko reminder bhejo")}>{t.reminder}: {outcome.balances[0].name}</button>
                  )}
                </div>
              )}
              {outcome.kind === "reminder" && (
                <>
                  <p className="muted">{outcome.note}</p>
                  <ReminderList drafts={outcome.drafts} lang={reminderLang} setLang={setReminderLang} t={t} />
                </>
              )}
              {outcome.kind === "export" && (
                <div className="row wrap">
                  <p>{outcome.note}</p>
                  <button className="primary" onClick={() => download("munshi-ledger.csv", outcome.csv, "text/csv")}>{t.exportCsv}</button>
                  <button onClick={() => download("munshi-statement.json", outcome.json, "application/json")}>{t.exportJson}</button>
                </div>
              )}
            </section>
          )}

          {ledger.runs.length > 0 && (
            <section className="card">
              <h3>{t.recent}</h3>
              <ul className="runs">
                {ledger.runs.slice(0, 6).map((r) => (
                  <li key={r.id}>
                    <button className="link" onClick={() => setInput(r.input)}>{r.input}</button>
                    <span className="muted"> {r.outcome} via {r.provider}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>
      )}

      {tab === "ledger" && (
        <main>
          <section className="card">
            <div className="row wrap">
              <button className="primary" onClick={exportCsv}>{t.exportCsv}</button>
              <button onClick={exportJson}>{t.exportJson}</button>
              <button onClick={() => fileRef.current?.click()}>{t.importJson}</button>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ""; }} />
              <button onClick={() => setModal({ title: t.loadDemo + "?", body: "Replace the ledger on this device with the fictional demo shop.", confirmLabel: t.loadDemo, action: () => { setLedger(demoLedger()); setToast("Demo shop loaded"); } })}>{t.loadDemo}</button>
              <button className="danger" onClick={() => setModal({ title: t.clear + "?", body: "This deletes every customer and entry on this device. Export first if you want a copy.", confirmLabel: t.clear, danger: true, action: () => { setLedger(clearLedger(ledger)); setToast("Ledger cleared"); } })}>{t.clear}</button>
            </div>
          </section>
          {ledgerReminder && (
            <section className="card">
              <div className="row between"><h3>{t.reminder}</h3><button className="ghost" onClick={() => setLedgerReminder(null)}>✕</button></div>
              <ReminderList drafts={ledgerReminder} lang={reminderLang} setLang={setReminderLang} t={t} />
            </section>
          )}
          <section className="card">
            <h3>{t.customers} ({bals.length}) · {t.outstanding} {formatINR(total)}</h3>
            {bals.length === 0 && <p className="muted">{t.empty}</p>}
            <ul className="customers">
              {bals.map((b) => {
                const c = ledger.customers.find((x) => x.id === b.customerId)!;
                const own = ledger.entries.filter((e) => e.customerId === b.customerId).slice().reverse();
                const open = openCustomer === b.customerId;
                return (
                  <li key={b.customerId} className="customer">
                    <button className="custrow" onClick={() => setOpenCustomer(open ? null : b.customerId)} aria-expanded={open}>
                      <span className="cname">{b.name}</span>
                      <span className={"cbal " + (b.balancePaise > 0 ? "owe" : b.balancePaise < 0 ? "adv" : "")}>{b.balancePaise < 0 ? "advance " + formatINR(-b.balancePaise) : formatINR(b.balancePaise)}</span>
                    </button>
                    {open && (
                      <div className="history">
                        <div className="muted">Also known as: {c.aliases.length ? c.aliases.join(", ") : "none"}</div>
                        <form className="row" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget.elements.namedItem("alias") as HTMLInputElement; setLedger(addAlias(ledger, c.id, f.value)); f.value = ""; }}>
                          <input name="alias" placeholder="Add a nickname, e.g. Ramesh bhai or रमेश" aria-label="Add alias" />
                          <button>Add alias</button>
                        </form>
                        <table>
                          <thead><tr><th>Date</th><th>Type</th><th className="num">Amount</th><th>Note</th><th></th></tr></thead>
                          <tbody>
                            {own.map((e) => (
                              <tr key={e.id}>
                                <td>{new Date(e.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
                                <td className={e.direction}>{e.direction === "udhaar" ? "udhaar" : "jama"}</td>
                                <td className="num">{formatINR(e.amountPaise)}</td>
                                <td className="note">{e.note}</td>
                                <td><button className="ghost small" aria-label="Delete entry" onClick={() => setModal({ title: "Delete this entry?", body: (e.direction === "udhaar" ? "Udhaar " : "Jama ") + formatINR(e.amountPaise) + " for " + b.name + ". This cannot be undone.", confirmLabel: t.delete, danger: true, action: () => setLedger(deleteEntry(ledger, e.id)) })}>✕</button></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <div className="row">
                          <button className="primary" onClick={() => setLedgerReminder([draftReminder(b.name, b.balancePaise, ledger.shopName, b.lastEntryAt)])}>{t.reminder}</button>
                          <button className="danger" onClick={() => setModal({ title: "Delete " + b.name + "?", body: "This removes " + b.name + " and all " + own.length + " entries (balance " + formatINR(b.balancePaise) + "). This cannot be undone.", confirmLabel: t.delete, danger: true, action: () => { setLedger(deleteCustomer(ledger, b.customerId)); setOpenCustomer(null); } })}>{t.delete} {b.name}</button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </main>
      )}

      {tab === "ai" && <AiTab lastRun={run} serverUrl={settings.backendUrl.trim()} simulateOutage={settings.simulateOutage} />}

      {tab === "eval" && (
        <main>
          <section className="card">
            <h3>50-sentence evaluation (40 core + 10 adversarial)</h3>
            <p className="muted">Each sentence has a hand-written expected result: the exact entries, or the clarifying question Munshi must ask. A run fails if anything differs. "Unsafe saves" counts cases where Munshi would have shown a wrong entry instead of asking.</p>
            <div className="row wrap">
              <button className="primary" onClick={async () => { setEvalReport(await runEval()); setEvalSource("Just ran in this browser (on-device engine)"); }}>Run eval now</button>
              <button onClick={() => void loadEvalFile()}>Load last saved result</button>
            </div>
            {evalSource && <p className="muted">{evalSource}</p>}
          </section>
          {evalReport && (
            <>
              <section className="card stats">
                <div><span className="bignum">{evalReport.passed}/{evalReport.total}</span><span>passed ({evalReport.accuracy}%)</span></div>
                {evalReport.sections && <div><span className="bignum small">{evalReport.sections.core.passed}/{evalReport.sections.core.total} core, {evalReport.sections.adversarial.passed}/{evalReport.sections.adversarial.total} adversarial</span><span>sections</span></div>}
                <div><span className="bignum">{evalReport.unsafeSaves}</span><span>unsafe saves</span></div>
                <div><span className="bignum small">{evalReport.provider}</span><span>parser</span></div>
              </section>
              <section className="card">
                <h3>By category</h3>
                <ul className="ballist">
                  {Object.entries(evalReport.byCategory).map(([k, v]) => <li key={k}><span>{k.replace(/_/g, " ")}</span><strong className={v.passed === v.total ? "okc" : "owe"}>{v.passed}/{v.total}</strong></li>)}
                </ul>
              </section>
              <section className="card">
                <h3>All cases</h3>
                <div className="tablewrap">
                  <table className="evaltable">
                    <thead><tr><th></th><th>Input</th><th>Expected</th><th>Got</th></tr></thead>
                    <tbody>
                      {evalReport.results.map((r) => (
                        <tr key={r.id} className={r.pass ? "" : "failrow"}>
                          <td>{r.pass ? "✔" : "✘"}</td>
                          <td>{r.input}</td>
                          <td className="muted">{r.expected}</td>
                          <td>{r.got}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </main>
      )}

      {tab === "settings" && (
        <main>
          <section className="card form">
            <label>Shop name <input value={ledger.shopName} maxLength={60} onChange={(e) => setLedger({ ...ledger, shopName: e.target.value || "My Kirana Store" })} /></label>
            <label>App language
              <select value={ledger.language} onChange={(e) => setLedger({ ...ledger, language: e.target.value as Lang })}>
                <option value="en">English</option>
                <option value="hinglish">Hinglish</option>
                <option value="hi">हिन्दी</option>
              </select>
            </label>
            <label>Reminder language
              <select value={reminderLang} onChange={(e) => setReminderLang(e.target.value as Lang)}>
                <option value="en">English</option>
                <option value="hinglish">Hinglish</option>
                <option value="hi">हिन्दी</option>
              </select>
            </label>
            <label>Munshi server URL (optional)
              <input value={settings.backendUrl} placeholder="http://localhost:8787" onChange={(e) => setSettings({ ...settings, backendUrl: e.target.value.trim() })} />
            </label>
            <p className="muted">Leave empty to run fully on this device. With a server, Munshi tries Groq, then Gemini, then its own parser. API keys live only on the server, never in this page.</p>
            <div className="row wrap">
              <button disabled={!settings.backendUrl} onClick={async () => setHealth(await checkHealth(settings.backendUrl))}>Test connection</button>
              {health && <span className="muted">{health}</span>}
            </div>
            <label className="switch">
              <input type="checkbox" checked={settings.simulateOutage} onChange={(e) => setSettings({ ...settings, simulateOutage: e.target.checked })} />
              <span>{t.outage}</span>
            </label>
          </section>
          <section className="card">
            <h3>Memory on this device</h3>
            <p className="muted">Munshi remembers your shop name, language, ledger, nicknames and the last 50 runs in this browser only. Nothing is uploaded unless you set a server URL.</p>
            <div className="row wrap">
              <button onClick={exportJson}>{t.exportJson}</button>
              <button onClick={() => fileRef.current?.click()}>{t.importJson}</button>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ""; }} />
              <button className="danger" onClick={() => setModal({ title: "Reset Munshi?", body: "Forget the ledger, settings and history on this device and start again with the demo shop.", confirmLabel: "Reset", danger: true, action: () => { forgetEverything(); setLedger(demoLedger()); setSettings(loadSettings()); setRun(null); setToast("Reset done"); } })}>Reset</button>
            </div>
            <CopyButton text={JSON.stringify(ledger)} t={t} />
          </section>
        </main>
      )}

      <footer className="foot">Munshi never sends messages or money. Every save needs your Confirm. Demo names are fictional.</footer>

      {modal && (
        <Modal title={modal.title} confirmLabel={modal.confirmLabel} danger={modal.danger} onClose={() => setModal(null)} onConfirm={() => { modal.action(); setModal(null); }}>
          <p>{modal.body}</p>
        </Modal>
      )}
    </div>
  );
}
