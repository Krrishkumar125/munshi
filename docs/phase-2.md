# Phase 2 · One recoverable book

Use fictional accounts only. The pilot runs independently of the [public practice app](https://krrishkumar125.github.io/munshi/). The mobile voice trial, shop visits, payments and retention checks have no recorded results. Keep the paper book authoritative.

## Open the pilot

From the repository root with Node 22, run `npm ci` once and then `npm run pilot`. Open [http://127.0.0.1:4174/](http://127.0.0.1:4174/) on the same computer. Keep the port dedicated to this pilot. Reusing an origin gives another app on that origin access to the same browser storage. A different port, localhost hostname, embedded frame or Pages URL cannot open this pilot. The command builds and serves static assets on loopback. It starts no database server. The Pages workflow still publishes only `frontend/dist`.

The first load needs the local preview running. Wait for **Offline bhi chalega**. The service worker caches the application files. Revisits can work offline while that cache and browser profile remain available. Data is local to this browser profile. Another browser, clearing site data, an incognito window ending, storage eviction or a lost device can make the book unavailable. A new profile starts with the demo. Check the shop and totals before entering anything.

## Four-minute walkthrough

1. Find **Ramesh**. The private tags **Station** and **Market** distinguish two accounts. Open Station. Its ₹500 opening plus ₹340 credit less ₹200 received leaves ₹640. The ₹680 for Market is separate.
2. Select the pencil next to ₹340. Enter 310. The review removes ₹340 and adds ₹310. Confirm once. The new balance is ₹610. Expand **Sudhaara** to see the old amount. The edit applies on the original day and changes later running balances.
3. Select **Vaada ya niji note likhein**. Record a promise, pause or dispute. It never posts a payment. Choose **Paise mile** only when cash or bank credit has been verified. A screenshot does not establish receipt. A repeated amount within five minutes needs a separate acknowledgement.
4. Select **Parchi**. Switch among today, seven days and a custom range. Preview exactly one account. **Copy karein** copies the prepared text. If clipboard access fails, select the text manually. On a supporting browser the share button opens the system picker only on request. Cancel to test. No delivery status or receipt is inferred.
5. Open **Backup**. Download a JSON file and store it privately. Rehearse a restore in a clean browser profile. Compare the shop, each customer, count and amount before switching. **Pichhli bahi lautaayein** swaps back to the previous book. Only one previous book is kept. Download first if that copy matters.
6. **Nayi bahi** starts a blank fictional shop. **Naya khata** adds a public nickname, optional private label and opening due or advance. Tap an account name to update its public nickname or private label. Opening money is separate from new credit. **Bahi mitaayein** requires explicit confirmation and clears the current and previous pilot books and intent records. The Classic book, app cache, language selection and downloaded files are separate.

## What the pilot stores

- A versioned IndexedDB database holds an active book, one rollback copy after a switch, a revision and committed intent identifiers. The language preference is independent. No Classic storage is read. A second tab gets a refresh warning where broadcasts work. The transaction itself always checks the expected revision and adds a unique intent, including when broadcasts are unavailable.
- Money is stored in positive integer paise. Opening due, opening advance, sale on credit and verified payment have different meanings. A correction appends a linked reversal and replacement in one transaction. Existing history remains available. Indian calendar days use Asia/Kolkata. A promise date is explicit. Last activity never sets a due date.
- Import reads an owner-selected raw Classic v1 book, its statement JSON wrapper or a v2 backup. It checks identities, counts, amounts, dates, corrections and totals. Legacy movements keep their original kinds. A v1 credit is not guessed to be an opening. Raw notes, aliases, run history and provider settings are dropped. V1 names become public names, so check them before sharing. Numeric names are masked in statements. V2 keeps private labels and follow-ups for recovery.
- The maximum file size is 5 MiB. Writes reserve room for a future export. V2 includes an integrity checksum for accidental changes. It provides no encryption or proof of authorship. Local data and downloaded JSON can be read by people with access to the browser profile or file. Use trusted files only. The statement omits labels, notes, other accounts and detailed history. Clipboard and operating system share features can put text outside the app.
- If storage is denied or full, fix the local storage issue. A failed transaction never reports success. Reload stale tabs before retrying. An unreadable stored book must be investigated before clearing anything. Use a separate clean profile with a known-good backup to check recovery. There is no remote recovery service.

## If the screen or file looks wrong

- **Another tab changed the book.** Reopen it when prompted. Check the account and its last entry before retrying. The pilot hides the obsolete view and checks the stored revision and book again before a copy, share or download, including when tab notifications are unavailable.
- **An import is refused.** Check the file, date and device clock. Entries after today in India cannot be selected for restore. Classic needs a shop name and consistent customer identities. When supplied, its summary balances and last entry timestamps must match the entries. Reimporting the same unchanged export preserves the previous book.
- **Only one stored copy is readable.** Leave the original profile intact. Use the recovery screen to download the readable copy. Keep the file private. Restore it in a separate clean profile on the pilot origin. Compare every account and the last known transactions. A previous copy can lack more recent entries.
- **Neither copy is readable or the active record is missing.** Stop entering data. Keep the affected profile intact and rehearse recovery from a separate verified backup. The app cannot reconstruct a missing transaction. If the browser removes the entire database, the next visit can look like a first visit with a demo book.

## Verification

Run `npm run typecheck`, `npm test`, `npm run eval`, `npm run build`, `npx playwright install --only-shell chromium` and `npx playwright test`. The two preview servers use different ports. The browser checks use disposable profiles with fictional data.

[Fixed Classic file](../tests/fixtures/pilot-v1.json) → v2 → fresh-profile export. Compare the entire book, including event and customer IDs. Ignore the envelope creation time when comparing independent exports.

| Account ID | Event IDs | v1 | Converted | After restore |
| --- | --- | ---: | ---: | ---: |
| station | one, two, three | ₹640 due | ₹640 due | ₹640 due |
| market | four | ₹60 advance | ₹60 advance | ₹60 advance |
| Both | 4 records | ₹640 due, ₹60 advance | ₹640 due, ₹60 advance | ₹640 due, ₹60 advance |

The [ledger checks](../tests/pilot.test.ts) cover money, the two midnight boundaries, private statements, ID validation, file damage and correction pairs. [Browser checks](../e2e/pilot.spec.ts) exercise the actual file picker, download, fresh-profile equality, interruption after a write request, offline cache, cross-tab races, double clicks and sharing fallbacks. [Storage checks](../e2e/pilot-storage.spec.ts) include quota failure, denied access, schema upgrade and stale review. Simulated errors and Chromium viewport sizes cannot establish durability on physical Android devices.

Additional regression checks use disposable data.

| Scenario | Expected outcome |
| --- | --- |
| Reverse the Classic fixture's input order | Station shows ₹500 → ₹840 → ₹640. Correcting ₹340 to ₹310 produces ₹500 → ₹810 → ₹610. |
| Miss notifications and try an old statement after a balance change | The tab prompts for a reload before any clipboard, share or download action. |
| Corrupt only the current or only the previous copy | The healthy copy exports and can be parsed. Reloading shows recovery again and leaves both records untouched. |
| Search for a private label and open a new account | The public name starts empty. The Hindi demo also rejects labels that would make the two profiles look identical. |
| Use a long Hindi shop name and ₹99,99,999.99 at 320 px | The total stays on one line alongside a reachable customer list. |

## Keep the field decision separate

Before inviting owners, complete the [Phase 1 field checks](phase-1.md), test on real phones and review a dedicated HTTPS origin, storage limits, browser permissions, recovery and privacy. Pause for any unexplained discrepancy, exposure or failed recovery. The local build is a rehearsal. No public hosting, payments, owner outreach, model calls, paid speech or subscription flow are enabled here.

After those checks, use a private copy of the [blank observation sheet](pilot-21-days.csv). Keep completed logs outside Git. Include all ten eligible invitations and refusals, using anonymous codes. Offer everyone free self-service or optional ₹299 assisted setup with up to five starting balances, nicknames, a restore rehearsal and one follow-up. Owners enter information on their own device. Never collect their book. Time setup against 20 minutes, track sales and follow-up time, and deduct refunds. No offer has been made and no revenue is assumed.

Observe days 1, 7 and 21. Repeat use means independent activity on three distinct days including one in days 15–21 and a correct statement. Count all ten invitations, then paying owners separately. Label self-reports. Continue the service only with at least four retained full payments, at least three paying repeat users and no unresolved discrepancy. With two or three payments, test one objection within the budget. With zero or one, stop the setup offer. A separate feature test needs six independent repeat users and three requests for the same recurring help. No renewal or collections automation is part of this change.
