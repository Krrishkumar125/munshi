# Phase 3 · Weekly collections

**Decision so far** — Rehearse the weekly list with fictional accounts. The [Phase 2 log](pilot-21-days.csv) has no observations. Six independent repeat users, three independent requests for the same recurring task, reconciled balances and real-phone recovery checks are still unverified. The proposed ₹79 price, sales and renewals are untested. If owners need something else, stop here and revisit the choice.

## Try it in five minutes

Run `npm ci` and `npm run pilot` from the repository root. Use [the local pilot](http://127.0.0.1:4174/#collections) in a fresh browser profile. Only a first visit through that link seeds fictional promises in the pilot. An existing pilot book keeps its own dates. The public [Dukaan demo](phase-4.md) has its own fictional promises and separate storage.

1. Start the ₹0 demo. The first and last included days are shown in Indian time. The price is a proposed future test. No money is collected, no card or UPI details are requested and nothing renews automatically.
2. Review **Vaade**. Sunita is overdue for ₹1,250, Ramesh at Station has ₹640 outstanding today and Gupta Ji has ₹320 outstanding with a date two days away. The seven-day view shows ₹2,210. **Aaj tak** shows ₹1,890. **Tareekh** sets an inclusive end date. These are current balances for the selected accounts, not forecasts of cash receipts. Earlier unpaid promises remain visible.
3. Try **Bina tareekh** for Sharma Store. Only choose a date the customer agreed to. **Roke hue** contains Ramesh at Market. Disputed and paused accounts stay separate until the owner changes the note. They have no reminder action. Advances, settled and inactive accounts do not appear.
4. Switch to Hindi, search for `रमेश स्टेशन` and preview a reminder. Only a promise due today or earlier offers a reminder. The message contains the selected public name and current balance. Private labels, notes and other accounts stay out. A name containing digits is omitted. Review imported public names, especially from Classic. Close the preview without sending. Copy and the device share menu require another explicit action. The app cannot verify a chosen contact or confirm delivery.
5. Open the Station account, record ₹640 received and confirm. Return to the list with **Vaapas**. That account leaves the list. Correct the receipt to ₹600.50 in **Sabhi khaate** and reopen **Vasooli**. The original balance reopens at ₹39.50. If a new sale starts after settlement instead, the old promise is retired. The owner's written note is retained. Share actions never post a receipt.
6. **Sabhi khaate** returns to the free ledger at any time. On day 31 the list closes until a manual restart. Entries, corrections, statements, full JSON export, restore and recovery stay available. A different shop does not inherit the demo. Access dates are local to the active and previous book and are absent from downloadable files.

## What can still fail

- Use fictional data only. Physical Android storage, device-specific share menus, accessibility with shopkeepers, real support time, independent usage and willingness to pay still need field checks. No tracking, billing service or automatic messages run here.
- The device clock determines the 30 calendar days. Changing the clock, erasing a profile or restoring on another device can affect demo access. This mechanism cannot enforce paid access. The pilot runs at the exact local address above.
- The search, grouping and scroll position survive the trip into an account. A page reload, book change or new Indian day starts a new view. A stale tab blocks copying until reloaded. The OS can retain clipboard and shared content. Local storage and exported backups contain private notes in plain text. Follow the [recovery instructions](phase-2.md) before moving a book.
- For a discrepancy, exposure or failed restore, pause the test. Preserve a verified backup, resolve the issue and honour any outstanding access commitments before retiring a real offer.

## Roll back the list

Stop the preview, run `VITE_COLLECTIONS=off npm run pilot` and open the same local origin. Close all pilot tabs after the new service worker downloads. Wait a few seconds before reopening online so the updated shell can take over. Reopening immediately can still show the previous version. Verify that the **Vasooli** link is gone, that `#collections` opens the ledger and that totals, statements and backup still work. Do not clear site data. The ledger schema stays at v2. A normal `npm run pilot` build restores the entry point. A cached offline copy can keep the previous interface until it updates.

## Measure only a real, separately approved trial

First complete [Phase 2 field checks](phase-2.md). Present the same optional ₹79 offer to ten independent active owners, including at least two outside the initial network. Capture refusals and channels. Keep assisted setup, favours and free demo activations out of sales. Give each buyer 30 full calendar days from delivery and the next seven days to pay again at the same price. A new buyer never replaces an original buyer.

Run `npm run pilot:report` to see the empty report. Copy [the blank study](renewals.example.json) outside the checkout before recording any evidence. Run `npm run pilot:report -- /path/to/study.private.json` against that file. The command reads only this local research log. It prints aggregates and never reads ledger data. Keep names, phone numbers, payment identifiers and customer details out of the log. Use one fixed cohort and include every eligible offer. Never commit observations.

| Field | Record |
| --- | --- |
| `offers[]` | One row per owner. Use a unique anonymous code such as `P01`, a short lowercase `channel` code and `offeredOn` in YYYY-MM-DD format. |
| `eligible`, `outside` | Boolean values for eligible independent active owner and outside the initial network. Excluded rows count separately. |
| `requested`, `activatedAlone` | True, false or null for independent prior request and unaided activation. Only confirmed positives count. |
| `refusal` | Optional short lowercase reason code such as `price`. Omit if no refusal. Keep an open offer in the denominator. |
| `first`, `renewal` | Optional receipt objects with `paidOn`, `amountPaise`, `refundedPaise` and, only after delivery, `deliveredOn`. Use calendar dates in India. Include any refund, even if partial. Enter `supportMinutes` for each fully observed service month. |
| `costsPaise` | Actual tax, payment fees, speech, variable hosting, support spend and other direct costs across this cohort. Record verified zeroes explicitly. |
| `acquisitionMinutes`, `freeSupportMinutes` | Total founder time for recruitment and support for free users, separately. Use null for unknown. |

A purchase needs full payment of 7,900 paise, delivery and no refund. For an original paid delivery on 2 January, 31 January is day 30. A qualifying renewal payment must fall on 1–7 February inclusive. The buyer enters the renewal denominator on 8 February, even if they paid earlier. A renewal also needs full delivery and no refund. Report pending windows separately. Support totals and medians use completed periods only. An incomplete measurement leaves that month's aggregate unknown.

Cash contribution equals actual eligible receipts less refunds and all six direct cost categories. Discounted or undelivered receipts still affect cash but never the full-price purchase count. Missing cost data leaves contribution unknown. Subtract fixed and acquisition costs and account for founder time separately before comparing with Ashveta.

**Continue only as a small test** if ten eligible offers yield at least three original full-price buyers, two actual renewals from those buyers, two unaided outside-network activations, positive cash contribution and median support of at most five minutes per paying shop in each completed month. Wait for the renewal windows and missing observations before deciding. Otherwise honour remaining commitments and stop expanding. Cap work at 24 hours across the two periods. This sample cannot establish market-wide retention.
