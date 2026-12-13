# Munshi

**An AI agent that does a kirana shop owner's evening udhaar (credit) hisaab: it turns spoken or typed Hinglish notes into a verified ledger, and drafts polite payment reminders.**

Live demo: https://krrishkumar125.github.io/munshi/ (no login, works on a phone, works offline)

Demo video (2:35): https://github.com/Krrishkumar125/munshi/releases/download/v1.0.0/munshi-demo.mp4

Track: Edvinci AI Hackathon 2026, PS-04 Open Innovation: "Build an AI agent that finishes a real task for a real person".

## Who it is for

A neighborhood kirana store owner who gives daily credit (udhaar) to regular customers and keeps it in a paper notebook. During the day the notes are scribbled fast: "Ramesh 2 kilo chawal 120", "Sunita ne 200 diye". Every evening the owner has to:

1. Go through the scribbles and post each one against the right customer.
2. Recalculate every touched balance by hand.
3. Catch the entries written twice in a rush.
4. Type polite WhatsApp reminders to the customers who owe the most.

## The task, by hand vs with Munshi

| Step (a typical evening: about 15 entries, 5 reminders) | By hand | With Munshi |
| --- | --- | --- |
| Post 15 entries to the right customer pages | about 8 min | speak or paste each note, check the card, tap Confirm: about 1 min |
| Recalculate balances | about 7 min | 0 (pure-code arithmetic, rechecked two ways) |
| Spot duplicates and unclear notes | easy to miss | flagged automatically, Munshi asks instead of guessing |
| Write 5 polite reminders | about 10 min | one tap per customer, copy in English, Hinglish or Hindi: about 1 min |
| **Total** | **about 25 min/day** | **about 2 min/day** |

How these numbers were measured: the "by hand" column is a step by step time estimate for this workload (about 30 seconds to find a page and write one entry, about 30 seconds to recompute one balance, about 2 minutes to compose one polite reminder). The Munshi column counts the human actions only (reading a confirm card and tapping), since each agent run itself finishes in milliseconds (the trace shows the real duration of every step). It is an estimate for a typical evening, not a user study.

## What Munshi does

Type or speak one sentence in Hinglish, English or Hindi (Devanagari). Munshi shows its plan, then runs its tools one by one, showing which tool it used and why:

1. `parse_hinglish_utterance`: finds the customer, item, quantity, amount and direction (udhaar or jama), or a balance, reminder or export request. Splits one sentence into several entries when needed.
2. `verify_amounts_deterministic`: pure code. Reads digits and Hindi or Hinglish number words (`sau`, `pachas`, `dedh sau`, `dhai sau`, `sadhe teen sau`, `hazaar`, `१२३`) and checks that every amount and every name really appears in the owner's words. A model answer that invents a number is rejected.
3. `lookup_customer_ledger`: current balance, nicknames (aliases like "Ramesh bhai" or "रमेश") and recent entries.
4. `self_check_output`: refuses to guess. Flags unclear direction ("Ramesh ko 500"), missing amounts ("Sunita ne kuch saman liya"), duplicates within 5 minutes, payments larger than the balance, and unusually large amounts. Recomputes every new balance by actually applying the entries to a copy of the ledger.
5. `propose_action_with_confirmation`: a confirm card with the source words highlighted, an "Amount verified in input" badge and the before and after balance. Nothing is written until the owner presses **Confirm & Save**. Otherwise it asks one clear question with one-tap answers.
6. `draft_payment_reminder` or `export_statement`: finished reminder text to copy (never sent automatically), or a CSV and JSON statement to download.

The result is ready to use straight away: a live ledger with exact balances, per-customer history, reminders and exports.

### Safety rules built into the agent

- **Confirmation before every write.** Each entry has Confirm & Save, Edit and Cancel. Deleting an entry or a customer, clearing the ledger, importing or resetting all need a confirmation dialog.
- **Never sends.** Reminders are drafts with a Copy button. Munshi does not send messages or move money.
- **Never guesses.** Unclear direction, missing amount, unknown customer or two competing numbers all lead to a question, not a save.
- **Safe failure.** The "Simulate LLM provider outage" switch makes the hosted model providers fail. Munshi reports the outage in the trace, falls back to the next provider and then to the deterministic parser, and keeps working without losing data.
- **Money in integer paise.** No floating point balance drift.

