<!-- OWNER: Yash -->
# Core engine: contract reference and parser notes

For everyone who builds against `@vyapaar/core`. The source of truth is `packages/core/src/schema.ts` and `ports.ts`; this page explains them.

## Contract rules
- Only Yash changes `schema.ts` and `ports.ts`. Ask in `requests/<you>.md`.
- Fields are only ever **added as optional**. Nothing is renamed or removed, so your code keeps compiling after `git pull`.
- Every change is listed below and announced as "contract changed, pull main".

## Changelog
| Version | Date | Change | Who should care |
| --- | --- | --- | --- |
| v1.2 | 19 Dec 2026 | Merges: `matchItem()` / `matchSupplier()` (bill scan) check learned words first and may return `learned`; `isBillScan(env)`, `BILL_RAW_PREFIX`; analytics `KhataScoreResult.band` gains `'new'` (little history, `score` null; `KHATA_MIN_REPAYMENTS`, `KHATA_OVERDUE_DAYS`) | Tirth (badge "Naya"), Jaivin (`/api/scan-bill`) |
| v1.2 | 19 Dec 2026 | `Envelope.learned?`: learned words used in this parse (card shows "Sikh liya ✓"); `Envelope.suggestions?`: words corrected once (card shows a one-tap hint). Both are `LearnedUse {field, phrase, value, label?, index?}`; `LearnField` = party, item, qty, unit, amount | Tirth (card), Jaivin (`/api/fix`) |
| v1.2 | 19 Dec 2026 | `ShopMemory.learned?: LearnedCorrection[]`; trusted at 2 identical corrections (`TRUST_AT`). The parser checks trusted party and item words before fuzzy matching and applies a learned unit (only when none is spoken) and sell price. Qty and whole amounts are recorded, never applied | Ananya (`corrections` rows → `memory.learned`) |
| v1.2 | 19 Dec 2026 | `applyEdits(wrong, edits, mem, ctx)`, `editsFromSuggestion`, `recordLearned`, `toTrainingJsonl`, `withL1Hints`; `ports.ts`: `CorrectionEvent`, `CorrectionRecord`, optional `DataPort.recordCorrection? / listCorrections? / undoById?` | Jaivin, Ananya |
| v1.1 | 18 Dec 2026 | `Envelope.at?`: ISO time the sentence was understood (the entry's timestamp) | Tirth (card time), Ananya (`transactions.created_at`) |
| v1.1 | 18 Dec 2026 | `Split.paidAt?`: ISO time per split; L1 sets it to `Envelope.at` | Ananya (`payment_splits.paid_at`) |
| v1.1 | 18 Dec 2026 | `PartyRef.heard?`, `ItemRef.heard?`: the words that were matched | Tirth (correction UI) |
| v1.1 | 18 Dec 2026 | `Correction` type and optional `DataPort.saveCorrection?(c)` | Ananya (`corrections` table, persist aliases) |
| v1.0 | 18 Dec 2026 | Initial contract | everyone |

Jaivin: `z.toJSONSchema(Envelope)` already includes the new optional fields. Gemini may leave them out, and the result still parses.

## The flow (what the app does with an Envelope)
```
env = understand(text, memory)          // L1, ~0.3 ms
route 'l3'     -> agent.parseL3(text, memory)   (Jaivin; returns the same Envelope, safetyCheck already run)
route 'answer' -> data.balanceOf / data.todaySummary   (nothing saved)
route 'card'   -> if env.needsConfirm: show confirmQuestion(env) ("pakka?"); on "haan" continue
               -> if isSaved(env): data.saveAction(env)  and show cardText(env) + cardTime(env) + Undo
Undo button    -> undoEnvelope(memory)  -> needsConfirm, "Last entry hata du, pakka?" -> data.undoLast()
Owner fixes a party/item on a card -> learnFromCorrection(memory, env, { partyId } | { items: [{ index, itemId }] })
               -> save result.fixed instead; data.saveCorrection?.(result)
```

## Intents
| intent | Example | route | Saved? |
| --- | --- | --- | --- |
| `sale` | Ramesh ko 2 kilo cheeni, 50 UPI baaki cash | card | yes |
| `payment_in` | Suresh ne 300 diye, 200 UPI baaki cash · રમેશભાઈ એ 500 આપ્યા | card | yes |
| `payment_out` | Sharma ko 15000 payment · Sharma ne 2000 aapya (Gujarati) | card | yes |
| `purchase` | Sharma se 2 bori cheeni aayi (total from buy price, 1 bori = 50 kg) | card | yes |
| `price_set` | Cheeni aaj se 46 kilo · doodh ab 68 rupaye litre | card | Round 2 (items.sell_price) |
| `stock_signal` | Maggi khatam · Surf excel khatam (new item, asks pakka) | card | Round 2 (stock_events) |
| `order_draft` | Sharma se 20 kilo cheeni aur 10 lays mangwao | card | Round 2 |
| `query_balance` | Ramesh ka kitna baaki? · રમેશ ના કેટલા બાકી છે? | answer | no |
| `query_summary` | Aaj kitna bika? | answer | no |
| `reminder` | Ramesh ko reminder bhejo | card | no (WhatsApp link) |
| `undo` | Last wala galat tha · chhelli entry khoti che | card + pakka | marks last row `undone` |
| `chat` | Diwali pe kya extra rakhu? | l3 | never |

`SAVED_INTENTS` / `isSaved(env)` / `isQuestion(env)` in `actions.ts` give this table in code.

## "pakka?" rules (`safety.ts`, SRS 5.4)
| Reason | Fires when | `confirmQuestion()` says |
| --- | --- | --- |
| `big_amount` | money > `memory.confirmLimit` (5000) | ₹15,000 Sharma Traders ko, pakka? |
| `undo` | any undo | Last entry hata du, pakka? |
| `new_party` | party not in memory | Naya naam hai: Naresh. Save karu? |
| `new_item` | item not in memory (also khatam / price) | Naya saman hai: Surf Excel. Save karu? |
| `split_mismatch` | splits ≠ total | ₹100 baaki udhaar likhu? |
| `over_credit_limit` | udhaar + `ctx.currentBalance` > party limit | Ramesh Patel ki udhaar limit cross ho jayegi… |
| `employee_limit` | `ctx.role === 'employee'` and money > 1000, or any undo | Owner ki permission chahiye. |

`safetyCheck` recomputes from scratch, so it is safe to run on any layer's output (Jaivin runs it on L3).

## Language notes (parser)
- **Hindi "ne"** = who paid (Suresh ne diye → payment_in). **Gujarati "ne"** = who received (Sharma ne aapya → payment_out). Gujarati is detected from the script or words such as aapya, aavya, ketla, pase, lakhi.
- Gujarati "X e aapya" and "X pase thi" mean money **from** X.
- Glued Gujarati forms are split: રમેશને → ramesh ne; Rameshbhai → ramesh bhai.
- Numbers: dhai sau, do hazaar paanch sau, pandrah/pandar hazaar, panch so (Gujarati), 15k, 15,000, Devanagari and Gujarati digits.
- Pack sizes: 1 bori = 50 kg, 1 peti = 24 pkt, 1 dozen = 12 pc (`PACK_SIZES`).

## Hit-rate log
| Time | Sentences | Handled by L1 | Median |
| --- | --- | --- | --- |
| 18 Dec, before 3:45 window | 73 (72 core + 1 team) | 73/73 | 0.3 ms |
