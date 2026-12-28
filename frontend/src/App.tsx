import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyProposals, balances, clearLedger, dayTotals, demoLedger, emptyLedger, formatINR, importStatement,
  recheckProposals, recordRun, runEval, toCSV, toStatementJSON, totalOutstanding, TRY_SENTENCES,
  type AgentRun, type EntryOverride, type EvalReport, type Lang, type Ledger, type Proposal,
} from "../../src/core/index.js";
import { runClientAgent, checkHealth } from "./agentClient";
import { AiTab } from "./AiTab";
import { ClarifyCard, ConfirmCard, CopyButton, Modal, PlanAndTrace, ReminderList } from "./components";
import { STRINGS } from "./i18n";
import { listen, speechSupported } from "./speech";
import { Accounts, type Decision } from "./Accounts";
import { download, defaultSettings, readSnapshot, loadSettings, writeSnapshot, saveSettings, type Settings } from "./storage";

type Tab = "agent" | "ledger" | "eval" | "ai" | "settings";
export default function App() {
  const [initial] = useState(readSnapshot);
  const snapshot = useRef(initial);
  const [ledger, updateLedger] = useState<Ledger>(() => initial.ledger ?? (initial.error ? emptyLedger() : demoLedger()));
  const [storageError, setStorageError] = useState(initial.error);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [tab, setTab] = useState<Tab>("agent");
  const [input, setInput] = useState("");
  const resultRef = useRef<HTMLElement>(null);
  const [run, setRun] = useState<AgentRun | null>(null);
  const requestId = useRef(0);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [overrides, setOverrides] = useState<Record<number, EntryOverride>>({});
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [modal, setModal] = useState<Decision | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState("");
  const [reminderLang, setReminderLang] = useState<Lang>(settings.reminderLang);
  const [openCustomer, setOpenCustomer] = useState<string | null>(null);
  const [evalReport, setEvalReport] = useState<EvalReport | null>(null);
  const [evalSource, setEvalSource] = useState("");
  const [health, setHealth] = useState("");
  const stopRef = useRef<(() => void) | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const t = STRINGS[ledger.language];

  const hi = ledger.language === "hi";
  const isDemo = ledger.entries.some(e => e.id.startsWith("e_demo_"));
  const commit = useCallback((next: Ledger, restore = false, keepRun = false) => {
    try {
      snapshot.current = writeSnapshot(next, snapshot.current, restore);
      updateLedger(next);
      setStorageError("");
      if (!keepRun) {
        requestId.current++;
        setRun(null);
        setProposals([]);
        setInput("");
      }
      return true;
    } catch (error) {
      setToast("");
      setStorageError(error instanceof DOMException
        ? "Could not save. Check browser storage or export a backup before continuing."
        : (error as Error).message);
      return false;
    }
  }, []);
  const replace = (next: Ledger, message: string) => {
    if (commit(next, true)) { setOpenCustomer(null); setToast(message); }
  };
  useEffect(() => {
    const changed = (e: StorageEvent) => {
      if (e.key === null || e.key === "munshi:v1:ledger") setStorageError("Ledger changed in another tab. Reload for the latest entries.");
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  useEffect(() => saveSettings({ ...settings, reminderLang }), [settings, reminderLang]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setToday(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const day = useMemo(() => dayTotals(ledger, today), [ledger, today]);
  const bals = useMemo(() => balances(ledger), [ledger]);
  const owing = bals.filter(b => b.balancePaise > 0);
  const total = owing.reduce((sum, b) => sum + b.balancePaise, 0);
  const openAccount = (id: string) => { setOpenCustomer(id); setTab("ledger"); window.scrollTo(0,0); };

  const go = useCallback(async (text: string, ov: Record<number, EntryOverride> = {}) => {
    const clean = text.trim();
    if (!clean || busy) return;
    const id = ++requestId.current;
    setBusy(true);
    setRun(null);
    setProposals([]);
    try {
      const r = await runClientAgent(clean, ledger, settings, ov);
      if (id !== requestId.current) return;
      setRun(r);
      setOverrides(ov);
      setProposals(r.outcome.kind === "confirm" ? r.outcome.proposals : []);
      commit(recordRun(ledger, r), false, true);
    } catch (err) {
      setToast("Munshi stopped safely: " + (err as Error).message + ". Nothing was saved.");
    } finally {
      setBusy(false);
    }
  }, [busy, ledger, settings, commit]);

  const save = (ids: string[]) => {
    const chosen = proposals.filter((p) => ids.includes(p.id));
    let next: Ledger;
    try {
      next = applyProposals(ledger, chosen, new Date());
      if (!commit(next, false, true)) return;
    } catch (error) {
      setToast((error as Error).message);
      return;
    }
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

  useEffect(() => () => stopRef.current?.(), []);

  const exportCsv = () => download("munshi-ledger.csv", toCSV(ledger), "text/csv");
  const exportJson = () => download("munshi-statement.json", toStatementJSON(ledger, new Date()), "application/json");
  const importJson = async (f: File) => {
    try {
      const next = importStatement(JSON.parse(await f.text()) as unknown);
      setModal({ title: "Replace your ledger?", body: next.shopName + " · " + next.customers.length + " customers · " + next.entries.length + " entries · " + formatINR(totalOutstanding(next)) + " due. Your current ledger on this device will be replaced.", confirmLabel: "Replace ledger", danger: true, action: () => replace(next, "Ledger imported") });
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
  useEffect(() => {
    if (run) resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [run]);

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <svg className="book" viewBox="0 0 54 54" width="48" height="48" aria-hidden="true"><rect width="54" height="54" rx="15" fill="#124a3f"/><path d="M12 14q8-3 15 2 8-5 15-2v25q-8-3-15 2-7-5-15-2Z" fill="#fff6dc"/><path d="M27 16v25" stroke="#124a3f" strokeWidth="2"/><path d="M33 10h5v16l-2.5-2-2.5 2Z" fill="#e77d42"/></svg>
          <div>
            <h1>Munshi</h1>
            <div className="tagline">{t.tagline}</div>
          </div>
        </div>
        <div className="shop">
          <a className="counterLink" href="#counter">{hi ? "काउंटर का अभ्यास" : "Try the practice counter"} →</a>
          <div className="shopname">{ledger.shopName}</div>
          <div className="muted">{settings.backendUrl ? "Connected mode" : hi ? "इस डिवाइस पर" : "On this device"}</div>
        </div>
      </header>

      <nav className="tabs" aria-label="Munshi">
        {(["agent", "ledger", "eval", "ai", "settings"] as Tab[]).map((k) => (
          <button key={k} aria-current={tab === k ? "page" : undefined} className={tab === k ? "tab active" : "tab"} onClick={() => { setOpenCustomer(null); setTab(k); }}>{t[k]}</button>
        ))}
      </nav>

      {storageError && <div role="alert" className="warning storage">{storageError}
        <div className="row wrap">
          <button onClick={() => location.reload()}>Reload</button>
          {snapshot.current.raw !== null && <button onClick={() => download("munshi-original.json", snapshot.current.raw!, "application/json")}>Download original</button>}
          <button onClick={() => setTab("settings")}>Backup & restore</button>
        </div>
      </div>}
      {isDemo && (tab === "agent" || tab === "ledger") && <div className="demoBar">
        <span>{hi ? "डेमो खाता · काल्पनिक ग्राहक" : "Demo shop · sample entries included"}</span>
        <button className="link" onClick={() => setModal({ title: hi ? "नई दुकान शुरू करें?" : "Start a new shop?", body: "This replaces the entire ledger, including any entries you added. Export a backup first if you need it.", confirmLabel: hi ? "शुरू करें" : "Start fresh", danger: true, action: () => replace(emptyLedger("My Kirana Store", ledger.language), "New shop created") })}>{hi ? "नई दुकान" : "Start fresh"} →</button>
      </div>}
      {toast && <div className="toast" role="status">{toast}</div>}

      {tab === "agent" && (
        <main className="workbench">
          <section className="overview">
            <div><span>{hi ? "कुल बकाया" : "To collect"}</span><strong>{formatINR(total)}</strong><span>{owing.length} {hi ? "ग्राहक" : "customers with a balance"}</span></div>
            <div><span>{hi ? "आज का उधार" : "Credit today"}</span><strong>{formatINR(day.udhaar)}</strong></div>
            <div><span>{hi ? "आज की जमा" : "Received today"}</span><strong>{formatINR(day.payment)}</strong></div>
          </section>
          <div className="workspace">
          <section className="card inputcard">
            <h2>{hi ? "आज क्या लेनदेन हुआ?" : ledger.language === "en" ? "What happened at the shop?" : "Aaj ka hisaab"}</h2>
            <p className="muted">{hi ? "बोलें या लिखें। जाँच के बाद ही सेव करें।" : "Type or speak in Hindi, English or Hinglish. Review before saving."}</p>
            <form onSubmit={(e) => { e.preventDefault(); void go(input); }}>
              <textarea disabled={busy} value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.placeholder} rows={3} maxLength={1000} aria-label="What happened at the shop"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void go(input); } }} />
              <div className="row wrap">
                <button type="submit" className="primary big" disabled={busy || !input.trim()}>{busy ? "..." : t.run}</button>
                <button type="button" className={listening ? "danger" : ""} onClick={mic} disabled={busy || !speechSupported()} title={speechSupported() ? "Voice input" : "Voice input needs Chrome or Edge"}>
                  {listening ? "● " + t.stop : t.speak}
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
                <button key={s.text} disabled={busy} className="chip" onClick={() => { setInput(s.text); void go(s.text); }} title={s.text}>{s.label}</button>
              ))}
            </div>
            <details className="engine"><summary>{hi ? "इंजन सेटिंग" : "Engine settings"}</summary>
            <div className="row wrap between">
              <label className="switch">
                <input type="checkbox" checked={settings.simulateOutage} onChange={(e) => setSettings({ ...settings, simulateOutage: e.target.checked })} />
                <span>{t.outage}</span>
              </label>
              <span className="muted mode">Mode · {settings.backendUrl ? "server (" + settings.backendUrl + ")" : "on-device parser"}</span>
            </div></details>
          </section>

          {run && (
            <>
              <div className="you">You said: <q>{run.input}</q></div>
              <details className="checks"><summary>{t.trace} · {run.steps.length} steps · {run.provider}</summary><PlanAndTrace run={run} reveal={run.steps.length} t={t} /></details>
            </>
          )}

          {run && outcome && (
            <section ref={resultRef} className="card result" aria-live="polite">
              {outcome.kind === "confirm" && (
                <>
                  <h3>Check and confirm {proposals.length > 1 ? "(" + proposals.length + " entries)" : ""}</h3>
                  {proposals.length === 0 && <p className="muted">All done. Nothing waiting.</p>}
                  {proposals.map((p) => (
                    <ConfirmCard key={p.id} p={p} input={run.input} t={t} onSave={() => save([p.id])} onCancel={() => setProposals(recheckProposals(ledger, proposals.filter((x) => x.id !== p.id)))} onEdit={edit} />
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
          </div>
          <aside className="card collect">
            <div className="split"><h3>{hi ? "वसूली" : "Collections"}</h3><button className="link" onClick={() => setTab("ledger")}>{hi ? "सभी" : "View all"} →</button></div>
            {owing.slice(0,5).map(b => <button key={b.customerId} className="custrow" onClick={() => openAccount(b.customerId)}>
              <span className="avatar">{b.name[0]}</span>
              <span className="cname">{b.name}<small>{b.lastEntryAt && new Date(b.lastEntryAt).toLocaleDateString("en-IN",{month:"short",day:"numeric"})}</small></span>
              <strong>{formatINR(b.balancePaise)}</strong><span>›</span>
            </button>)}
            {!owing.length && <p>{hi ? "कोई बकाया नहीं" : "All caught up. No balances due."}</p>}
            <p className="muted">{hi ? "जमा या रिमाइंडर के लिए नाम चुनें।" : "Choose a name to record a payment or draft a reminder."}</p>
          </aside>
        </main>
      )}

      {tab === "ledger" && (
        <main>
          <Accounts ledger={ledger} accounts={bals} open={openCustomer} select={setOpenCustomer}
            commit={next => commit(next)} ask={setModal} notify={setToast} lang={reminderLang} setLang={setReminderLang}/>
          <section className="card">
            <h3>{t.outstanding} · {formatINR(total)}</h3>
            <div className="row wrap">
              <button onClick={exportCsv}>{t.exportCsv}</button>
              <button onClick={exportJson}>{t.exportJson}</button>
              <button onClick={() => fileRef.current?.click()}>{t.importJson}</button>
              <button className="danger" onClick={() => setModal({ title: t.clear + "?", body: "This deletes every customer and entry on this device. Export first if you want a copy.", confirmLabel: t.clear, danger: true, action: () => replace(clearLedger(ledger), "Ledger cleared") })}>{t.clear}</button>
            </div>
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
            <label>Shop name <input value={ledger.shopName} maxLength={60} onChange={(e) => commit({ ...ledger, shopName: e.target.value || "My Kirana Store" })} /></label>
            <label>App language
              <select value={ledger.language} onChange={(e) => commit({ ...ledger, language: e.target.value as Lang })}>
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
            <p className="muted">Munshi remembers your shop name, language, ledger, nicknames and the last 50 runs in this browser only. With a server URL, the server receives the current input, customer names, aliases, balances via transactions, dates and shop details. Prior notes and run history stay on this device. Your browser may process speech online.</p>
            <div className="row wrap">
              <button onClick={exportJson}>{t.exportJson}</button>
              <button onClick={() => fileRef.current?.click()}>{t.importJson}</button>
              <button onClick={() => setModal({ title: t.loadDemo + "?", body: "Replace every account with six fictional customers. Export a backup first.", confirmLabel: t.loadDemo, danger: true, action: () => replace(demoLedger(), "Demo loaded") })}>{t.loadDemo}</button>
              <button className="danger" onClick={() => setModal({ title: "Reset Munshi?", body: "Forget the ledger, settings and history on this device and start again with the demo shop.", confirmLabel: "Reset", danger: true, action: () => { if (commit(demoLedger(), true)) { setSettings(defaultSettings()); setReminderLang("hinglish"); setOpenCustomer(null); setToast("Reset done"); } } })}>Reset</button>
            </div>
            <CopyButton text={JSON.stringify(ledger)} t={t} />
          </section>
        </main>
      )}

      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ""; }} />
      <footer className="foot">Munshi never sends messages or money. Every save needs your Confirm. Demo names are fictional.</footer>

      {modal && (
        <Modal title={modal.title} confirmLabel={modal.confirmLabel} danger={modal.danger} onClose={() => setModal(null)} onConfirm={() => { try { modal.action(); } catch (error) { setToast((error as Error).message); } setModal(null); }}>
          <p>{modal.body}</p>
        </Modal>
      )}
    </div>
  );
}
