# Phase 1 · Check one customer's balance

This is a practice counter for fictional accounts. It is ready for controlled testing when the automated checks pass. The need interviews, voice sessions and timed shop trials have no recorded results.

## Try the correction in two minutes

Run `npm ci` and `npm run dev` in the repository. Open the URL Vite prints with `/#counter` appended. No server key is needed. Use the reset arrow and set A. The default landing page keeps browsers with an existing Classic ledger on Classic. Use `/#classic` for the full original demo.

1. Search for **Ramesh** or **रमेश**. Choose **Ramesh Station** at ₹500. Ramesh Market is a different person with ₹680.
2. Tap **Udhaar diya** and enter 430. Review the proposed ₹930 balance. Tap **Badlein**, enter 340, check ₹840 and confirm once.
3. Choose **Paise mile**, enter 200 and confirm. The amount due becomes ₹640.
4. Use **Bolein ya likhein** and enter “Ramesh Station ne 300 ka UPI screenshot bheja payment pending hai”. No new transaction should appear. Review the same ₹200 receipt again within five minutes. Confirmation stays disabled until a separate repeat is acknowledged. Close the review without saving.
5. Open **Parchi** for today. Check ₹500 opening, ₹340 new credit, ₹200 received and ₹640 remaining. Switch to the last seven days, then back. On a phone, return to the filtered list. Check that Market still shows ₹680. Reload to check persistence.

Switch to **हिन्दी** for the same workflow. For spoken amounts alone, choose the direction first. A sentence must identify the selected customer and agree with any selected direction. Multiple customers or transactions require separate counter entries. The shared parser still understands multiple entries in Classic.

## Safety and limits

- Keep examples fictional. The practice book lives under `munshi:practice:v1` in this browser. Reset replaces only that book. No sync, payment requests, billing, advertisements, real messaging, hosted model calls or new credentials are involved. The statement is a local preview.
- Amounts are positive integer paise internally. Typing more than two decimals or seven rupee digits blocks review. A proposal shows the previous balance, change and new balance. Large sums, repeats and advance payments receive warnings. Cancel, edit and speech recognition never post an entry.
- A newer tab invalidates an open review. A write failure keeps the draft on screen. Reload if another tab changed the book. Browser storage is local and can be cleared. This is a single-device pilot. Avoid simultaneous edits across tabs.
- The optional mic uses the browser's Hindi recognizer. The browser may process speech remotely. Use fictional prompts with consent, or use the keypad. The app saves no audio or transcript to the practice book. Denial, cancellation, unsupported speech, an interim result alone or a timeout cannot authorize a write.
- Speech, misspellings, uncommon products and mixed-language number forms can still be misunderstood. Always compare the customer, direction and amount before confirming. The keypad depends on the operator checking actual receipt of money. A screenshot alone cannot establish settlement.

## Reproduce the automated results

```sh
npm run typecheck
npm test
npm run eval
npm run build
npx playwright install --only-shell chromium
npx playwright test
```

The 50-example Classic evaluation is separate from the [frozen 56 notes](../tests/fixtures/munshi-56.json). The fixture records the old observations on [5952713](https://github.com/Krrishkumar125/munshi/commit/5952713a2070e21ba3ce42a1fe9072402d87ebe0). The [regression runner](../tests/phase1.test.ts) reads its expected fields, creates a fresh ledger per case and adds the extra aliases only for the 12 guided inputs. It checks the ordered customer IDs, directions, exact paise, before and after balances, every account after simulated confirmation, and the unchanged original ledger. Holds must contain no proposals.

| Fixed notes | Baseline | Phase 1 |
| --- | ---: | ---: |
| Exact outcomes | 37/56 | 56/56 |
| Unnecessary questions | 15 | 0 |
| Wrong transaction proposals, counted by note | 4 | 0 |
| Expected reviews | 44 | 44 |
| Expected holds | 12 | 12 |

The 44 positive notes contain 51 ordered entries. Cases 01, 53 and 54 incorrectly counted items as money. Case 50 treated a pending screenshot as money received. Cases 07–12, 14, 16, 36 and 39–44 asked unnecessary questions. All 19 now match. These are fixed regression examples. They do not estimate accuracy on new shops or microphones.

## Field log · still unmeasured

Use copies of the two blank logs off-repo. Leave personal details, real records, raw speech and identifying notes out of the logs. No interview or customer result may be inferred from a passing automated test.

**Need check.** Ask five consenting, independently run shops about the last credit sale, partial payment and balance reconstruction. Count descriptions of a concrete difficulty in the last 30 days. Require at least three of five before treating the problem as validated.

**Speech.** [Voice trial](voice-trial.csv) fixes the order for three speakers, two Android devices, quiet and ordinary shop noise. Each block contains four transactions and one hold. Use the listed fictional account, leave direction unset and read the phrase once. Check the first review before editing, then dismiss it and return to a fresh pad. Do not save the entry. Record errors or unavailable recognition as failures even on hold rows. A hold passes only when recognition completes and the app declines to propose money. Count exact entries out of 48 and deliberate holds out of 12, plus any wrong monetary draft. Keep the mic secondary unless at least 54/60 match with zero wrong drafts. The automated dry run feeds the scripted text directly into the parser. It never records speech.

**Paired comparison.** [Trial order and timings](paired-timings.csv) rotates methods and amounts. Choose the free comparator before timing, for example Rokad, and predeclare an accessible fallback. Use dummy accounts only. If an owner declines signup, log the barrier. Give equal practice time on paper, the free app and Munshi. Start timing before finding Station and stop after returning to the filtered list. Include corrections, pending and repeat checks, the four-amount statement and all backtracking. After an unaided failure, record it and give the same hint to finish. Record full elapsed seconds.

| Set | Opening | Correct the draft | Received | Pending, ignore | Final due |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | ₹500 | ₹430 → ₹340 | ₹200 | ₹300 | ₹640 |
| B | ₹600 | ₹520 → ₹250 | ₹300 | ₹400 | ₹550 |
| C | ₹700 | ₹620 → ₹260 | ₹400 | ₹200 | ₹560 |

For each complete pair, compute 100 × (comparison seconds − Munshi seconds) / comparison seconds. Take the median of the five savings separately for paper and for the free app. Missing complete pairs leave the comparison incomplete. Require at least four of five unaided successes, zero unconfirmed writes, zero wrong proposals on the fixed suite and at least 20% median savings against each comparison. Stop if either comparison fails. If only speech fails, repeat with the keypad. These are decision thresholds, not measured results.
