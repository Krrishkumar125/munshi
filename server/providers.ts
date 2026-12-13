import { buildExtractionPrompt, coerceExtraction, parseModelJSON, ProviderUnavailable, type Extraction, type ParseContext, type Provider } from "../src/core/index.js";

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export const PROVIDER_TIMEOUT_MS = 8000;

async function post(fetchImpl: FetchLike, url: string, headers: Record<string, string>, body: unknown, name: string): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), PROVIDER_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    if (!res.ok) throw new Error(name + " returned HTTP " + res.status);
    return await res.json();
  } catch (err) {
    const e = err as Error;
    // Never echo request details (they contain the key) in errors.
    throw new Error(e.name === "AbortError" ? name + " timed out after " + PROVIDER_TIMEOUT_MS + " ms" : e.message.startsWith(name) ? e.message : name + " request failed");
  } finally {
    clearTimeout(timer);
  }
}

export function groqProvider(apiKey: string | undefined, fetchImpl: FetchLike, model = "llama-3.3-70b-versatile"): Provider {
  return {
    name: "groq",
    async extract(input: string, ctx: ParseContext): Promise<Extraction> {
      if (!apiKey) throw new ProviderUnavailable("GROQ_API_KEY not set on the server");
      const { system, user } = buildExtractionPrompt(input, ctx);
      const json = (await post(fetchImpl, "https://api.groq.com/openai/v1/chat/completions", { authorization: "Bearer " + apiKey }, {
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }, "groq")) as { choices?: { message?: { content?: string } }[] };
      const text = json.choices?.[0]?.message?.content;
      if (typeof text !== "string") throw new Error("groq returned no content");
      return coerceExtraction(parseModelJSON(text), input);
    },
  };
}

export function geminiProvider(apiKey: string | undefined, fetchImpl: FetchLike, model = "gemini-2.5-flash"): Provider {
  return {
    name: "gemini",
    async extract(input: string, ctx: ParseContext): Promise<Extraction> {
      if (!apiKey) throw new ProviderUnavailable("GEMINI_API_KEY not set on the server");
      const { system, user } = buildExtractionPrompt(input, ctx);
      const json = (await post(fetchImpl, "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", { "x-goog-api-key": apiKey }, {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
      }, "gemini")) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== "string") throw new Error("gemini returned no content");
      return coerceExtraction(parseModelJSON(text), input);
    },
  };
}

export function outageProvider(name: string): Provider {
  return {
    name,
    async extract(): Promise<Extraction> {
      throw new Error("simulated outage: " + name + " returned HTTP 503");
    },
  };
}
