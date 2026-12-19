<!-- OWNER: Hardik -->
# Layer 1 Core Engine Evaluation Report (72 Sentences)

- **Date**: 19 Dec 2026 (expanded from 48 → 72 sentences after `08932c5` integration pull)
- **Engine**: `@vyapaar/core` `understand(say, demoMemory)` (Layer 1 deterministic + Fuse.js parser)
- **Dataset**: `data/test-sentences.json` (**72 sentences**: 36 Hinglish, 15 Hindi Devanagari, 21 Gujarati)
- **Overall L1 Strict Pass Rate**: **68 / 72 (94.4%)**
  - Original 48-sentence subset (`VM-01`–`VM-48`): **46 / 48 (95.8%)** *(was 32/48 = 66.7% on 18 Dec)*
  - New 24-sentence edge/regression subset (`VM-49`–`VM-72`): **22 / 24 (91.7%)**
- **Median Latency**: **0.22 ms** across the 72-sentence suite (NFR target: < 50 ms)
- **Demo Lines Pass Rate**: **3 / 3 (100%)** (`VM-01`, `VM-02`, `VM-03`)
- **Verb-vs-item Regression (`b89274f`)**: **2 / 2 (100%)** (`VM-49`, `VM-50`)

## Accuracy Breakdown

### By Language
| Language | Passed | Total | Accuracy |
| --- | ---: | ---: | ---: |
| Gujarati | **21** | 21 | **100.0%** |
| Hindi (Devanagari) | **14** | 15 | **93.3%** |
| Hinglish | **33** | 36 | **91.7%** |
| **Total** | **68** | **72** | **94.4%** |

### By Category
| Category | Passed | Total | Accuracy | Notes |
| --- | ---: | ---: | ---: | --- |
| `split_payment` | 8 | 8 | 100.0% | Includes 3-way splits (`UPI + cash + udhaar`) in Hinglish, Hindi, Gujarati |
| `credit_sale` | 8 | 8 | 100.0% | Includes fractional `aadha`, `dedh`, `dhai` |
| `payment_received` | 5 | 5 | 100.0% | Includes `VM-49` (`"500 de gaye"` regression) |
| `stock_purchase` | 5 | 5 | 100.0% | Includes `1 peti maggi`, Gujarati `2 બોરી ખાંડ` |
| `supplier_payment` | 2 | 2 | 100.0% | Gujarati `શર્મા ને` correctly routes to `payment_out` |
| `large_amount_pakka` | 7 | 7 | 100.0% | Covers `12000`, `₹15,000`, `7.5k`, Hindi & Gujarati words |
| `new_party_pakka` | 2 | 2 | 100.0% | Both `Naresh` and `विकास` trigger `new_party` |
| `split_mismatch` | 1 | 1 | 100.0% | `VM-60` (`₹120 cash` on `₹90` sale) triggers `split_mismatch` |
| `price_update` | 5 | 5 | 100.0% | Hinglish, Hindi, Gujarati all pass |
| `balance_question` | 4 | 4 | 100.0% | All route to `answer`, nothing saved |
| `reminder` | 2 | 2 | 100.0% | Hindi & Gujarati reminder triggers pass |
| `correction_undo` | 3 | 3 | 100.0% | All trigger `needsConfirm: true` (`undo`) |
| `khatam_reorder` | 4 | 5 | 80.0% | `VM-28` only: display spelling `Colgate Tuthpaste` (deferred R2) |
| `summary_question` | 3 | 4 | 75.0% | `VM-66` only: `"Is mahine ki summary batao"` missed (`mahine` -> `chat`) |
| `supplier_order` | 2 | 3 | 66.7% | `VM-40` only: `qty: 1` instead of `50` across `"gehun ka ata"` |
| `chit_chat` | 7 | 8 | 87.5% | `VM-70` only: `"Aaj barish hogi kya?"` false-matched `query_summary` |

## Remaining 4 Strict Failures (Logged in `requests/hardik.md`)

| ID | Lang | Category | Say | Expected | Actual L1 Output |
| --- | --- | --- | --- | --- | --- |
| VM-28 | hinglish | `khatam_reorder` | Colgate toothpaste khatam | `item.name: "Colgate Toothpaste"` | `item.name: "Colgate Tuthpaste"` (deferred Round 2) |
| VM-40 | hindi | `supplier_order` | पटेल भाई से 50 किलो गेहूं का आटा मंगवाना है | `items[0].qty: 50` (`kg`) | `order_draft`, `Patel Wholesale`, `Wheat flour`, **`qty: 1`** |
| VM-66 | hinglish | `summary_question` | Is mahine ki summary batao | `query_summary` (`period: 'month'`, `answer`) | `chat` (`route: 'l3'`) — `mahine` missing from `KW.today` |
| VM-70 | hinglish | `chit_chat` | Aaj barish hogi kya? | `chat` (`route: 'l3'`, must not save) | `query_summary` (`route: 'answer'`, `conf: 0.9`) |

*(Individual status of all 72 sentences lives directly in `data/test-sentences.json` under `"l1Status": "pass" | "fail"`.)*
