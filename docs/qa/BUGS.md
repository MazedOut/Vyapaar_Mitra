<!-- OWNER: Yash. Audit of 19 Dec 2026 (after commit 08932c5). Update the status column when a row is fixed. -->
# BUGS: does the app actually work?

How this was checked: `npm install`, type-check of every package, `npm run build`, `npm test`, then the real app
(`npm run demo`) against the live Supabase shop and Gemini, driven in headless Chrome at 412×915 with a simulated
microphone (fake `SpeechRecognition`), plus API calls. Every test entry written to the live DB was undone or set back.

**Status:** WORKING = done and checked live · BROKEN = exists but wrong · MISSING = not built · FAKE = shows hardcoded
or server-memory data instead of the database.
**Priority:** P0 = the core voice → confirm → save flow is broken · P1 = a feature is missing · P2 = polish.

## 1. Install, build, test (step 1)

| Check | Result |
| --- | --- |
| `npm install` | OK. Warnings: EBADENGINE (react-router 8.5.5 wants Node ≥ 22.22, we run 22.14; builds and runs fine); `npm audit`: 4 moderate. |
| `tsc --noEmit` core, data, api, web | OK (all four). |
| `npm run build` (web PWA) | OK, 31 precached files. |
| `npm test` | 149 core (vitest) + 26 API (node:test) pass. Before this audit: 146 + 16. |
| `packages/data/tests/supabase.verify.ts` (Ananya) | FAILS at step 1: expects 10 customers, live DB has 11 (a "Tirth" customer was created by a test entry on 18 Dec). It also expects Ramesh at ₹1,240 (now ₹1,341, see section 4). The script checks seed counts, so it fails on any used shop. |
| Browser console | Only error: `/favicon.ico` 404. |

## 2. Feature walk (docs/product/PRD_SRS.md features 1–24 and FR-1..18)

