import express, { type Request, type Response, type NextFunction } from "express";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { emptyLedger, parseLedger, runAgent, MAX_INPUT_CHARS, type EntryOverride, type Ledger, type Provider } from "../src/core/index.js";
import { geminiProvider, groqProvider, outageProvider, type FetchLike } from "./providers.js";

export interface ServerEnv {
  GROQ_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GROQ_MODEL?: string;
  GEMINI_MODEL?: string;
  ALLOWED_ORIGINS?: string;
  STATIC_DIR?: string;
}

const DEFAULT_ORIGINS = "https://krrishkumar125.github.io,http://localhost:5173,http://localhost:4173";

function parseOverrides(x: unknown): Record<number, EntryOverride> | undefined {
  if (typeof x !== "object" || x === null) return undefined;
  const out: Record<number, EntryOverride> = {};
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i > 50 || typeof v !== "object" || v === null) continue;
    const o = v as Record<string, unknown>;
    const ov: EntryOverride = {};
    if (o.direction === "udhaar" || o.direction === "payment") ov.direction = o.direction;
    if (typeof o.amount === "number" && Number.isFinite(o.amount) && o.amount > 0 && o.amount < 10000000) ov.amount = o.amount;
    if (typeof o.customer === "string" && o.customer.trim() && o.customer.length < 60) ov.customer = o.customer.trim();
    out[i] = ov;
  }
  return out;
}

export function createApp(env: ServerEnv, fetchImpl: FetchLike = fetch as unknown as FetchLike) {
  const app = express();
  app.disable("x-powered-by");
  const origins = new Set((env.ALLOWED_ORIGINS ?? DEFAULT_ORIGINS).split(",").map((s) => s.trim()).filter(Boolean));
  const hits = new Map<string, { count: number; reset: number }>();

  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && (origins.has("*") || origins.has(origin))) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "content-type");
    }
    if (req.method === "OPTIONS") return void res.sendStatus(204);
    next();
  });
  app.use(express.json({ limit: "512kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "munshi", providers: { groq: !!env.GROQ_API_KEY, gemini: !!env.GEMINI_API_KEY, deterministic: true }, time: new Date().toISOString() });
  });

  app.post("/api/agent/run", async (req: Request, res: Response) => {
    const ip = req.ip ?? "unknown";
    const now = Date.now();
    const h = hits.get(ip);
    if (!h || h.reset < now) hits.set(ip, { count: 1, reset: now + 60000 });
    else if (++h.count > 30) return void res.status(429).json({ error: "Too many requests, try again in a minute" });

    const body = (req.body ?? {}) as Record<string, unknown>;
    if (typeof body.input !== "string" || !body.input.trim()) return void res.status(400).json({ error: "input must be a non-empty string" });
    if (body.input.length > MAX_INPUT_CHARS) return void res.status(400).json({ error: "input is longer than " + MAX_INPUT_CHARS + " characters" });
    let ledger: Ledger;
    try {
      ledger = body.ledger === undefined ? emptyLedger() : parseLedger(body.ledger);
    } catch (err) {
      return void res.status(400).json({ error: "invalid ledger: " + (err as Error).message });
    }
    const providers: Provider[] = body.simulateOutage === true
      ? [outageProvider("groq"), outageProvider("gemini")]
      : [groqProvider(env.GROQ_API_KEY, fetchImpl, env.GROQ_MODEL), geminiProvider(env.GEMINI_API_KEY, fetchImpl, env.GEMINI_MODEL)];
    try {
      const run = await runAgent(body.input, ledger, { providers, overrides: parseOverrides(body.overrides) });
      res.json(run);
    } catch {
      res.status(500).json({ error: "agent failed safely; nothing was saved" });
    }
  });

  const staticDir = env.STATIC_DIR ?? resolve(process.cwd(), "frontend/dist");
  if (existsSync(staticDir)) app.use(express.static(staticDir));

  // Body parser failures (malformed JSON, oversized bodies) otherwise fall through
  // to the default HTML error page, which includes a stack trace outside production.
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    const e = (err ?? {}) as { type?: string; status?: number; statusCode?: number };
    if (e.type === "entity.parse.failed") return void res.status(400).json({ error: "request body must be valid JSON" });
    if (e.type === "entity.too.large") return void res.status(413).json({ error: "request body is too large" });
    const status = e.status ?? e.statusCode;
    if (typeof status === "number" && status >= 400 && status < 500) return void res.status(status).json({ error: "bad request" });
    res.status(500).json({ error: "server error; nothing was saved" });
  });
  return app;
}
