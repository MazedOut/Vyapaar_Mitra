<!-- OWNER: Hardik -->
# Vyapaar Mitra Test & Demo Data (`data/`)

- `test-sentences.json`: **72 realistic kirana sentences** (36 Hinglish, 15 Hindi Devanagari, 21 Gujarati) covering every shared-schema intent (`sale`, `payment_in`, `purchase`, `payment_out`, `price_set`, `stock_signal`, `order_draft`, `query_balance`, `query_summary` daily/weekly/monthly, `reminder`, `undo`, `chat`), safety guards (`big_amount`, `new_party`, `new_item`, `split_mismatch`, `undo`), fractional quantities (`aadha`, `dedh`, `dhai`), pack sizes (`bori`, `peti`), multi-item 3-way splits, and `b89274f` verb-vs-item regressions (`de gaye`).
  - The 3 live demo lines are marked `"demo": true` (`VM-01`, `VM-02`, `VM-03`).
  - All **68 passing L1 cases** carry top-level `intent` (and assertion fields) so `npm test` (`packages/core/tests/parser.test.ts`) runs them automatically. The 4 remaining strict L1 misses (`VM-28`, `VM-40`, `VM-66`, `VM-70`) carry `expectedIntent` and `l1Status: "fail"` while keeping `npm test` green, and are tracked in `requests/hardik.md`.
- `demo-sentences.json`: Ordered 3-step live demo script data (`Ramesh ko 2 kilo cheeni, 50 UPI baaki cash`, `Ramesh ka kitna baaki?`, `Sharma ko 12000 payment`).
- `e2e-test-cases.json`: **40 structured full-stack QA test cases** (`TC-01`–`TC-40`) spanning Core Parser & Safety, Integrated API, 3-Layer AI Routing, Supabase DB/RPCs/RBAC, WhatsApp/UPI/Khata Links, and Paper × Onyx Web UI / PWA / Android Chrome. Readable summary: `docs/pitch/test-plan.md`.
- `test-results.md`: Full 72-sentence pass/fail evaluation report against Layer 1 (`understand()`).

## Latest Core Engine Evaluation Summary (19 Dec 2026)
- **Layer 1 (`understand()`) strict accuracy**: **68 / 72 (94.4%)**, **median latency 0.22 ms** (well under the 50 ms NFR).
  - Original 48-sentence set: **46 / 48 (95.8%)** *(up from 32/48 = 66.7% on 18 Dec)*
  - New 24 edge/regression sentences (`VM-49`–`VM-72`): **22 / 24 (91.7%)**
- **By language**: **Gujarati 21/21 (100.0%)**, Hinglish 33/36 (91.7%), Hindi Devanagari 14/15 (93.3%).
- **Remaining 4 strict misses** are reported to Yash in `requests/hardik.md`: `VM-40` (qty `1` vs `50`), `VM-66` (`mahine` summary missed), `VM-70` (weather `"Aaj barish hogi kya?"` false summary), and `VM-28` (`Colgate Tuthpaste` deferred display polish).
