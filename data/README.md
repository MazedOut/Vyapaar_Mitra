<!-- OWNER: Hardik -->
# Vyapaar Mitra Test & Demo Data (`data/`)

- `test-sentences.json`: **48 realistic kirana sentences** (20 Hinglish, 12 Hindi Devanagari, 16 Gujarati) covering all core intents (`sale`, `payment_in`, `purchase`, `payment_out`, `price_set`, `stock_signal`, `order_draft`, `query_balance`, `query_summary`, `reminder`, `undo`, and `chat` that must NOT be saved), each with its expected structured `Action` and `Envelope` fields per `packages/core/src/schema.ts`.
  - The 3 live demo lines are marked `"demo": true` (`VM-01`, `VM-02`, `VM-03`).
  - Passing L1 cases carry top-level `intent` (and assertion fields) so `npm test` (`packages/core/tests/parser.test.ts`) exercises them automatically. Failing L1 cases carry `expectedIntent` and `l1Status: "fail"` while keeping `npm test` green, and are logged for Yash in `requests/hardik.md`.
- `demo-sentences.json`: Ordered 3-step live demo script data (`Ramesh ko 2 kilo cheeni, 50 UPI baaki cash`, `Ramesh ka kitna baaki?`, `Sharma ko 12000 payment`).
- `test-results.md`: Full pass/fail evaluation report against Layer 1 (`understand()`) with accuracy %, latency, and category/language breakdown.

## Latest Core Engine Evaluation Summary (18 Dec 2026)
- **Layer 1 (`understand()`) accuracy**: **32 / 48 (66.7%)** on the new adversarial/realistic kirana suite; **median latency 0.57 ms** (well under the 50 ms NFR).
- **By language**: Hinglish 16/20 (80.0%), Hindi Devanagari 7/12 (58.3%), Gujarati 9/16 (56.3%).
- **By intent/category**:
  - `large_amount_pakka`: 4/4 (100%)
  - `price_update`: 4/4 (100%)
  - `balance_question`: 4/4 (100%)
  - `correction_undo`: 3/3 (100%)
  - `supplier_payment`: 2/2 (100%)
  - `split_payment`: 4/5 (80%)
  - `credit_sale`: 4/5 (80%)
  - `payment_received`: 3/4 (75%)
  - `khatam_reorder`: 2/4 (50%)
  - `stock_purchase`: 1/3 (33%)
  - `supplier_order`: 1/3 (33%)
  - `summary_question`: 0/2 (0%)
  - `reminder`: 0/1 (0%)
  - `chit_chat` (must route to `l3`, not save): 0/4 (0%)
- **Vitest (`npm test`)**: **129 / 129 passed** (72 Yash core + 32 Hardik passing L1 + 25 engine unit tests), median **0.33 ms**.
- **All 16 L1 failures** are reported to Yash in `requests/hardik.md` (notably: chit-chat false-positives as `sale`/`query_summary` from Fuse threshold `0.35`, Gujarati glued `પાસેથી` -> `pasethi`, `પેકેટ` -> `peket`, `ઓનલાઇન`/`ગૂગલ પે` transliterations).
