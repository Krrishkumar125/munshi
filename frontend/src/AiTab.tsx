import { buildExtractionPrompt, demoLedger, contextOf, TOOLS, LARGE_AMOUNT_PAISE, MAX_INPUT_CHARS, type AgentRun } from "../../src/core/index.js";

const OUTPUT_SCHEMA = '{"intent":"record|balance|reminder|export|unknown","entries":[{"customer":string|null,"direction":"udhaar|payment"|null,"amount":number|null,"item":string|null,"quantity":number|null,"unit":string|null}],"queryCustomer":string|null,"queryAll":boolean}';

const GATES = [
  "Every amount and every customer name returned by a model must be found in the owner's exact words by pure code. If not, the model answer is rejected and the deterministic parser takes over (the trace says so).",
  "A model may not pick udhaar or jama when the sentence has no direction word. Unclear direction becomes a question.",
  "A note that names two customers with one amount, a negative amount, a missing amount, two competing numbers, a self-correction, or both directions at once is never guessed: Munshi asks.",
  "Every new balance is recomputed by applying the entries to a copy of the ledger. A mismatch blocks the run.",
  "Duplicates within 5 minutes need an explicit Save anyway. Payments above the balance and amounts above Rs " + (LARGE_AMOUNT_PAISE / 10000).toLocaleString("en-IN") + " get a warning.",
  "Nothing is written until the owner presses Confirm & Save. Reminders are drafts and are never sent. Input is capped at " + MAX_INPUT_CHARS + " characters.",
];

export function AiTab({ lastRun, serverUrl, simulateOutage }: { lastRun: AgentRun | null; serverUrl: string; simulateOutage: boolean }) {
  const prompt = buildExtractionPrompt("<the owner's note>", contextOf(demoLedger()));
  const ranModel = !!lastRun && lastRun.provider !== "deterministic";
  return (
    <main>
      <section className="card">
        <h3>How the AI part works</h3>
        <p className="muted">One job goes to a language model: reading a messy Hinglish note into structured entries. Everything that decides whether an entry is safe to save is plain code that the model cannot override.</p>
        <p><strong>This page's last run:</strong> {lastRun ? "ran on " + (ranModel ? "a hosted model (" + lastRun.provider + ")" : "the deterministic parser, no model was called") : "no run yet in this session"}.</p>
        <p className="muted">{serverUrl ? "A Munshi server URL is set, so runs go through it. If it cannot be reached, the trace says so and the on-device engine answers instead." : "No server URL is set. This static page has no backend and no API keys, so it runs the deterministic engine on your device, and the trace shows Groq and Gemini as " + (simulateOutage ? "failed (outage simulation is on)" : "skipped") + ". It never claims a model ran when it did not."}</p>
      </section>

      <section className="card">
        <h3>Provider fallback chain</h3>
        <ol className="plain">
          <li><strong>Groq</strong> (llama-3.3-70b-versatile, temperature 0, JSON mode), 8 s timeout</li>
          <li><strong>Gemini</strong> (gemini-2.5-flash, temperature 0, JSON mime type), 8 s timeout</li>
          <li><strong>Deterministic parser</strong> (pure code, always available, scored in the Eval tab)</li>
        </ol>
        <p className="muted">Live Groq and Gemini tool calls happen only when you run the Munshi server (npm run build, then npm start, or npm run dev:server) with GROQ_API_KEY and GEMINI_API_KEY set in its environment. Keys are read on the server only and never reach this page, so the public GitHub Pages demo cannot call them and does not try.</p>
      </section>

      <section className="card">
        <h3>System prompt sent to the model</h3>
        <pre className="code" aria-label="System prompt">{prompt.system}</pre>
        <h4>Required output schema</h4>
        <pre className="code" aria-label="Output schema">{OUTPUT_SCHEMA}</pre>
      </section>

      <section className="card">
        <h3>Tools the agent runs, in order</h3>
        <ol className="plain">
          {Object.values(TOOLS).map((x) => (
            <li key={x.tool}><code>{x.tool}</code><span className="muted"> {x.why}</span></li>
          ))}
        </ol>
        <p className="muted">Only the first tool can use a model. The other tools are deterministic code, so the same input always gives the same checks.</p>
      </section>

      <section className="card">
        <h3>Deterministic safety gate</h3>
        <ul className="plain">{GATES.map((g, i) => <li key={i}>{g}</li>)}</ul>
      </section>
    </main>
  );
}
