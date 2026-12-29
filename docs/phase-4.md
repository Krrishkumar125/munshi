# Phase 4 · Dukaan

A shopkeeper needs to answer a simple question at closing time. “Ramesh says he paid. Which Ramesh, what actually arrived, and can we both see how the balance was calculated?”

Dukaan brings entry, corrections, the weekly list, statements and a closing check into one Hindi or Hinglish workflow. The original roadmap ended at Phase 3. This extension uses fictional accounts so the team can test that whole interaction safely. No owner sessions, purchases or renewals have been recorded in this repository.

## Try a complete day

Use Node 22. Run `npm ci`, `npm run build:frontend` and `npx vite preview --config frontend/vite.config.ts --host 127.0.0.1 --port 4173`. Open [Dukaan locally](http://127.0.0.1:4173/dukaan.html) or [on Pages](https://krrishkumar125.github.io/munshi/dukaan.html). Use **Menu → Phir se shuru karein** for a fresh demo. The second confirmation clears only Dukaan changes and the optional demo pass.

On phones the navigation sits at the bottom. **Khata** shows the directory. Search for a name and private label in either order, even across scripts for sample accounts. **Baaki**, **Advance** and **Saaf** filter the results. The figures at the top always cover the whole book. **Poora baaki** fills a payment amount. Check the balance preview and confirm receipt separately. Back returns to the directory without putting a customer ID in the address.

Try “Kul baaki kitna hai?”, “कुल एडवांस कितना है?”, “आज कितने पैसे मिले?” or “Aaj kitna udhaar diya?”. These four shop-wide questions use the stored balances and the same Indian calendar day as the report. They cannot create an entry. Today's receipts exclude opening balances. A correction updates the original business day.

| Step | Expected result in a fresh demo |
| --- | --- |
| Choose **हिन्दी** or **Hinglish**. Open **Bolein ya likhein**. Try “Priya ka kitna baaki hai?” | Priya has ₹180 in advance. A balance question has no save action. |
| Try “रमेश को ३४० उधार”. | Choose Station or Market. Station starts at ₹640 and Market at ₹680. Pick Station and verify ₹980. **Badlein** lets you fix the draft. Confirm once. |
| Try “Sunita ne 200 ka screenshot diya hai”. | The entry stays on hold. No payment goes into the ledger. |
| Try “सुनीता ने दो सौ रुपये दिए”. | Check cash or the bank first. The receipt requires a separate acknowledgment. Confirming leaves Sunita at ₹1,050. |
| Open **Report → Aaj**. Enter cash 120 and UPI 79.99. Then enter 80. | Receipts total ₹200. The first check is short ₹0.01. The second matches. Dues are ₹4,020 and advances ₹180. Neither check posts a transaction. |
| Open Ramesh Station from the report and correct today's ₹340 to ₹310. | His balance changes to ₹950. Today’s credit changes to ₹310, the shop is owed ₹3,990 and the advance stays ₹180. |
| Open **Parchi → 7 din → Har len-den dekhein**. | Opening ₹500 + credit ₹650 − receipts ₹200 = ₹950. The corrected line is marked. Use **Print / PDF** for the full statement. Save to PDF depends on the device print dialog. |
| Open **Vasooli** and choose the optional ₹0 demo. | The seven-day list has ₹2,320 from Station ₹950, Sunita ₹1,050 and Gupta Ji ₹320. Market remains on hold. Only eligible promises due by today have a reminder preview. Nothing is sent automatically. |

On a supported browser, voice recognition starts only after an explicit tap. The browser may process audio remotely. Use made-up names. If permission is denied, type or use the keypad. A microphone retry clears the previous text. A partial or cancelled transcript cannot be confirmed. **Hindi mein sunein** appears only when the browser reports a local Hindi voice. Playback is optional and stops on dismiss or when the tab is hidden. The separate [recovery pilot](phase-2.md) keeps microphone access disabled. It gets the typed one-line entry, report and statement additions.

## What the numbers mean

- **Aaj**, **Kal**, **7 din** and **30 din** use calendar dates in India. Kal means the previous day. The longer windows include today. An opening due or advance enters the starting figure even when a new account opens during the period.
- An edit reverses and replaces the original entry. The replacement affects its original business day. The report separately counts edits made during the selected window. Cash and bank counts are temporary, reset on a period change or close, and never enter the ledger. Blank means unknown. Enter zero explicitly.
- The check compares owner-counted collections against recorded credit repayments. It has no bank connection and cannot verify a UPI payment. Exclude cash sales, expenses and the till's opening cash. Advances remain separate across people.
- **Sabhi khaate · CSV** exports the selected dates, row numbers, transaction counts and rupee figures for every account. Match numbers against **Sab dekhein** in that same report. The numbers can change when adding accounts. The file contains financial information even with names excluded. It cannot restore a book.
- **Parchi** shows one customer's public name and corrected figures. Numeric names are masked. Private identity labels and notes stay out of the printout, speech and share text. Check public names and recipients yourself. The short share text contains summary totals. The print view includes each current transaction.

## Storage and rollout

| Surface | Storage and scope |
| --- | --- |
| Practice and Classic | Existing local books remain available. Practice and Dukaan share only the Hindi display preference. Classic retains its own settings. |
| Dukaan | Separate `munshi-shop-practice` IndexedDB and update channel on the Pages origin. No backup import, rollback or pilot erase action. Browser data can be lost. Other apps on that origin share its storage boundary. Use fictional data only. |
| Local pilot | `munshi-shop-pilot` stays at `http://127.0.0.1:4174/` with its existing backup, restore, previous-book recovery and separate language preference. No migration is required. |

Wait for **Offline bhi chalega** before testing without a connection. The production service worker caches the build files and install icons. The web app manifest opens Dukaan and includes a shortcut to weekly collections. Installation and shortcuts depend on the browser. After updates, close old tabs and reopen online. If needed, build with `VITE_COLLECTIONS=off` to disable the weekly list, or redeploy the preceding frontend revision to remove the Dukaan entry point. Keep browser storage intact.

## Where to compete

Publisher descriptions checked on 28 December 2026. These describe advertised capabilities and store download bands. They do not measure retention, accuracy or comparative performance.

| Alternative | Published offer | What to test in Munshi |
| --- | --- | --- |
| [Khatabook](https://play.google.com/store/apps/details?id=com.vaibhavkalpe.android.khatabook) | 100M+ Play downloads, reminders, bills and inventory | Time one corrected balance and one customer explanation against an owner's existing method. |
| [OkCredit](https://okcredit.in/pricing) | Listed 30-day options include ₹30, ₹75 and ₹99 | Treat ₹79 as an unanswered pricing question. Keep core entry, corrections and exports available without a pass. |
| [Countr](https://play.google.com/store/apps/details?id=com.storemate_mobile) | Voice credit and payment entries, offline use and WhatsApp reminders | Test same-name ambiguity, speech retries and unresolved transfers. Voice alone is already available. |
| [LekhaBook](https://lekhabook.in/) | WhatsApp voice or text in six listed language options | Measure the effort to open the app and finish the task. Munshi currently focuses on Hindi and Hinglish. |
| [Rokad](https://mykharcha.in/rokad/) | Offline ledger, separate cash and bank figures and customer PDF statements | Compare the time to trace a one-paise discrepancy and explain a corrected transaction. |

The strongest hypothesis is that an owner can catch a wrong account, correct yesterday's figure and explain the result without help. A comparison needs the same tasks, phone and time limits, alternating the order of the two methods. Record attempts, failures and help requests including abandoned trials.

## Remaining evidence

1. Run the [fixed text and guided checks](phase-1.md), then collect real Android voice results in [voice-trial.csv](voice-trial.csv). Keep the [paired timing log](paired-timings.csv) separate. Automated browser speech tests simulate callbacks. They cannot measure accent accuracy, background noise or a device's installed voices.
2. Complete [recovery and independent use](phase-2.md) and [the 21-day log](pilot-21-days.csv) before handling real books. Test loss of connectivity, a device restart and a recovery on a second physical device. Review hosting isolation, consent and deletion before real data is involved.
3. Apply the [weekly use and renewal criteria](phase-3.md) with actual eligible independent owners. Use `npm run pilot:report -- path/to/observations.json` outside the public repository. Free demo starts are excluded from sales. No billing, native release, customer outreach or automatic reminders are enabled by this work.
