import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { createApp } from "../server/app.js";
import type { FetchLike } from "../server/providers.js";
import { demoLedger } from "../src/core/index.js";

const SECRET = "test-key-should-never-leak";
const calls: string[] = [];
const fakeFetch: FetchLike = async (url, init) => {
  calls.push(url);
  if (url.includes("groq")) return { ok: false, status: 500, json: async () => ({}) };
  const text = JSON.stringify({ intent: "record", entries: [{ customer: "Vikram", direction: "payment", amount: 500 }] });
  expect(init.headers["x-goog-api-key"]).toBe(SECRET);
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) };
};

let server: Server;
let base = "";
beforeAll(async () => {
  const app = createApp({ GROQ_API_KEY: SECRET, GEMINI_API_KEY: SECRET, STATIC_DIR: "/nonexistent" }, fakeFetch);
  await new Promise<void>((r) => { server = app.listen(0, () => r()); });
  base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const post = (body: unknown) => fetch(base + "/api/agent/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("server", () => {
  it("GET /api/health returns 200 without exposing keys", async () => {
    const res = await fetch(base + "/api/health");
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(SECRET);
    expect(JSON.parse(text).providers).toEqual({ groq: true, gemini: true, deterministic: true });
  });

  it("falls back from a failing Groq to Gemini, and verifies the result", async () => {
    const res = await post({ input: "Vikram ne 500 jama kiye", ledger: demoLedger() });
    expect(res.status).toBe(200);
    const run = await res.json();
    expect(run.providerAttempts.map((a: { provider: string; status: string }) => a.provider + ":" + a.status)).toEqual(["groq:failed", "gemini:ok"]);
    expect(run.provider).toBe("gemini");
    expect(run.outcome.kind).toBe("confirm");
    expect(JSON.stringify(run)).not.toContain(SECRET);
  });

  it("simulated outage keeps working through the deterministic parser", async () => {
    const before = calls.length;
    const run = await (await post({ input: "Vikram ne 500 jama kiye", ledger: demoLedger(), simulateOutage: true })).json();
    expect(calls.length).toBe(before);
    expect(run.provider).toBe("deterministic");
    expect(run.providerAttempts.filter((a: { status: string }) => a.status === "failed")).toHaveLength(2);
    expect(run.outcome.kind).toBe("confirm");
  });

  it("validates input", async () => {
    expect((await post({ input: "" })).status).toBe(400);
    expect((await post({ input: "x".repeat(1001) })).status).toBe(400);
    expect((await post({ input: "Ramesh ne 100 liya", ledger: { version: 2 } })).status).toBe(400);
  });

  it("returns JSON, not an HTML stack trace, for malformed JSON", async () => {
    const res = await fetch(base + "/api/agent/run", { method: "POST", headers: { "content-type": "application/json" }, body: "{bad" });
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toContain("application/json");
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "request body must be valid JSON" });
    expect(text).not.toContain("node_modules");
  });

  it("returns JSON for a body over the 512kb limit", async () => {
    const res = await fetch(base + "/api/agent/run", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: "a".repeat(600_000) }),
    });
    expect(res.status).toBe(413);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.json()).toEqual({ error: "request body is too large" });
  });
});
