# @vyapaar/core: Layer 1 engine for Vyapaar Mitra
<!-- OWNER: Yash -->

One pure function: `understand(text, shopMemory, ctx?) -> Envelope`. No React, no network, ~0.3 ms per sentence.
Contract reference, intent table and "pakka?" rules: [docs/core/README.md](../../docs/core/README.md).

```ts
import { understand, demoMemory, cardText, cardTime, confirmQuestion, isSaved, undoEnvelope, learnFromCorrection } from '@vyapaar/core';
const env = understand('Ramesh ko 2 kilo cheeni, 50 UPI baaki cash', demoMemory);
// env.action  = { intent: 'sale', party: {name:'Ramesh Patel'...}, items:[Sugar 2 kg ₹90], total: 90,
//                 splits:[{upi 50, paidAt}, {cash 40, paidAt}] }
// env.at      = ISO timestamp of the entry
// env.route   = 'card' | 'answer' | 'l3'   ('l3' => POST to /api/parse-l3, Gemini returns the same Envelope)
// env.needsConfirm + env.confirmReasons    => show confirmQuestion(env) ("pakka?") before saving
```

Files
- `src/schema.ts`    the contract (zod). Every layer (L1, L2 Gemma, L3 Gemini) must return `Envelope`.
- `src/ports.ts`     the contract between packages: `DataPort` (Ananya), `AgentPort` (Hardik), `Correction`.
- `src/normalize.ts` Devanagari/Gujarati -> Latin, spelling fold, number words (Hindi + Gujarati), units, pack sizes.
- `src/parse.ts`     intent rules, Fuse.js party/item match, quantities, payment split, Gujarati direction, confidence.
- `src/safety.ts`    big amount, undo, new party/item, split mismatch, credit limit, employee limit.
- `src/actions.ts`   `SAVED_INTENTS`, `isSaved`, `isQuestion`, `undoEnvelope` (the card's Undo button).
- `src/messages.ts`  card text and time, "pakka?" text, UPI link, WhatsApp reminder and order links.
- `src/learn.ts`     `learnAlias`, `learnFromCorrection` (owner fixes a card -> alias learned -> `Correction` record).
- `src/memory.ts`    ShopMemory shape + demo seed (Supabase data uses the same shape).
- `tests/core-sentences.json` one row per sentence (Hinglish, Hindi, Gujarati) with expected results.
  `tests/parser.test.ts` runs it plus `data/test-sentences.json` (Jaivin); `tests/engine.test.ts` covers pakka, undo, timestamps, learning.

Run
```
npm test                                   # from the repo root: 98 tests
npm run demo -w @vyapaar/core              # card text, pakka and timing for the demo sentences
npx tsx src/demo.ts "Suresh ne 300 diye, 200 UPI baaki cash"
```

Known gaps: multiple parties in one sentence; spoken times ("kal 500 diye"); purchase price when the item has no buy price
(goes to L3); undo of a specific entry (DataPort.undoLast only undoes the last one).