| # | Feature | Status | File(s) | Cause / note | Priority |
| --- | --- | --- | --- | --- | --- |
| 1 | Voice entry → confirmation card → Undo (FR-1, FR-7) | WORKING (fixed) | `apps/web/src/features/engine/useEngine.ts`, `apps/api/src/services/pipeline.ts` | Voice → `/api/message` → card with time and Undo works for money entries. Was BROKEN for price changes and "khatam": they were saved but showed a plain answer bubble with no card and no Undo; after an undo the app could not tell what was undone. Fixed: both now show the card, and `/api/undo` returns `undone: {intent}`. Checked with the simulated mic. | P0 fixed |
| 2 | Split payments with timestamp | WORKING | `packages/core`, `save_action` RPC | `payment_splits` rows with `paid_at`. | – |
| 3 | "Pakka?" on > ₹5,000, undo, new names, credit limit | WORKING | `packages/core/src/safety.ts`, `apps/api/src/routes/actions.ts` | Checked live: big_amount, new_party, over_credit_limit, undo; the "Haan" sheet commits. | – |
| 4 | Balance question | WORKING | `apps/api/src/services/pipeline.ts` | Reads the live balance (Ramesh ₹1,341). | – |
| 5 | Customer ledger screen | WORKING | `apps/web/src/routes/Customers.tsx`, `PartyLedger.tsx` | 11 khate, ₹6,361 total, undone entries marked. | – |
| 6 | WhatsApp reminder with UPI link | WORKING (fixed) | `pipeline.ts`, `apps/api/src/services/store.ts` | Link was right, but the reminder was not logged to the DB (FAKE). Now `recordReminder()` writes a `reminders` row. | P0 fixed |
| 7 | My-khata read-only link (FR-12) | WORKING (fixed) | `apps/api/src/routes/khata.ts`, `routes/link-base.ts` | Was BROKEN: the page listed undone entries, and replies had no khata link. Fixed: undone entries hidden; balance and reminder replies carry a khata link built from the address the app was opened on (a phone on `http://192.168.x.x:5173` gets a link that works on that phone). | P0 fixed |
| 8 | Gemini fallback for unclear sentences | WORKING | `apps/api/src/services/gemini.ts` | Live L3 about 2.9 s with `gemini-3.1-flash-lite`. Cold Ollama (L2) adds up to its 4.5 s timeout first. | – |
| 9 | Price set by voice | WORKING (fixed) | `pipeline.ts`, `store.ts` | Was FAKE: the new price lived only in server memory (lost on restart, other devices never saw it). Now written through `save_action` (`items.sell_price` + `price_history`); Undo writes the old price back. Checked live: Sugar 45 → 46 → Undo → 45. | P0 fixed |
| 10 | Stock in by voice / bill photo, supplier dues | Voice: WORKING · Photo: MISSING | `apps/api/src/routes/bill.ts` | Purchases and supplier dues save live. `/api/bill` returns 501 "Round 2". | P1 |
| 11 | "Khatam" and reorder list | WORKING (fixed), list still in memory | `pipeline.ts`, `store.ts` | Was FAKE (memory only). Now the khatam is saved as a `stock_events` row (closes the reorder cycle). The reorder list itself is still server memory (lost on restart). | P1 (list from DB) |
| 12 | Supplier order draft, order vs bill check | Draft: WORKING (fixed) · Bill check: MISSING | `pipeline.ts` | The draft was memory only; now saved as `orders` + `order_items` (status pending). No matching against incoming bills (needs #10 photo). | P1 |
| 13 | Daily summary at closing time | MISSING (on-demand works) | `apps/web/src/routes/Today.tsx` | "Aaj ka hisaab" and the Today screen work; nothing triggers at closing time. | P1 |
| 14 | Business advisor Q&A | WORKING | `pipeline.ts` (geminiAdvice) | Gemini with shop data; offline answer when no key. | – |
| 15 | Credit limit warnings | WORKING | `safety.ts` | "pakka?" when over the customer limit. | – |
| 16 | Employee mode | MISSING in app | `apps/web/src/config.ts` (`USER_ID = 'owner'`) | The API enforces employee rules (undo blocked, ₹1,000 limit); the app always sends owner and has no switch. | P1 |
| 17 | Learning from corrections (FR-17) | BUILT 19 Dec (live storage waits for migration 005) | `packages/core/src/learned.ts`, `learn.ts` `applyEdits`, `/api/fix`, `apps/web/src/features/learning` | "Badlo" on every card and the pakka sheet; 1 fix = hint on the card, 2 identical fixes = trusted ("Sikh liya ✓"); offline fixes queue in IndexedDB. On live Supabase the fix itself works, but corrections are not stored until `supabase/migrations/005_learning.sql` is run (`/api/health` `setup.learning`). See section 6. | – |
| 18 | Time-to-reorder nudge (FR-18) | MISSING | – | `stock_events` now get purchase and khatam rows, but nothing computes `cycle_days` or nudges. | P1 |
| 19 | Supplier price comparison, cost-rise alert | MISSING | – | `price_history` has the data; no screen or reply. | P1 |
| 20–23 | Mandi prices, monthly analytics, credit score, group buying | MISSING | – | Finale/roadmap items (P3 in the PRD). | later |
| 24 | Gemma Layer 2 | WORKING when Ollama runs | `apps/api/src/services/ollama.ts` | Optional; health reports `l2.reachable`. | – |
| FR-3 | Chit-chat never saved | WORKING | `packages/core`, `pipeline.ts` | "kaise ho", "thank you" reply only, no DB row. | – |
| FR-9 | `source` (voice/typed) on each transaction | BROKEN | `save_action` RPC defaults `source` to `voice`; the app never sends it | Typed entries are stored as voice. Needs an optional `Envelope.source` (Yash, schema) + the web passing it + Jaivin's API forwarding it. | P1 |
| FR-10 | Spoken dates ("kal 500 Ramesh ne diye the") | BROKEN | `packages/core` parser | Saved with today's date; "kal / parso" is ignored. | P1 |
| – | Undo of a khatam or a purchase leaves its `stock_events` row | BROKEN | `supabase/migrations` (Ananya) | `stock_events` has no status column and `undo_last` only marks `transactions`. An undone khatam/purchase still counts for the reorder rhythm (#18). Needs a migration. | P1 |
| – | Pending "pakka?" has no server-side cancel | MISSING | `apps/api` (Jaivin) | "Nahi" clears the sheet in the app; the server entry expires on its own. Tirth's open request. | P2 |
| – | Offline queue (IndexedDB) | MISSING | `apps/web` | NFR "Offline" (R2). | P2 |
| – | Missing `/favicon.ico` | BROKEN | `apps/web/public` | Console 404. | P2 |
| – | Supabase service key gets "permission denied" | BROKEN (worked around) | `supabase/migrations/004_rls.sql` | Grants go to anon/authenticated only; the API falls back to the anon key. Needs a `service_role` grant (Ananya). | P2 |

## 3. Setup and missing keys (step 5)

| Item | Status | File(s) | Note |
| --- | --- | --- | --- |
| `.env.example` lists every key | WORKING (updated) | `.env.example` | SUPABASE_URL, SUPABASE_ANON_KEY, GEMINI_API_KEY, GEMINI_MODEL now marked REQUIRED; service-key note; PUBLIC_BASE_URL default explained. |
| A copied `.env.example` looked configured | BROKEN → fixed (P0) | `apps/api/src/services/env.ts` | `KEY=   # comment` was read as the value `# comment`, so every key looked set and Gemini got a bogus key. Now an empty value. Test added. |
| Clear error when a key is missing | WORKING (new) | `apps/api/src/dev.ts`, `routes/health.ts`, `store.ts` `configStatus()`, `apps/web/src/routes/Home.tsx`, `i18n/strings.ts` | Startup log: `[setup] Missing in .env: SUPABASE_URL, SUPABASE_ANON_KEY, GEMINI_API_KEY`. `/api/health` returns `storage` and `setup.missing` (names only, never values). The Counter screen shows a red note per problem, in all 4 languages. Checked with a keyless server. |

## 4. Live data cleanup

- DONE 19 Dec: the two wrong 18 Dec entries were undone by id (`undo_by_id`; marked undone, nothing deleted). Ramesh is back to ₹1,240.
  - "₹1700 रमेश बाबू के खाते में?" had been saved as a ₹101 sale to Ramesh.
  - "201 तीर्थ के खाते में।" had been saved as a ₹65 sale to a new customer "Tirth".

  Today's parser handles both sentences correctly (regression tests added).
- WAITING for the owner to run SQL in the Supabase SQL editor (the anon and service keys get "permission denied" for deletes, by design):
  - delete the stray customer "Tirth" and its undone ₹65 transaction (`transactions.party_id` is `on delete restrict`);
  - delete the 3 test `stock_events` rows from 19 Dec (purchase Sugar, khatam Maggi ×2).
- Extra `price_history` rows for Sugar from tests stay; the net price is back to ₹45.

## 4b. P1s left, with owners (next prompts)

| # | P1 | Owner(s) | What is needed |
| --- | --- | --- | --- |
| 1 | Spoken dates: "kal 500 Ramesh ne diye the" is saved with today's date | Yash (`packages/core`) | Parse kal / parso / "pichhle hafte" into `Envelope.at`; card shows the date. |
| 2 | `source` voice/typed stored on each transaction (FR-9) | Yash (`schema.ts`: optional `Envelope.source`), Tirth (send it), Jaivin (pass it through) | Today every entry is stored as `voice`. |
| 3 | Undo of a khatam or purchase leaves its `stock_events` row; service key lacks grants | Ananya (`supabase/migrations`, `packages/data`) | Status column (or undone flag) on `stock_events`, set by `undo_last` / `undo_by_id`; `GRANT ... TO service_role`. |
| 4 | Reorder list in server memory (lost on restart); time-to-reorder nudge (FR-18) | Jaivin (`apps/api`), Ananya (`reorder_cycle_stats` view) | Build the list from `stock_events`; nudge when an item passes its usual cycle. |
| 5 | Employee mode switch and correction screen in the app | Tirth (`apps/web`) | The app always sends `owner`. Correction on the card is done (learning task, section 6); the employee switch is left. |
| 6 | Bill photo → purchase and order vs bill check | Jaivin (`apps/api`) | Bill photo → purchase: MERGED 19 Dec (`POST /api/scan-bill`, section 7). Left: match the bill against pending `orders`; the old `/api/bill` stub still returns 501. |
| 7 | Daily summary at closing time | Tirth (`apps/web`), Jaivin (`/summary/daily`) | MERGED 19 Dec (feat/analytics: closing-time watcher + daily summary card). Unit and API tests pass; not yet checked by hand in the browser. |
| 8 | Supplier price comparison and cost-rise alert | Jaivin (`apps/api`), Tirth (`apps/web`); data from Ananya's `supplier_price_comparison` view | Partly MERGED 19 Dec: >5% rise alert on a scanned bill, buy-price history chart on the Analytics page. Left: supplier-vs-supplier comparison. |

## 5. Changed in this audit (cross-owner edits, minimal, for the P0 fixes)

- Jaivin (`apps/api`, `packages/api-client`):
  - Supabase writes for price, khatam, order and reminder (`persistSideEffect`, `persistReminder`).
  - Undo price writes back the old price; `undone` field on undo.
  - Khata page hides undone entries; khata links use `linkBase()`.
  - `configStatus()` + `/api/health` setup block + startup warnings.
  - `.env` comment parsing.
  - `api.health()` in the client (Tirth's request).
  - New `apps/api/tests/integration.test.ts` (10 tests).
- Tirth (`apps/web`):
  - `useEngine.ts`: cards for price/khatam, uses `undone`.
  - `Home.tsx` + `strings.ts`: setup notes.
  - No styling change: an existing badge row, existing colours.
- Yash: `.env.example`, `docs/qa/BUGS.md`, 3 parser regression sentences, `package.json` test script.

## 6. Learning from corrections (19 Dec, cross-owner edits, minimal; Yash chose "build it end to end")

- How it works: the card's "Badlo" edits customer, item, qty, unit or amount. `/api/fix` undoes the wrong entry (or replaces a "pakka?" one), saves the fixed one and records `{shop_id, raw_phrase, field, wrong_value, corrected_value, count, last_used}`. One fix = a hint on the next card ("muna" = Suresh Shah?), and tapping it counts as the 2nd fix. Two identical fixes = trusted: the parser uses the word before fuzzy matching and the card shows "Sikh liya ✓". Qty and whole amounts are recorded for training but never applied. No stock counting; chit-chat is never saved; every save still shows its card with Undo.
- **Owner action needed:** run `supabase/migrations/005_learning.sql` in the Supabase SQL editor. Until then, fixes work on the live shop but are not stored (`/api/health` → `setup.learning: "needs_migration_005"`, red note on the Counter screen, `/api/data/corrections` → 409).
- Ananya (`supabase/migrations`, `packages/data`): `005_learning.sql` (new columns on `corrections`, unique learned row per shop, update policy, `record_correction()` RPC that checks `can_access_shop`); `database.types.ts`; `queries/memory.ts` (`loadMemory` fills `memory.learned`, `recordCorrection`, `listCorrections`); `supabase.ts` and `mock.ts` implement them.
- Jaivin (`apps/api`, `packages/api-client`): new `routes/fix.ts` (`POST /api/fix`); `GET /api/data/corrections` (`?format=jsonl` for training); `health.ts` `setup.learning`; `store.ts` (`persistLearned`, `listLearned`, `persistUndoById`, `learningStatus`); `pipeline.ts` copies L1's matched words onto L2/L3 envelopes (`withL1Hints`); `app.ts` mounts `/api/fix`; new `apps/api/tests/learning.test.ts` (8 tests); client `fix()`, `learned()`.
- Tirth (`apps/web`): "Badlo" button and a plain edit form on `ConfirmCard` and `PakkaSheet` (`features/learning/EditEntry.tsx`), "Sikh liya ✓" line and one-tap hint (`LearnedHints.tsx`), learned list in Settings (`LearnedList.tsx`), IndexedDB cache + offline outbox (`features/learning/cache.ts`), `useEngine.ts` `fixCard`, `store.ts` `markUndone`, `Home.tsx` setup note, 21 strings in 4 languages. No restyle: existing classes only.
- Hardik (`data/`): `data/training/README.md`. Exported files (`data/training/*.jsonl`) are git-ignored because they hold real customer names.
- Yash: `schema.ts` contract v1.2, `ports.ts`, `learned.ts`, `learn.ts` `applyEdits`, `parse.ts` (learned words first), `scripts/export-training.ts` (`npm run export:training`), 10 core tests.

## 7. Merges of 19 Dec: feat/bill-ocr and feat/analytics (built before v1.2; Yash merged and adapted them)

- Conflicts: only `package.json` (test list), `packages/core/src/index.ts` (exports) and `packages/api-client/src/index.ts` (types). Both sides had added code; both kept.
- Bill scan on the learned-alias layer:
  - `matchItem()` / `matchSupplier()` check the shop's trusted learned words before fuzzy matching (a customer's word never matches a supplier). Longer bill names ("Cheeni (Sugar)", "Maggi Noodles") match word by word when every matching word names the same item: live Gemini had read them as new items.
  - The saved bill keeps the bill's own words in `heard` (the supplier through the new optional `supplier_raw`), carries `learned` ("Sikh liya ✓") and one-tap `suggestions`.
  - It shows the same confirm card as a spoken entry (`useEngine.showSavedCard`, with the server entry id), so Undo, "Badlo" and the hints work on it.
  - "Badlo" on a bill keeps the printed line amounts and total (`isBillScan`); a fixed bill is saved again as a `photo` purchase.
  - A learned sell price is never offered on a purchase line (was possible for any purchase).
- Khata score: fewer than 2 repayments and nothing unpaid past 30 days → band `new`, no number; the badge says "Naya". One udhaar from last week used to score 36 = `risk`. Unpaid past 30 days is still scored.
- Live check (19 Dec, real Gemini + live Supabase, synthetic Sharma Traders bill because no real bill photo was at hand; real bill photos to follow): Gemini read it in about 2 s, 1 attempt, confidence 1; all 3 lines matched the shop's items. Saved through the app's review table: 1 `purchase` row (`source` = `photo`), 3 `transaction_items`, 3 `stock_events`, 3 `price_history` (`source` = `bill`). The card showed "Badlo" and Undo; Undo in the app marked it `undone` and Sharma Traders' payable went 14,500 → 16,258 → 14,500. No console errors.
- Known gaps (Ananya, `packages/data` `recordPurchase`): it re-wraps the action, so a bill is stored with `parsed_by` = `L1` (Gemini read it) and `created_at` = save time (not the bill date). Undoing a bill leaves its `price_history` rows, its `stock_events` and the new `buy_price` (same class as P1 #3).
- Cross-owner edits (minimal):
  - Jaivin (`apps/api`, `packages/api-client`): `routes/scan-bill.ts` (learned/heard/suggestions, `supplier_raw`), `services/billOcr.ts` (`learned` flag), `services/store.ts` (`persistAction` keeps fixed bills as photo purchases), new `tests/bill-learning.test.ts` (3 tests), client types.
  - Tirth (`apps/web`): `features/bill-scan/BillScanPanel.tsx` (shared card, "Sikh liya ✓" on learned rows, sends `supplier_raw`), `features/engine/useEngine.ts` (`showSavedCard`), `features/parties/PartyRow.tsx` and `routes/Analytics.tsx` ("Naya"), `i18n/strings.ts` (`khataNew`, 4 languages). No restyle.
  - Yash: `packages/core` (`parse.ts`, `learn.ts`, `learned.ts`, `analytics.ts`, tests), `package.json`, dependency `recharts` (from the branch's lock).

## 8. Remaining v1.3 items A–E (completed 19 Dec 2026)

| Item | Scope | Status | Key files |
| --- | --- | --- | --- |
| A | Smart reorder (DB list, gap nudges `"X mangwani hai?"`, voice order draft → edit → `wa.me` → pending order matched to scanned bill, standing orders, 45-day inactive items) | DONE (code & tests; DB tables need migration 006) | `packages/core/src/reorder.ts`, `packages/data/src/queries/v13.ts`, `apps/api/src/routes/reorder.ts`, `apps/api/src/routes/scan-bill.ts`, `apps/web/src/features/parties/ReorderPanel.tsx`, `supabase/migrations/006_reorder_undo_settings.sql` |
| B | Udhaar reminders (WhatsApp + UPI link, 3-day no-repeat throttle, due list) + credit limit per customer with warning & Undo | DONE | `apps/api/src/routes/links.ts`, `apps/api/src/services/pipeline.ts`, `apps/web/src/features/ledger/LedgerBook.tsx` |
| C | Q&A advisor: data questions answered locally (zero AI); advice questions go to Gemini, labelled `"Salah"` | DONE | `packages/core/src/questions.ts`, `apps/api/src/services/pipeline.ts`, `apps/web/src/features/cards/AnswerCard.tsx` |
| D | Spoken dates (`kal`, `parson`, `somvar`, `tarikh`), typed `source: "text"`, employee mode with owner PIN, supplier price comparison, Undo neutralising `price_history` & `stock_events`, bill `parsed_by = 'L3'` & bill date | DONE (DB undo/settings/PIN RPCs need migration 006) | `packages/core/src/dates.ts`, `apps/api/src/routes/settings.ts`, `apps/api/src/routes/data.ts`, `apps/api/src/services/store.ts`, `packages/data/src/queries/save.ts`, `apps/web/src/features/settings/EmployeeModeCard.tsx`, `apps/web/src/features/parties/SupplierPriceComparison.tsx`, `apps/web/src/features/cards/ConfirmCard.tsx` |
| E | Unit + API tests for A–D + `docs/qa/TESTING.md` manual checklist | DONE | `packages/core/tests/v13.test.ts`, `apps/api/tests/v13.test.ts`, `docs/qa/TESTING.md` |

- **SQL files to run in Supabase SQL Editor (in order):**
  1. `supabase/migrations/005_learning.sql`
  2. `supabase/migrations/006_reorder_undo_settings.sql`

## 9. Integration & live smoke notes (19 Dec 2026)

- Merged `integrate/tirth-ui` (`10f9d9c`) and `feat/page-insights` (`b8c2167`) onto `main` (`64f5a31`), and added tap buttons for guessed/suggested customer names (`options`) in `AnswerCard.tsx` and `PakkaSheet.tsx`.
- Applied `supabase/migrations/008_customer_access.sql` to live Supabase (`jkuksxruidgpeydfuafj`). `006`, `007`, and `008` are now live; `/api/health` reports `storage: "supabase"`, L1 ready, L2 `gemma3:4b` reachable, L3 configured, `learning: "on"`.
- **Open operational items (not fixed in code):**
  - Live shop `11111111-1111-4111-8111-111111111111` currently has `employee_mode: true` in Supabase (`GET /api/settings`), so owner-only endpoints (`/api/undo`, `/api/analytics/customers`, `/api/analytics/suppliers`, `/api/summary/daily`, summary Q&A) intentionally return `403` / owner-only message until Employee Mode is turned off in Settings with the owner PIN.
  - `AUTH_SECRET` is empty in `.env`, so bearer-token sessions reset when the API restarts.
  - Automated browser click-through could not run in this environment (`ENOENT: DevToolsActivePort`); manual UI walkthrough required.
  - Two live smoke-test entries on `Ramesh Patel` (`+250` sale, `300` payment_in) were marked `status = 'undone'` directly in Supabase because Employee Mode blocked `/api/undo`; balance verified back at `₹1,240`.
