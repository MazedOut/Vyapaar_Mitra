<!-- OWNER: Hardik. Only Hardik (or Hardik's agent) edits this file. Update before every commit. Newest entry on top. -->
# Progress: Hardik
Area (since 18 Dec role swap): pitch, demo and test data: `data/**`, `docs/pitch/**`, phone QA.

## Now
- Working on: Synced with Tirth's `06a38d9` web redesign; updated `docs/pitch/demo-script.md` (`OnboardingFlow`, `HoldSeal` 700 ms press-and-hold, `UndoRing`), `pitch-script.md`, `phone-qa.md`, and closed Tirth's 5 resolved items in `requests/hardik.md`.
- Next:
  1. Run live 2-phone Android Chrome QA (`docs/pitch/phone-qa.md`) once Tirth deploys `apps/web` to Vercel.
  2. Call 2 kirana owners to fill `docs/pitch/shopkeeper-quotes.md` before 6:00 PM IST.
  3. Re-run 48-sentence eval once Yash fixes the 16 L1 misses in `requests/hardik.md`.
  4. Record 60s backup demo video (`vyapaar-mitra-backup-demo.mp4`) by 5:30 PM IST freeze and rehearse twice with team.
- Blocked by:
  - Yash (`requests/hardik.md`): 16 L1 parser failures from the 48-sentence multilingual test set (chit-chat false-positives, Gujarati glued `pasethi`, `peket`, `onlain`, `gugal pe`, `bikri`/`kitni`).
  - Live 2-phone QA waiting on deployed Vercel URL (`apps/web`, `apps/api`).

## Contracts Used
- `packages/core/src/schema.ts` (`Action`, `Envelope`, `ConfirmReason`, `Split`, `LineItem`, `PartyRef`, `ItemRef`)
- `packages/core/src/memory.ts` (`demoMemory` parties and items)
- `packages/core/tests/parser.test.ts` (`Case` JSON row format)

## Log
<!-- YYYY-MM-DD HH:MM · what was done · files touched · contracts used -->
- 2026-12-18 16:56 · Pulled Tirth's `06a38d9` web redesign; verified `npm run build` + PWA manifest/icons, closed Tirth's 5 resolved Android QA requests in `requests/hardik.md`, and updated `demo-script.md`, `pitch-script.md`, and `phone-qa.md` for `OnboardingFlow`, `HoldSeal` (700 ms press-and-hold), `UndoRing`, and 4 themes. · docs/pitch/demo-script.md, docs/pitch/pitch-script.md, docs/pitch/phone-qa.md, requests/hardik.md, docs/progress/hardik.md · schema.ts, ports.ts v1.1
- 2026-12-18 16:25 · Added 48 multilingual test sentences (20 Hinglish, 12 Hindi, 16 Gujarati) + 3 demo lines, evaluated L1 engine (32/48 = 66.7%, median 0.57 ms; 129/129 Vitest green, median 0.33 ms), logged 16 L1 failures for Yash and 5 Android PWA/UI QA bugs for Tirth; wrote 5-min pitch script, 8-slide deck + architecture diagram, 14-item Q&A, demo runbook, phone QA checklist, shopkeeper quote template, and tools acknowledgement. · data/**, docs/pitch/**, requests/hardik.md, docs/progress/hardik.md · schema.ts, memory.ts
