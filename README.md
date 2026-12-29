# Munshi

## Phase 4 · Dukaan

Open [Dukaan demo](https://krrishkumar125.github.io/munshi/dukaan.html). Tap **Bolein ya likhein**, try “रमेश को ३४० उधार”, choose the right Ramesh and review the balance before confirming. Ask “आज कितने पैसे मिले?” to check today’s receipts without making an entry. Use fictional data only.

New visitors start in Dukaan. The root keeps returning Classic owners in Classic and saved Practice users in Practice. The three books have independent balances. Use **Menu** in Dukaan to open [Practice khata](https://krrishkumar125.github.io/munshi/#counter) or [Classic](https://krrishkumar125.github.io/munshi/#classic). No ledger is migrated or merged.

For the offline build run `npm ci`, `npm run build:frontend` and `npx vite preview --config frontend/vite.config.ts --host 127.0.0.1 --port 4173`. Open [Dukaan](http://127.0.0.1:4173/dukaan.html). [Walkthrough, competitive comparison and field checks](docs/phase-4.md).

## Phase 3 · Weekly collections demo

Run `npm ci` and `npm run pilot`, then open [Hafte ki vasooli](http://127.0.0.1:4174/#collections) in a fresh browser profile for fictional promises. Try a receipt, return to the list and preview one reminder in Hindi or Hinglish. An existing book keeps its own dates. The 30-day demo costs ₹0 and ends automatically. The proposed ₹79 price is for future research. [Walkthrough, renewal measurement and rollback](docs/phase-3.md).

## Phase 2 · Recovery pilot

Run `npm ci` and `npm run pilot`, then open [the separate counter](http://127.0.0.1:4174/). Use fictional data to try corrections, private notes, statement previews and a verified backup restore. [Walkthrough and test evidence](docs/phase-2.md). The public demos use separate storage.

## Phase 1 practice counter

Use [the counter guide](docs/phase-1.md) to try a Hindi or Hinglish transaction, correct an amount and check a balance. Open `/#counter` after starting the app. Practice uses fictional data in a separate local book. The 56 fixed text checks and the Android voice trial measure different things. The shop trials are pending.

## Classic Munshi

**An AI agent that does a kirana shop owner's evening udhaar (credit) hisaab: it turns spoken or typed Hinglish notes into a verified ledger, and drafts polite payment reminders.**

Live demo: https://krrishkumar125.github.io/munshi/ (no login, phone-friendly, offline reload after the production app has cached successfully)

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

### From demo to daily use

1. **Start fresh** replaces the sample shop after confirmation. Export first if you added any records. In Settings, enter your shop name and choose a language.
2. Type or speak a transaction, review the highlighted source and confirm. The dashboard separates the outstanding total from today's credit and receipts, using the device's calendar day.
3. Open **Khata** or **Ledger**. Search by name or nickname, filter by balance or sort by oldest activity. Activity dates show the latest transaction, not a contractual due date.
4. Select a customer, enter a partial payment or choose **Full amount**, then review the new balance. Munshi flags matching recent payments. This action records money already received. It never collects money.
5. Print a running statement, export one customer's CSV or draft a reminder. The single-customer exports omit private source notes. The whole-shop CSV includes them.

### Backups and offline limits

Use the whole-shop JSON export for backups. It includes notes and recent runs. Keep it private. Restore accepts either the exported statement or raw v1 data and recalculates totals from entries. Confirm the shop, entry count and amount due before replacing the ledger. Ambiguous nicknames, repeated IDs, unknown customers and unsafe amounts block import.

Storage is local to one browser profile. Keep regular backups off the device. Changes detected from another tab block stale writes. Use one editing tab at a time because localStorage cannot guarantee atomic updates across simultaneous writers. A storage error leaves the previous ledger in place. Unreadable data is available for download before recovery.

The production build registers a service worker on HTTPS or localhost. Once installed, it caches the app shell only. Typed entry, review, balances and exports work without a network. Speech recognition, the optional server and a fresh copy of the saved evaluation may require connectivity. Development mode has no offline worker.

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
- **Settling a balance.** "Ramesh ka hisaab clear kar do" is answered as a balance question. Use the customer payment form to confirm receipt.
- **Past-day phrasing.** "Ramesh ne kal 100 jama kiye" now pauses for clarification. Backdating is not supported.
- **Returns of goods.** "100 ka saman wapas kiya" now prompts a review. There is no dedicated merchandise return transaction. Other phrasing can still be misread.
- **Partial payments in one sentence.** Classic can split “Gupta Ji ne 600 ka saman liya usme se 250 de diye” into a sale and a receipt for a known account. Review each amount. The practice counter asks for them separately.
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

### Browser checks

After `npm run build`, run `npx playwright install chromium` and `npx playwright test`. These tests use disposable browser profiles and fictional customers. They cover mobile and desktop payment review, restoration, offline use, quota errors and stale tabs.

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

Runtime: React 18, React DOM 18, Express 4. Development: Vite 6, @vitejs/plugin-react, TypeScript 5, Vitest 3, Playwright, tsx, and type packages (@types/react, @types/react-dom, @types/express, @types/node). Hosted model APIs (optional, server only): Groq and Google Gemini. Voice input uses the browser's built-in Web Speech API. No other libraries.

## Privacy

Demo data is fictional. The default parser runs on the device. If you configure a server, it receives the current input, overrides, shop details, customers and aliases, and transaction IDs, amounts, directions and dates. Historical notes, item details and run history are omitted. Exports are assembled locally. Browser speech recognition may use a remote service. Only point the app at a server you trust.

## AI coding assistants

AI coding assistants were used during development for boilerplate scaffolding, TypeScript refactoring, unit and adversarial test generation, and code review. Product design, safety constraints, deterministic verification rules, evaluation criteria, and final testing were directed and verified by the author.

## License

MIT, see [LICENSE](LICENSE).
