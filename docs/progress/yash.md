<!-- OWNER: Yash. Only Yash (or Yash's agent) edits this file. Update before every commit. Newest entry on top. -->
# Progress: Yash

## Now
- Working on: core engine ready for the 7 PM demo; waiting for Hardik's 30 recorded sentences in `data/test-sentences.json`.
- Next:
  1. Push `main` and add collaborators, then fill real GitHub handles in `.github/CODEOWNERS` and protect `main`.
  2. Run Hardik's sentences as they arrive; fix misses; post "X of N handled locally, median Y ms" at each merge window.
  3. Spoken times ("kal 500 diye" → yesterday), more Gujarati verbs, multiple items in one khatam.
- Blocked by: nothing.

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
- 2026-12-18 16:20 · Role swap: Jaivin now owns backend + AI (`apps/api`, `packages/api-client`, `docs/api`, Gemini/Gemma, WhatsApp/UPI links); Hardik owns pitch, demo, test data (`data`, `docs/pitch`). Updated TEAM_TASKS, PRD_SRS team sections, CODEOWNERS, scripts/ownership.json, docs index/README, OWNER header comments, progress and request files. Names and ownership only, no code logic. · root files, docs, OWNER comments · no contract change
- 2026-12-18 15:50 · Core engine for the demo. Parser: Gujarati "ne"/"e"/"pase thi" direction, glued Gujarati postpositions and honorifics (રમેશને, Rameshbhai), Hindi and Gujarati number words (pandar hajar, panch so), bori/peti pack sizes with purchase totals from buy price, "X khatam" for unknown items (asks pakka), price update with "ab", "do maggi" = 2, Gujarati undo words. Timestamps on envelope and splits. "pakka?": new_item rule, SRS wording with the amount and name. Undo: `undoEnvelope`. Memory: index refreshes when aliases change (learned alias works on the next sentence), `learnAlias` moves wrong aliases, `learnFromCorrection` returns a `Correction`. Tests: 72 core sentences (every demo sentence in Hinglish, Hindi, Gujarati) + 25 engine tests + 1 team sentence = 98 green, median 0.3 ms. · packages/core/**, docs/core/README.md · schema.ts, ports.ts v1.1
- 2026-12-18 15:35 · Repo setup: `npm install`, `npm test` (24/24), `npm run build`, `/api/health` ok; git on `main`; `.gitignore` (build output, env files, logs) and `.gitattributes` (LF everywhere); first commit "chore: initial Vyapaar Mitra skeleton". No secrets in the tree. · root files
