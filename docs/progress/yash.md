<!-- OWNER: Yash. Only Yash (or Yash's agent) edits this file. Update before every commit. Newest entry on top. -->
# Progress: Yash

## Now
- Working on: reverted the strict parser fixes (19 Dec, see below); kept Gemma/Gemini. Earlier: merged feat/bill-ocr and feat/analytics onto v1.2, khata score 'new' fix. Details in `docs/qa/BUGS.md` section 7. Waiting for real bill photos to re-run the live bill test.
- Next (P1s, one prompt each): spoken dates ("kal"); `source` voice/typed (needs optional `Envelope.source`); `stock_events` undo + `service_role` grant (requests for Ananya); reorder list from the DB + reorder nudge (FR-18); employee switch in the app (Tirth); order vs bill check (Jaivin); supplier-vs-supplier price comparison; `recordPurchase` keeps the bill's layer and date (Ananya). Later: fine-tune on `data/training/*.jsonl` (not now).
- Blocked by (owner runs SQL in the Supabase SQL editor; keys get "permission denied"): (1) `supabase/migrations/005_learning.sql`, until then live corrections are not stored; (2) the cleanup SQL deleting the stray customer "Tirth", 3 test `stock_events` rows and the synthetic bill test's rows. P1 owners: `docs/qa/BUGS.md` section 4b.

## Docs update 29 Dec (own files only: README.md, REQUIREMENTS.md)
- Done: migration 008, `AUTH_MODE` and `AUTH_SECRET` documented; clone steps, status, test counts and team added to the README. No code or contract change.
- Next: unchanged, see "Now". Blockers: unchanged.

## Revert strict parser, keep Gemma/Gemini (19 Dec; cross-owner edits: apps/api pipeline.ts + tests, apps/web AnswerCard/PakkaSheet/store/useEngine, packages/api-client)
- Done: L1 parser back to 572712e (parse.ts, questions.ts, safety.ts, pipeline.ts): fixes 1, 2, 3, 5 undone. Removed the "khate me nahi mila" / guessed-name tap buttons (a3a1d5f: options, pickNameOption, pendingOptions). Kept fix 4 (L2 Gemma: ollama.ts, prompts.ts, warm-up), Gemini/L3, Tirth login/UI, page analytics. Golden set and inputs back to the 183 pre-fix cases; core fix tests removed, API fix tests keep only the L2 block.
- Checked: npm test (core 234, API 92) and npm run build pass. Demo app (headless Chrome, simulated speech): live text shows under the orb while speaking; "Ramesh ne 300 diye" saves, "Sita ko 2 kilo cheeni udhaar" and "Pappu 500 de gaya" ask "Naya naam … Save karu?", "kitna udhaar baaki hai" answers; no screenshot/attach text.
- Open: golden 182/183, 0 unsafe writes. AI-181 "paid Sharma 2000" now goes to L2, Gemma returns a split that does not add up, so it asks "pakka?" (safe, but the golden expects a direct save). Fix in L2 split repair if wanted.

## AI test run fixes 19 Dec (REVERTED except fix 4, see above; branch fix/parser-safety; cross-owner edits in apps/api: pipeline.ts, ollama.ts, prompts.ts, dev.ts, tests)
- Done (each with tests + golden check): 1 shop-wide dues questions ("kitne saare logon ka udhaar", "kitne suppliers ko dena hai") answered from local data; 2 amount + payment verb is a payment, not a balance question ("hisaab chukane ke liye teen sau de gaye"); 3 unknown names go to L2/L3 first, then "nahi mila" + 2 name buttons (`options` on /api/message, the web does not render them yet); 4 L2 Gemma warmed + kept loaded, 4 s cap, L2-only prompt with examples, Ollama JSON-schema format, repairs, exact invalid fields logged, grounded amounts; 5 negation / "kal dega" / ₹0 / minus never saved on any layer (core `entryBlock`, `amountSaid`).
- Tests: 320 core + 100 API; golden set tests/golden/golden.json (264 cases) via `npx tsx scripts/ai-test-run.ts --golden-check`.
- Not done: the rest of the report's FAILs (saadhe/paune, rambling sentences grabbing items from words like "lo"/"akar", "likh lo" with payments, "Gupta ji se", "2 klo", order-draft lines read as edits, "is hafte kitna becha"). A tested-but-ungated patch exists locally; redo next. Before/after report not written: Gemini free-tier daily quota (500/day) ran out mid-run, re-run after it resets.

## Merges 19 Dec: feat/bill-ocr, feat/analytics (my branches; cross-owner edits in docs/qa/BUGS.md section 7)
- Bill scan now uses the learned-alias layer: `matchItem()` / `matchSupplier()` check trusted learned words first, longer bill names match word by word. A bill save is the same card as a spoken entry (Undo, "Badlo", "Sikh liya ✓", hints); "Badlo" keeps the printed amounts.
- Khata score: little history (fewer than 2 repayments, nothing unpaid past 30 days) → `new`, badge "Naya", no number.
- Tests: 193 core + 51 API; tsc core/data/api/web OK; build OK. Live: synthetic bill through the app on real Gemini + Supabase, saved, then undone (docs/qa/BUGS.md section 7).

## Learning 19 Dec (integrator exception, "build it end to end"; cross-owner edits listed in docs/qa/BUGS.md section 6)
- Contract v1.2 (optional, backward compatible): `Envelope.learned?`, `Envelope.suggestions?`, `ShopMemory.learned?`, new ports methods. See `docs/core/README.md`.
- Card "Badlo" → `/api/fix` → the wrong entry is undone, the fixed one saved, the correction counted per shop. 1 fix = hint, 2 identical = trusted ("Sikh liya ✓"). Learned unit and price: "ek packet doodh" = ₹30. Offline fixes wait in IndexedDB and are sent when the net is back.
- `npm run export:training` writes `data/training/corrections-<shop>-<date>.jsonl` (phrase → Envelope, git-ignored).
- Verified: 173 core + 34 API tests; headless Chrome on demo data (manual fix, hint tap, "Sikh liya ✓", offline outbox 1 → 0, pakka sheet edit, Settings list); live `/api/fix` on Supabase moved ₹200 Meena → Suresh and was undone (balances back to 420 / 680).

## Audit 19 Dec (cross-owner edits, minimal, all for P0 fixes; details in docs/qa/BUGS.md section 5)
- Jaivin (`apps/api`, `packages/api-client`): price, khatam, order and reminder now saved to Supabase (were server memory only); undo of a price writes the old price back; `/api/undo` returns `undone: {intent}`; khata page hides undone entries; khata links follow the address the app was opened on (`routes/link-base.ts`); `/api/health` names missing keys (`setup.missing`, never values) and the API logs them at startup; `.env` lines like `KEY=   # comment` are now empty (a copied `.env.example` used to look configured); `api.health()` in the client; new `apps/api/tests/integration.test.ts` (10 tests).
- Tirth (`apps/web`): price and khatam get the confirmation card with time and Undo (FR-7); undo uses the server's `undone`; Counter screen shows a red setup note when Supabase or Gemini keys are missing (4 languages). No styling change.
- Mine: `docs/qa/BUGS.md`, `.env.example` (required keys marked), 3 parser regression sentences from the live bugs, `npm test` runs the new API tests.

## Integration 18 Dec (integrator exception, all logged here)
- Merged: PR #3 Ananya (Supabase DB), branch `hardik` (pitch sync, after PR #1), Tirth's web redesign (pushed to main), PR #2 Jaivin (API, L2/L3, links). No merge conflicts.
- Cross-owner fixes (minimal, each its own commit marked "integrator fix"):
  - `packages/data/src/mock.ts` (Ananya): `createMockData({ seed })` with opening balances that mirror `seed.sql`.
  - `apps/api` (Jaivin): store uses Ananya's `@vyapaar/data` (Supabase) with a 4 s connection check and automatic fallback to the seeded demo shop (`DATA_MODE=auto|supabase|demo`); new read routes `/api/data/*`; khata page and health use the active data source; order draft converts bori/peti before pricing (was ₹42/bori); offline advice from shop data when Gemini is missing; startup log shows the data mode; `@vyapaar/data` dependency.
  - `packages/api-client` (Jaivin): `createRemoteData()` DataPort over `/api/data/*`.
  - `apps/web` (Tirth): every message goes through `/api/message` → `/api/confirm` → `/api/undo`; all screens read through the API; answer cards show WhatsApp, UPI and khata buttons; new strings (4 languages).
- Mine: `npm run demo` (`scripts/demo.mjs`), `npm test` also runs the API tests, `.env.example`, `docs/DEMO.md`, parser fixes from Hardik's list (47/48 of his sentences, was 32/48).
- Verified in headless Chrome at 412×915 and 1366×768: demo lines a–f, Undo, reminder, order draft, all 5 screens; no app console errors.
- Known issues: Supabase path not run against the live DB here (no keys); voice could not be tested headless (it calls the same `processInput` as typing); the phone mic needs https or localhost.

## Contract changes (v1.1, all optional and backward compatible: pull main, nothing to fix)
- `Envelope.at?` and `Split.paidAt?`: ISO timestamps (L1 always sets both).
- `PartyRef.heard?` and `ItemRef.heard?`: the words that were matched, for corrections.
- `ports.ts`: new `Correction` type and optional `DataPort.saveCorrection?(c)`.
- New exports: `isSaved`, `isQuestion`, `SAVED_INTENTS`, `undoEnvelope`, `cardTime`, `learnFromCorrection`, `toBaseQty`, `PACK_SIZES`, `ParseContext`.
- Full reference: `docs/core/README.md`.

## Notes for teammates (suggestions only; your files, your call)
- Tirth: `ConfirmCard` could show `cardTime(env)` (the entry's own time) and use `undoEnvelope(memory)` for Undo, which asks "pakka?". `useEngine` could use `isSaved(env)` instead of its own SAVED set.
- Ananya: map `Split.paidAt` → `payment_splits.paid_at` and `Envelope.at` → `transactions.created_at`; implement `saveCorrection` when the `corrections` table is ready (also persist the learned aliases).
- Jaivin: `apps/api` has no `tsconfig.json`, so `tsc -p apps/api` cannot run (it type-checks clean with the base config). Keep running `safetyCheck` on L3 output.
- Everyone: `npm install` warns that react-router 8.5.5 wants Node ≥ 22.22; we are on 22.14 and it builds and runs fine.

## Log
<!-- YYYY-MM-DD HH:MM · what was done · files touched · contracts used -->
- 2026-12-19 11:20 · Merged feat/bill-ocr and feat/analytics; bill matching on learned words + word by word; bill saves on the shared card; "Badlo" keeps bill amounts; no sell-price hint on purchases; khata 'new'. Live synthetic bill on Gemini + Supabase (saved, undone). 193 core + 51 API green. · packages/core, apps/api, packages/api-client, apps/web, package.json, package-lock.json (recharts), docs/qa/BUGS.md · no contract change (new optional exports only)
- 2026-12-19 10:59 · Learning from corrections end to end (FR-17): core alias layer + learned units/prices, `/api/fix`, corrections list and JSONL export, migration 005, card edit + "Sikh liya ✓" + hint, IndexedDB cache and outbox, Settings list. Tests 173 core + 34 API green; tsc core/data/api/web OK; build OK; browser run on demo data OK. · packages/core, packages/data, supabase/migrations/005, apps/api, packages/api-client, apps/web, scripts/export-training.ts, data/training/README.md, docs/qa/BUGS.md · schema.ts, ports.ts v1.2
- 2026-12-19 10:34 · Live cleanup: undid the ₹101 and ₹65 entries by id (Ramesh back to ₹1,240). P1 list with owners in `docs/qa/BUGS.md` 4b. Pulled Hardik's PR #4 (rebase clean); 163 core + 26 API green. · docs/qa/BUGS.md, docs/progress/yash.md · no contract change
- 2026-12-19 10:28 · Audit of the whole app against PRD_SRS: `docs/qa/BUGS.md` (feature table, step-1 errors, live data notes). Fixed the P0s (see Audit 19 Dec). Checked live in headless Chrome with a simulated mic on the live Supabase shop: price card + Undo (DB 45 → 46 → 45), khatam card + Undo, balance with a khata link on :5173, khata page without undone entries, setup notes with a keyless server. Tests: 149 core + 26 API green; tsc core/data/api/web OK; build OK. · docs/qa/BUGS.md, .env.example, package.json, packages/core/tests, apps/api, packages/api-client, apps/web (engine, Home, strings) · no contract change
- 2026-12-18 18:50 · Live keys on the demo laptop (`.env`, not committed). Supabase live via the anon key (service key lacks GRANTs; request for Ananya in docs/DEMO.md); server retries once before falling back and caches shop memory 30 s. Gemini via `gemini-3.1-flash-lite` (3.8-flash hung). Gemma `gemma3:4b` reachable. Parser: verbs never match items ("de gaye" was a Colgate sale on the live shop). Flows a–f verified in the browser on the live DB; test entries undone. 146 core + 16 API tests green. · packages/core, apps/api/src/services/store.ts, docs/DEMO.md · no contract change
- 2026-12-18 18:15 · Integration for the 7 PM demo: merged all PRs and branches; app → API → L1 → L2 Gemma → L3 Gemini → validation → Supabase (auto fallback to seeded demo) → card; `npm run demo`; `docs/DEMO.md`; parser chit-chat guard + Hardik's words (47/48). Tests: 145 core + 16 API green; build OK; flows a–f verified in a browser. · see Integration section above · no contract change
- 2026-12-18 16:20 · Role swap: Jaivin now owns backend + AI (`apps/api`, `packages/api-client`, `docs/api`, Gemini/Gemma, WhatsApp/UPI links); Hardik owns pitch, demo, test data (`data`, `docs/pitch`). Updated TEAM_TASKS, PRD_SRS team sections, CODEOWNERS, scripts/ownership.json, docs index/README, OWNER header comments, progress and request files. Names and ownership only, no code logic. · root files, docs, OWNER comments · no contract change
- 2026-12-18 15:50 · Core engine for the demo. Parser: Gujarati "ne"/"e"/"pase thi" direction, glued Gujarati postpositions and honorifics (રમેશને, Rameshbhai), Hindi and Gujarati number words (pandar hajar, panch so), bori/peti pack sizes with purchase totals from buy price, "X khatam" for unknown items (asks pakka), price update with "ab", "do maggi" = 2, Gujarati undo words. Timestamps on envelope and splits. "pakka?": new_item rule, SRS wording with the amount and name. Undo: `undoEnvelope`. Memory: index refreshes when aliases change (learned alias works on the next sentence), `learnAlias` moves wrong aliases, `learnFromCorrection` returns a `Correction`. Tests: 72 core sentences (every demo sentence in Hinglish, Hindi, Gujarati) + 25 engine tests + 1 team sentence = 98 green, median 0.3 ms. · packages/core/**, docs/core/README.md · schema.ts, ports.ts v1.1
- 2026-12-18 15:35 · Repo setup: `npm install`, `npm test` (24/24), `npm run build`, `/api/health` ok; git on `main`; `.gitignore` (build output, env files, logs) and `.gitattributes` (LF everywhere); first commit "chore: initial Vyapaar Mitra skeleton". No secrets in the tree. · root files
