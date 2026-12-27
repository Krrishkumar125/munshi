import { runAgent, toCSV, toStatementJSON, ProviderUnavailable, type AgentRun, type EntryOverride, type Ledger, type Provider } from "../../src/core/index.js";
import type { Settings } from "./storage";

function hostedStub(name: string, outage: boolean): Provider {
  return {
    name,
    async extract() {
      if (outage) throw new Error("simulated outage: " + name + " returned HTTP 503");
      throw new ProviderUnavailable("no Munshi server configured in this static demo");
    },
  };
}

function looksLikeRun(x: unknown): x is AgentRun {
  const r = x as AgentRun;
  return !!r && typeof r === "object" && Array.isArray(r.steps) && Array.isArray(r.plan) && !!r.outcome && typeof r.outcome.kind === "string";
}

/**
 * With a server URL, the server tries Groq, then Gemini, then the deterministic parser.
 * Without one (the GitHub Pages demo) the same engine runs on the device.
 * If the server cannot be reached, Munshi says so and keeps working on the device.
 */
export async function runClientAgent(input: string, ledger: Ledger, settings: Settings, overrides: Record<number, EntryOverride>): Promise<AgentRun> {
  const url = settings.backendUrl.trim().replace(/\/$/, "");
  if (url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const context: Ledger = {
        ...ledger, runs: [],
        entries: ledger.entries.map(({ id, customerId, direction, amountPaise, createdAt }) =>
          ({ id, customerId, direction, amountPaise, createdAt, note: "" })),
      };
      const res = await fetch(url + "/api/agent/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input, ledger: context, overrides, simulateOutage: settings.simulateOutage }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data: unknown = await res.json();
      if (!looksLikeRun(data)) throw new Error("unexpected response");
      // Build exports from the owner's full local ledger, including private notes.
      if (data.outcome.kind === "export") {
        data.outcome.csv = toCSV(ledger);
        data.outcome.json = toStatementJSON(ledger, new Date());
      }
      return data;
    } catch (err) {
      const msg = (err as Error).name === "AbortError" ? "timed out" : (err as Error).message;
      const server: Provider = { name: "munshi-server", extract: async () => { throw new Error("server unreachable (" + msg + "), continuing on this device"); } };
      return runAgent(input, ledger, { overrides, providers: [server] });
    } finally {
      clearTimeout(timer);
    }
  }
  return runAgent(input, ledger, { overrides, providers: [hostedStub("groq", settings.simulateOutage), hostedStub("gemini", settings.simulateOutage)] });
}

export async function checkHealth(url: string): Promise<string> {
  try {
    const res = await fetch(url.replace(/\/$/, "") + "/api/health");
    const j = (await res.json()) as { status?: string; providers?: Record<string, boolean> };
    return "HTTP " + res.status + ": " + (j.status ?? "?") + " (" + Object.entries(j.providers ?? {}).map(([k, v]) => k + " " + (v ? "on" : "off")).join(", ") + ")";
  } catch (err) {
    return "Could not reach server: " + (err as Error).message;
  }
}
