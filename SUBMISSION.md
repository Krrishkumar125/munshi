# Edvinci AI Hackathon 2026: submission copy

## Project name

Munshi

## Track

Open innovation (PS-04): Build an AI agent that finishes a real task for a real person.

## Links

- GitHub: https://github.com/Krrishkumar125/munshi
- Live demo: https://krrishkumar125.github.io/munshi/
- Video: [KRRISH: paste the video link]

## Short description

Every evening, a neighborhood kirana shop owner spends about 25 minutes turning scribbled Hinglish udhaar (credit) notes into customer balances, catching double entries and typing polite payment reminders. Munshi is an AI agent that does this in about 2 minutes. The owner types or speaks a note like "Ramesh ne 2 kilo chawal liya 120 rupaye" or "सुनीता ने ३०० जमा किए". Munshi shows its plan, then runs six visible tools: it parses the sentence (Groq, then Gemini, then its own Hinglish parser), verifies every amount and name against the exact words in code, looks up the customer ledger, self-checks arithmetic, duplicates and ambiguity, and shows a confirm card with the source words highlighted and the before and after balance. Nothing is saved until the owner presses Confirm. If a note is unclear ("Ramesh ko 500"), Munshi asks "udhaar or jama?" instead of guessing. It drafts reminders in English, Hinglish or Hindi to copy (never auto-sent), exports CSV and JSON, remembers the ledger between sessions, and scores 40/40 on a labelled 40-sentence evaluation with 0 unsafe saves.

## Demo video script (target 2:45, hard cap 3:00)

**0:00 to 0:15, the person and the pain.** Show a paper udhaar notebook photo or the empty app. Say: "This is for a kirana shop owner who gives credit every day and spends about 25 minutes each night doing the hisaab. Munshi does it in about 2."

**0:15 to 0:45, a real entry with the plan and trace.** Open the live link on a phone-sized window. Tap "Udhaar with quantity" (Ramesh ne 2 kilo chawal liya 120 rupaye). Point at the Agent plan, then the tool trace filling in step by step. Open "why and details" on verify_amounts_deterministic: "120 found in input". Show the confirm card: highlighted words, "Amount verified in input", balance 1,250 to 1,370. Tap Confirm & Save.

**0:45 to 1:05, Hindi and voice.** Tap the mic (hi-IN) and say "विक्रम ने पाँच सौ दिए", or tap the Hindi sentence button. Show it read "पाँच सौ" as 500 and mark it jama.

**1:05 to 1:30, safe failure.** Tap "Unclear: udhaar or jama?" (Ramesh ko 500). Munshi asks "Is 500 for Ramesh new credit (udhaar) or payment received (jama)?" Tap Jama, show the confirm card. Then tap "Missing amount" (Sunita ne kuch saman liya): Munshi asks for the amount instead of inventing one.

**1:30 to 1:50, outage.** Turn on "Simulate LLM provider outage". Run "Sunita ne dedh sau jama kiye". Show the provider pills: groq failed, gemini failed, deterministic ok, and the entry still verified at 150.

**1:50 to 2:05, duplicate guard.** Run the first sentence again within 5 minutes. Show the red duplicate warning and that Save needs the "not a duplicate" tick.

**2:05 to 2:25, finished result.** Tap "Balance + reminder" (Ramesh ko reminder bhejo). Switch the reminder between English, Hinglish and Hindi, tap Copy. Open the Ledger tab: balances, Ramesh's history, Export CSV.

**2:25 to 2:40, eval and memory.** Open the Eval tab, tap "Run eval now": 50/50 (40 core, 10 adversarial), 0 unsafe saves, by category. Refresh the page to show the ledger is remembered.

**2:40 to 2:45, close.** "Munshi: your udhaar notebook, checked by an agent. Nothing is saved without your Confirm, and nothing is ever sent for you."

## Checklist before submitting

- [ ] Repo is public and the README "AI coding assistants" section is filled in by Krrish
- [ ] GitHub Pages deploy is green and the live link opens on a phone
- [ ] Video is under 3:00