## How it uses AI

Munshi is an agent loop: plan, call tools in order, verify, self-check, then hand off for confirmation.

- **Language understanding.** On the server, `POST /api/agent/run` asks a hosted LLM to extract structured entries. Providers are tried in order: **Groq** (`llama-3.3-70b-versatile`), then **Gemini** (`gemini-2.5-flash`), then Munshi's own deterministic Hinglish parser. The prompt is in `src/core/llm.ts`; it asks for JSON only, `null` for anything unclear, and never an invented number. Keys are read only from server environment variables (`GROQ_API_KEY`, `GEMINI_API_KEY`) and never reach the browser.
- **Verification of model output.** Every amount and name from a model must be found in the exact input text by the deterministic verifier, or the model output is rejected and the trace says so. A model is also not allowed to pick udhaar or jama when the sentence has no direction word.
- **Static demo vs hosted server.** The public GitHub Pages link has no backend and no API keys, so it runs the on-device deterministic engine only and no model is called there. Live Groq and Gemini calls happen only when the Node server runs (npm run dev:server, or npm run build then npm start) with GROQ_API_KEY and GEMINI_API_KEY set in its environment. Keys stay on the server and never reach the browser. The AI tab in the app shows the exact system prompt, output schema, tool list, provider chain and safety gate. On the static demo, the trace shows the hosted providers as "skipped" (or "failed" when the outage switch is on), so judges can see exactly which path ran. Point Settings, "Munshi server URL" at a running server to use the LLM path.
- **Memory between sessions.** Shop name, language, ledger, customer nicknames and the last 50 runs are stored in the browser (localStorage), with JSON export, import and reset.
- **Multilingual.** Input in English, Hinglish or Hindi (Devanagari, including Devanagari digits), voice input with the browser Web Speech API in `hi-IN` or `en-IN` (typing always works), and UI and reminders in English, Hinglish or Hindi.

### Evaluation: 50 labelled sentences (40 core + 10 adversarial)

`src/core/eval/dataset.ts` has 50 sentences, each with the exact expected result: the entries (customer, direction, amount, expected warnings) or the exact clarifying question type. 40 are the core set written while building the parser. 10 are an adversarial set added after an independent audit and written to break it: two customers in one clause, mixed udhaar and jama, compound amounts, zero and negative amounts, prompt-injection text, a self-correction, an ambiguous Devanagari note and a note that offers both directions. Run it with `npm run eval` or from the **Eval** tab in the app. Results are written to `results/eval.json` and `frontend/public/eval-results.json`.

How the adversarial set went: before the fixes it scored 5/10, and 4 of the misses would have shown a wrong confirm card. The failures exposed real bugs, which are now fixed: a second customer in the same clause was dropped silently, "-500" was read as 500, "jama kiye ya udhaar liya" picked one direction, a self-correction ("50 ka saman liya, nahi nahi 60 ka") became two entries, and prompt-injection words were read as a customer name. Because the fixes were made against this set, treat its 10/10 as a regression suite, not as an independent test. Behaviour found by later audits is covered by unit tests in `tests/adversarial.test.ts`: negated notes ("saman nahi liya") and questions ("Ramesh ne 200 liya?") now ask instead of proposing a save, and relation words ("Ramesh ke bete ne") are no longer read as customers.

Latest measured result (deterministic engine, the path the live demo uses):

| Category | Passed |
| --- | --- |
| Clean udhaar | 4/4 |
| Clean payment | 4/4 |
| Hinglish number words | 5/5 |
| Hindi (Devanagari) | 4/4 |
| Multi-entry sentences | 3/3 |
| Ambiguous direction (must ask) | 3/3 |
| Missing amount (must ask) | 3/3 |
| Duplicates (must warn) | 2/2 |
| Balance questions | 4/4 |
| Reminders | 2/2 |
| English | 2/2 |
| Edge cases (Rs. 1,200, rate x quantity, new customer, unrelated text) | 4/4 |
| **Core total** | **40/40** |
| Adversarial | 10/10 |
| **All 50** | **50/50, 0 unsafe saves** |

