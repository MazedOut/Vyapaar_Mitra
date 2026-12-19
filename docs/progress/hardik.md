<!-- OWNER: Hardik. Only Hardik (or Hardik's agent) edits this file. Update before every commit. Newest entry on top. -->
# Progress: Hardik
Area (since 18 Dec role swap): pitch, demo and test data: `data/**`, `docs/pitch/**`, phone QA.

## Now
- Working on: Synced all `data/**` and `docs/pitch/**` docs with integrated `08932c5` (`npm run demo`, Supabase + Gemma `gemma3:4b` + Gemini `gemini-3.1-flash-lite`, Paper × Onyx `audit.mjs`). Re-ran 48-sentence eval: **46/48 (95.8%)** strict L1 accuracy, median **0.45 ms** (**Gujarati 16/16 = 100%**, **chit-chat 4/4 = 100%**), **176/176** automated tests green (160 core + 16 API).
- Next:
  1. Run physical 2-phone Android Chrome HTTPS QA (`docs/pitch/phone-qa.md`) via Vercel HTTPS or `npx localtunnel --port 5173`.
  2. Call 2 kirana owners to fill `docs/pitch/shopkeeper-quotes.md`.
  3. Record 60s backup demo video (`vyapaar-mitra-backup-demo.mp4`) and rehearse the `npm run demo` flow with team.
- Blocked by:
  - Yash (`requests/hardik.md`): 1 bug (`VM-40` returns `qty: 1` instead of `50` across `"gehun ka ata"`) + 1 deferred Round 2 display polish (`VM-28` `Colgate Tuthpaste`).
  - Physical HTTPS phone QA waiting on deployed URL or tunnel.

## Contracts Used
- `packages/core/src/schema.ts` (`Action`, `Envelope`, `ConfirmReason`, `Split`, `LineItem`, `PartyRef`, `ItemRef`)
- `packages/core/src/memory.ts` (`demoMemory` parties and items)
- `packages/core/tests/parser.test.ts` (`Case` JSON row format)

## Log
<!-- YYYY-MM-DD HH:MM · what was done · files touched · contracts used -->
- 2026-12-19 10:09 · Re-evaluated 48 test sentences after `08932c5` pull: **46/48 (95.8%)** strict L1 pass (Gujarati 16/16, Hindi 11/12, Hinglish 19/20, chit-chat 4/4, median 0.45 ms); promoted 14 newly passing cases to active `intent` in `data/test-sentences.json` (**160 core + 16 API = 176/176 passing**, parser median 0.20 ms); reopened `VM-40` qty bug in `requests/hardik.md`; synced `data/README.md`, `data/test-results.md`, `pitch-script.md`, `slides.md`, `qa.md`, `demo-script.md`, `phone-qa.md`, and `tools.md` with live `npm run demo`, Supabase `seed.sql` (Ramesh ₹1,240 opening due), Gemma `gemma3:4b`, Gemini `gemini-3.1-flash-lite`, and Paper × Onyx `audit.mjs`. · data/**, docs/pitch/**, requests/hardik.md, docs/progress/hardik.md · schema.ts, memory.ts
- 2026-12-18 16:56 · Pulled Tirth's `06a38d9` web redesign; verified `npm run build` + PWA manifest/icons, closed Tirth's 5 resolved Android QA requests in `requests/hardik.md`, and updated `demo-script.md`, `pitch-script.md`, and `phone-qa.md` for `OnboardingFlow`, `HoldSeal` (700 ms press-and-hold), `UndoRing`, and 4 themes. · docs/pitch/demo-script.md, docs/pitch/pitch-script.md, docs/pitch/phone-qa.md, requests/hardik.md, docs/progress/hardik.md · schema.ts, ports.ts v1.1
- 2026-12-18 16:25 · Added 48 multilingual test sentences (20 Hinglish, 12 Hindi, 16 Gujarati) + 3 demo lines, evaluated L1 engine (32/48 = 66.7%, median 0.57 ms; 129/129 Vitest green, median 0.33 ms), logged 16 L1 failures for Yash and 5 Android PWA/UI QA bugs for Tirth; wrote 5-min pitch script, 8-slide deck + architecture diagram, 14-item Q&A, demo runbook, phone QA checklist, shopkeeper quote template, and tools acknowledgement. · data/**, docs/pitch/**, requests/hardik.md, docs/progress/hardik.md · schema.ts, memory.ts
