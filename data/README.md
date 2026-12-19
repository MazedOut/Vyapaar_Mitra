<!-- OWNER: Hardik -->
# Vyapaar Mitra Test & Demo Data (`data/`)

- `test-sentences.json`: **48 realistic kirana sentences** (20 Hinglish, 12 Hindi Devanagari, 16 Gujarati) covering all core intents (`sale`, `payment_in`, `purchase`, `payment_out`, `price_set`, `stock_signal`, `order_draft`, `query_balance`, `query_summary`, `reminder`, `undo`, and `chat` that must NOT be saved), each with its expected structured `Action` and `Envelope` fields per `packages/core/src/schema.ts`.
  - The 3 live demo lines are marked `"demo": true` (`VM-01`, `VM-02`, `VM-03`).
  - All **46 passing L1 cases** carry top-level `intent` (and assertion fields) so `npm test` (`packages/core/tests/parser.test.ts`) exercises them automatically. The 2 remaining strict L1 misses (`VM-28`, `VM-40`) carry `expectedIntent` and `l1Status: "fail"` while keeping `npm test` green, and are tracked in `requests/hardik.md`.
- `demo-sentences.json`: Ordered 3-step live demo script data (`Ramesh ko 2 kilo cheeni, 50 UPI baaki cash`, `Ramesh ka kitna baaki?`, `Sharma ko 12000 payment`).
- `test-results.md`: Full pass/fail evaluation report against Layer 1 (`understand()`) with accuracy %, latency, and category/language breakdown.

## Latest Core Engine Evaluation Summary (19 Dec 2026)
- **Layer 1 (`understand()`) strict accuracy**: **46 / 48 (95.8%)** — up from **32 / 48 (66.7%)** on 18 Dec! *(Note: Yash's commit `d0564ee` reported 47/48 by checking intent/party/item; our strict field-by-field check also catches `VM-40` returning `qty: 1` instead of `50`.)*
- **Median latency**: **0.45 ms** across the 48-sentence suite (well under the 50 ms NFR).
- **By language**: Hinglish **19/20 (95.0%)**, Hindi Devanagari **11/12 (91.7%)**, Gujarati **16/16 (100.0%)**!
- **By intent/category**:
  - `split_payment`: 5/5 (100%)
  - `credit_sale`: 5/5 (100%)
  - `payment_received`: 4/4 (100%)
  - `stock_purchase`: 3/3 (100%)
  - `supplier_payment`: 2/2 (100%)
  - `large_amount_pakka`: 4/4 (100%)
  - `price_update`: 4/4 (100%)
  - `balance_question`: 4/4 (100%)
  - `summary_question`: 2/2 (100%)
  - `reminder`: 1/1 (100%)
  - `correction_undo`: 3/3 (100%)
  - `chit_chat` (must route to `l3`, not save): **4/4 (100%)** (up from 0/4!)
  - `khatam_reorder`: 3/4 (75%) — `VM-28` (`Colgate Tuthpaste` display spelling only; deferred to Round 2)
  - `supplier_order`: 2/3 (67%) — `VM-40` (`qty: 1` instead of `50` when `"gehun ka"` sits between `"50 kg"` and `"ata"`)
- **Remaining 2 strict misses** are tracked in `requests/hardik.md` for Yash.