CI fails if any case would save a wrong entry silently (an "unsafe save").

### Known parser limits (honest list)

These are measured behaviours, not bugs hidden by the eval. None of them saves anything without the owner pressing Confirm, and every confirm card shows the source words and the new balance.

- **Misspelled names.** "Rameshh ne 100 ka saman liya" is read as a new customer "Rameshh" (the card shows a "new customer" warning), not as Ramesh. Add the spelling as a nickname in the Ledger tab.
- **Settling a balance.** "Ramesh ka hisaab clear kar do" is answered as a balance question. Munshi does not settle for you; record the payment as "Ramesh ne 1250 jama kiye".
- **Past-day phrasing.** "Ramesh ne kal 100 jama kiye" saves with today's date. Backdating is not supported.
- **Returns of goods.** "100 ka saman wapas kiya" is read as a payment of 100. Check the card.
- **Partial payments in one sentence.** "100 ka saman liya usme se 40 de diye" has two competing numbers, so Munshi asks which is the amount instead of splitting it.
- **Family words.** "Ramesh ke bete ne 300 ka saman liya" is posted to Ramesh's account, since that is how a kirana owner usually keeps it.
- **Negation and questions** are never saved. They get a question back.
- The Hinglish and Hindi vocabulary is a fixed list, so uncommon item words or spellings can be missed. A hosted model (server mode) can help there, but its answer is still verified by code.

## Run it locally (3 commands)

```bash
npm install
npm test && npm run eval
npm run build && npm start      # http://localhost:8787 serves the app and the API
```

Optional: put `GROQ_API_KEY` and/or `GEMINI_API_KEY` in your shell environment before `npm start` to turn on the LLM providers (see `.env.example`). Without keys everything still works on the deterministic parser. For frontend development use `npm run dev` (app) and `npm run dev:server` (API), then set the server URL in Settings to `http://localhost:8787`.

API:

- `GET /api/health`: returns 200 with which providers are configured (never the keys).
- `POST /api/agent/run`: body `{ "input": "Ramesh ne 2 kilo chawal liya 120 rupaye", "ledger": {...}, "overrides": {}, "simulateOutage": false }`. Returns the plan, the tool trace, provider attempts and the outcome. The server is stateless; the ledger lives on the owner's device.

## Project layout

```
src/core/         shared TypeScript agent engine (used by server and frontend)
  numbers.ts      Hinglish and Hindi number parser with exact character spans
  parser.ts       deterministic utterance parser
  verify.ts       amount and name verifier
  ledger.ts       ledger store, integer paise arithmetic, duplicates, import validation
  agent.ts        agent loop: plan, tools, provider fallback, self-check, proposals
  llm.ts          shared LLM prompt and strict output validation
  reminder.ts     reminder drafts in English, Hinglish and Hindi
  export.ts       CSV and JSON statements
  eval/           50-case dataset (40 core, 10 adversarial) and scorer
server/           Express API with Groq and Gemini providers
frontend/         React + Vite app (GitHub Pages)
tests/            Vitest unit and API tests
scripts/run-eval.ts
```

## Third-party libraries

Runtime: React 18, React DOM 18, Express 4. Development: Vite 6, @vitejs/plugin-react, TypeScript 5, Vitest 3, tsx, and type packages (@types/react, @types/react-dom, @types/express, @types/node). Hosted model APIs (optional, server only): Groq and Google Gemini. Voice input uses the browser's built-in Web Speech API. No other libraries.

## Privacy

All demo customers and the shop are fictional. The ledger stays in the owner's browser. With a server configured, only the current sentence and the ledger needed for the lookup are sent to the server, and only the sentence plus customer names go to the model provider.

## AI coding assistants

AI coding assistants were used during development for boilerplate scaffolding, TypeScript refactoring, unit and adversarial test generation, and code review. Product design, safety constraints, deterministic verification rules, evaluation criteria, and final testing were directed and verified by the author.

## License

MIT, see [LICENSE](LICENSE).
