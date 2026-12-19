<!-- OWNER: Hardik. Only Hardik (or Hardik's agent) edits this file. Update before every commit. Newest entry on top. -->
# Progress: Hardik
Area (since 18 Dec role swap): pitch, demo and test data: `data/**`, `docs/pitch/**`, phone QA.

## Now
- Working on: Pulled v1.3 `origin/main` (`8ef1293`) + applied Hardik QA patch (**102 parser cases: 91/102 strict, 52 E2E cases** incl. `TC-49`–`TC-52`). Verified `npm test` on `8ef1293`: **246/246 core + 60/60 API = 306/306 passing** (L1 parser `183` sentences = `92` core + `91` team, median **0.23 ms**).
- Next:
  1. Walk `TESTING.md` + physical 2-phone Android Chrome HTTPS QA (`TC-39`–`TC-40`, `docs/pitch/phone-qa.md`) once migrations `005_learning.sql` and `006_reorder_undo_settings.sql` run in Supabase.
  2. Call 2 kirana owners to fill `docs/pitch/shopkeeper-quotes.md`.
  3. Record 60s backup demo video (`vyapaar-mitra-backup-demo.mp4`) and update pitch/slides for v1.3 features (bill OCR, analytics, Khata score, smart reorder, employee PIN, local data Q&A vs Salah).
- Blocked by:
  - Yash and Jaivin (`requests/hardik.md`): `VM-81/82/91/92/94` and `TC-46–48` unsafe transaction recognition / persistence; `VM-40`, `VM-66`, `VM-70`, `VM-80`, `VM-89`, and deferred `VM-28`.
  - Ananya (`requests/hardik.md`): `service_role` GRANTs migration (`TC-29`); owner SQL editor runs for `005_learning.sql` and `006_reorder_undo_settings.sql`.
  - Physical HTTPS phone QA waiting on deployed URL or tunnel.

## Contracts Used
- `packages/core/src/schema.ts` (`Action`, `Envelope`, `ConfirmReason`, `Split`, `LineItem`, `PartyRef`, `ItemRef`)
- `packages/core/src/memory.ts` (`demoMemory` parties and items)
- `packages/core/tests/parser.test.ts` (`Case` JSON row format)

## Log
<!-- YYYY-MM-DD HH:MM · what was done · files touched · contracts used -->
- 2026-12-19 12:13 · Pulled `origin/main` up to `8ef1293` (v1.3 contracts, bill OCR, analytics, Khata Journal redesign, smart reorder, 3-day reminder throttle, credit limits, employee PIN, local data Q&A, `TESTING.md`); reapplied `vyapaar-mitra-qa.patch` cleanly; added `TC-49`–`TC-52` (52 total E2E cases); verified `npm run check-owners -- hardik` + `npm test` (**246/246 core + 60/60 API = 306/306 passing**, parser median **0.23 ms**). · `data/**`, `docs/pitch/test-plan.md`, `docs/pitch/qa-regression-runbook.md`, `requests/hardik.md`, `docs/progress/hardik.md` · `schema.ts`, `memory.ts`
- 2026-12-19 · Latest main 49b4e39 + existing cfaaf9b data: added 30 synthetic parser cases (23 pass, 7 fail) and 8 isolated API QA scenarios (5 pass, 3 fail). Reran all 102 strict cases (91 pass) and existing suite (208 core + 26 API pass separately). Confirmed negated, zero and negative payment writes in DEMO mode only; logged owner requests and added reproducible runbook. No live services/phones tested. · data/**, docs/pitch/**, requests/hardik.md, docs/progress/hardik.md · schema.ts, memory.ts, parser fixture contract, app.request()
- 2026-12-19 10:14 · Expanded `data/test-sentences.json` from 48 → 72 sentences (added `b89274f` verb-vs-item regression, 3-way splits, fractional Hindi qty, pack sizes, `new_party`, `split_mismatch`, ₹7.5k–₹25k, weekly/monthly summaries, chit-chat); **68/72 (94.4%)** strict L1 pass (Gujarati **21/21 = 100%**); created structured 40-case E2E QA suite (`data/e2e-test-cases.json`, `docs/pitch/test-plan.md`); **198/198** `npm test` passing (182 core + 16 API); logged `VM-66`, `VM-70` for Yash and `TC-29` GRANTs for Ananya in `requests/hardik.md`. · `data/**`, `docs/pitch/test-plan.md`, `requests/hardik.md`, `docs/progress/hardik.md` · `schema.ts`, `memory.ts`
- 2026-12-19 10:09 · Re-evaluated 48 test sentences after `08932c5` pull: **46/48 (95.8%)** strict L1 pass (Gujarati 16/16, Hindi 11/12, Hinglish 19/20, chit-chat 4/4, median 0.45 ms); promoted 14 newly passing cases to active `intent` in `data/test-sentences.json` (**160 core + 16 API = 176/176 passing**, parser median 0.20 ms); reopened `VM-40` qty bug in `requests/hardik.md`; synced `data/README.md`, `data/test-results.md`, `pitch-script.md`, `slides.md`, `qa.md`, `demo-script.md`, `phone-qa.md`, and `tools.md` with live `npm run demo`, Supabase `seed.sql` (Ramesh ₹1,240 opening due), Gemma `gemma3:4b`, Gemini `gemini-3.1-flash-lite`, and Paper × Onyx `audit.mjs`. · data/**, docs/pitch/**, requests/hardik.md, docs/progress/hardik.md · schema.ts, memory.ts
- 2026-12-18 16:56 · Pulled Tirth's `06a38d9` web redesign; verified `npm run build` + PWA manifest/icons, closed Tirth's 5 resolved Android QA requests in `requests/hardik.md`, and updated `demo-script.md`, `pitch-script.md`, and `phone-qa.md` for `OnboardingFlow`, `HoldSeal` (700 ms press-and-hold), `UndoRing`, and 4 themes. · docs/pitch/demo-script.md, docs/pitch/pitch-script.md, docs/pitch/phone-qa.md, requests/hardik.md, docs/progress/hardik.md · schema.ts, ports.ts v1.1
- 2026-12-18 16:25 · Added 48 multilingual test sentences (20 Hinglish, 12 Hindi, 16 Gujarati) + 3 demo lines, evaluated L1 engine (32/48 = 66.7%, median 0.57 ms; 129/129 Vitest green, median 0.33 ms), logged 16 L1 failures for Yash and 5 Android PWA/UI QA bugs for Tirth; wrote 5-min pitch script, 8-slide deck + architecture diagram, 14-item Q&A, demo runbook, phone QA checklist, shopkeeper quote template, and tools acknowledgement. · data/**, docs/pitch/**, requests/hardik.md, docs/progress/hardik.md · schema.ts, memory.ts
