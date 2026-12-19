<!-- OWNER: Hardik (data). Written by Yash's agent for the learning task (19 Dec 2026), logged in docs/qa/BUGS.md. -->
# Training data from shop corrections

`npm run export:training` writes this shop's corrections here as JSONL, for fine-tuning a small model (Gemma)
later. Nothing is trained now.

- File: `corrections-<shop>-<date>.jsonl`. The API must be running (`npm run demo`). Options:
  `-- --shop demo-shop --api http://localhost:8787 --out data/training`.
- One line per sentence the owner corrected (the latest fix wins):
  `{"phrase": "Munna ko 200 udhaar", "envelope": { "action": { "intent": "sale", "party": { "id": "…", "name": "Suresh Shah", … }, … }, "confidence": 1, "layer": "L1", … }}`
- `envelope` is the corrected Envelope and passes `Envelope.parse()` from `@vyapaar/core`. Timestamps, shop ids and learning
  metadata are left out.
- The `.jsonl` files are git-ignored: they contain real customer names. Share them only with the team.

Where the rows come from: every field the owner fixes on a confirmation card (customer, item, qty, unit, amount) is a row
in the `corrections` table (`supabase/migrations/005_learning.sql`), counted per shop. One fix makes a suggestion on the
next card; two identical fixes make the parser trust it ("Sikh liya ✓"). See `packages/core/src/learned.ts`.
