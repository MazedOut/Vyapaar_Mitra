<!-- OWNER: Hardik. Only Hardik (or Hardik's agent) edits this file. Update before every commit. Newest entry on top. -->
# Progress: Hardik
Area (since 18 Dec role swap): pitch, demo and test data: `data/**`, `docs/pitch/**`, phone QA.

## Now
- Working on: Expanded parser test suite to **72 sentences** (**68/72 = 94.4%**, **Gujarati 21/21 = 100%**, median **0.22 ms**) and added structured **40-case full-stack E2E QA suite** (`data/e2e-test-cases.json`, `docs/pitch/test-plan.md`). `npm test` now runs **198/198 passing tests** (182 core + 16 API).
- Next:
  1. Run physical 2-phone Android Chrome HTTPS QA (`TC-39`–`TC-40`, `docs/pitch/phone-qa.md`) via Vercel HTTPS or `npx localtunnel --port 5173`.
  2. Call 2 kirana owners to fill `docs/pitch/shopkeeper-quotes.md`.
  3. Record 60s backup demo video (`vyapaar-mitra-backup-demo.mp4`) and rehearse `npm run demo` with team.
- Blocked by:
  - Yash (`requests/hardik.md`): 3 bugs (`VM-40` qty `1` vs `50`, `VM-66` `"mahine"` summary missed, `VM-70` `"Aaj barish hogi kya?"` false summary) + 1 deferred Round 2 display polish (`VM-28`).
  - Ananya (`requests/hardik.md`): `service_role` GRANTs migration (`TC-29`).
  - Physical HTTPS phone QA waiting on deployed URL or tunnel.

## Contracts Used
- `packages/core/src/schema.ts` (`Action`, `Envelope`, `ConfirmReason`, `Split`, `LineItem`, `PartyRef`, `ItemRef`)
- `packages/core/src/memory.ts` (`demoMemory` parties and items)
- `packages/core/tests/parser.test.ts` (`Case` JSON row format)

## Log
<!-- YYYY-MM-DD HH:MM · what was done · files touched · contracts used -->
- 2026-12-19 10:14 · Expanded `data/test-sentences.json` from 48 → 72 sentences (added `b89274f` verb-vs-item regression, 3-way splits, fractional Hindi qty, pack sizes, `new_party`, `split_mismatch`, ₹7.5k–₹25k, weekly/monthly summaries, chit-chat); **68/72 (94.4%)** strict L1 pass (Gujarati **21/21 = 100%**); created structured 40-case E2E QA suite (`data/e2e-test-cases.json`, `docs/pitch/test-plan.md`); **198/198** `npm test` passing (182 core + 16 API); logged `VM-66`, `VM-70` for Yash and `TC-29` GRANTs for Ananya in `requests/hardik.md`. · `data/**`, `docs/pitch/test-plan.md`, `requests/hardik.md`, `docs/progress/hardik.md` · `schema.ts`, `memory.ts`
- 2026-12-19 10:09 · Re-evaluated 48 test sentences after `08932c5` pull: **46/48 (95.8%)** strict L1 pass (Gujarati 16/16, Hindi 11/12, Hinglish 19/20, chit-chat 4/4, median 0.45 ms); promoted 14 newly passing cases to active `intent` in `data/test-sentences.json` (**160 core + 16 API = 176/176 passing**, parser median 0.20 ms); reopened `VM-40` qty bug in `requests/hardik.md`; synced `data/README.md`, `data/test-results.md`, `pitch-script.md`, `slides.md`, `qa.md`, `demo-script.md`, `phone-qa.md`, and `tools.md` with live `npm run demo`, Supabase `seed.sql` (Ramesh ₹1,240 opening due), Gemma `gemma3:4b`, Gemini `gemini-3.1-flash-lite`, and Paper × Onyx `audit.mjs`. · data/**, docs/pitch/**, requests/hardik.md, docs/progress/hardik.md · schema.ts, memory.ts
- 2026-12-18 16:56 · Pulled Tirth's `06a38d9` web redesign; verified `npm run build` + PWA manifest/icons, closed Tirth's 5 resolved Android QA requests in `requests/hardik.md`, and updated `demo-script.md`, `pitch-script.md`, and `phone-qa.md` for `OnboardingFlow`, `HoldSeal` (700 ms press-and-hold), `UndoRing`, and 4 themes. · docs/pitch/demo-script.md, docs/pitch/pitch-script.md, docs/pitch/phone-qa.md, requests/hardik.md, docs/progress/hardik.md · schema.ts, ports.ts v1.1
- 2026-12-18 16:25 · Added 48 multilingual test sentences (20 Hinglish, 12 Hindi, 16 Gujarati) + 3 demo lines, evaluated L1 engine (32/48 = 66.7%, median 0.57 ms; 129/129 Vitest green, median 0.33 ms), logged 16 L1 failures for Yash and 5 Android PWA/UI QA bugs for Tirth; wrote 5-min pitch script, 8-slide deck + architecture diagram, 14-item Q&A, demo runbook, phone QA checklist, shopkeeper quote template, and tools acknowledgement. · data/**, docs/pitch/**, requests/hardik.md, docs/progress/hardik.md · schema.ts, memory.ts
