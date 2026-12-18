# @vyapaar/core: Layer 1 engine for Vyapaar Mitra

One pure function: `understand(text, shopMemory, ctx?) -> Envelope`. No React, no network, ~1 ms per sentence.

```ts
import { understand, demoMemory, cardText, confirmQuestion } from '@vyapaar/core';
const env = understand('Ramesh ko 2 kilo cheeni, 50 UPI baaki cash', demoMemory);
// env.action  = { intent: 'sale', party: {name:'Ramesh Patel'...}, items:[Sugar 2 kg ₹90], total: 90, splits:[upi 50, cash 40] }
// env.route   = 'card' | 'answer' | 'l3'   ('l3' => POST to /api/parse-l3, Gemini returns the same Envelope)
// env.needsConfirm + env.confirmReasons    => show "pakka?" before saving
```

Files
- `src/schema.ts`   the contract (zod). Every layer (L1, L2 Gemma, L3 Gemini) must return `Envelope`.
- `src/normalize.ts` Devanagari/Gujarati -> Latin, spelling fold, Hindi number words, units.
- `src/parse.ts`    intent rules, Fuse.js party/item match, quantities, payment split, confidence.
- `src/safety.ts`   big amount, undo, new party, split mismatch, credit limit, employee limit.
- `src/messages.ts` card text, "pakka?" text, UPI link, WhatsApp reminder and order links.
- `src/memory.ts`   ShopMemory shape + demo seed (replace with Supabase data, same shape).
- `tests/sentences.json` test set. Add every recorded sentence here; `npm test` gives the hit rate.

Run
```
npm install
npm test                       # 23/23 pass today
npx tsx src/demo.ts            # prints card text and timing for the demo sentences
npx tsx src/demo.ts "Suresh ne 300 diye, 200 UPI baaki cash"
```

Known gaps (next for person B): Gujarati grammar ("ne" means "to" in Gujarati), peti/bori pack sizes,
corrections -> aliases, multiple parties in one sentence, "500 ka saman" style totals with items.
