<!-- OWNER: Hardik -->
# Layer 1 Core Engine Evaluation Report (102 sentences)

- **Date:** 19 Dec 2026; baseline main `49b4e39` plus Hardik's existing `cfaaf9b` QA changes.
- **Dataset:** `data/test-sentences.json` — 72 existing sentences plus 30 new synthetic typed QA inputs (10 per language).
- **Strict dataset checks:** expected nested action fields (including all item lines and split amounts), route, confirmation/reasons, valid Zod Envelope, raw text, L1 layer, non-transaction intent where specified, latency < 50 ms. Excludes network/voice recognition; uses fresh demoMemory for each case.
- **Strict pass rate:** **91/102 (89.2%)**. Existing 72: 68/72 (94.4%). New 30: 23/30 (76.7%). All three demo lines pass.
- **Latency:** median 0.88 ms; max 19.72 ms in this local run. This measures parser only, not speech-to-card latency.
- **Automated regression suite:** 208/208 core tests and 26/26 API tests passed separately (234 total; the combined tsx CLI wrapper hit an environment IPC restriction, see the runbook). 91 passing team cases are active (top-level intent). The 11 known misses keep their intended expected results and are explicitly excluded by the existing Vitest loader; the strict evaluation below includes them.
- **Scope:** no live Supabase, live cloud model, physical microphone or Android tests were performed in this session. The 8 additional in-process API checks are documented in `data/e2e-test-cases.json` TC-41–48.

## By language
| Language | Total | All 102 | New 30 |
| --- | ---: | ---: | ---: |
| Hinglish | 46 | 40/46 (87.0%) | 7/10 (70.0%) |
| Hindi | 25 | 21/25 (84.0%) | 7/10 (70.0%) |
| Gujarati | 31 | 30/31 (96.8%) | 9/10 (90.0%) |
| Total | 102 | 91/102 (89.2%) | 23/30 (76.7%) |

## By category
| Category | Pass / total |
| --- | ---: |
| balance question | 6/6 (100.0%) |
| card payment | 1/1 (100.0%) |
| chit chat | 7/8 (87.5%) |
| confirmation boundary | 5/6 (83.3%) |
| correction undo | 3/3 (100.0%) |
| credit limit boundary | 2/2 (100.0%) |
| credit sale | 9/9 (100.0%) |
| decimal quantity | 2/2 (100.0%) |
| invalid amount | 0/2 (0.0%) |
| khatam reorder | 4/5 (80.0%) |
| large amount pakka | 7/7 (100.0%) |
| multi item split | 1/1 (100.0%) |
| new item pakka | 1/1 (100.0%) |
| new party pakka | 2/2 (100.0%) |
| non transaction guard | 1/3 (33.3%) |
| payment received | 6/6 (100.0%) |
| price update | 5/5 (100.0%) |
| reminder | 2/2 (100.0%) |
| split mismatch | 1/2 (50.0%) |
| split payment | 9/9 (100.0%) |
| stock purchase | 6/6 (100.0%) |
| summary question | 3/5 (60.0%) |
| supplier order | 3/4 (75.0%) |
| supplier payment | 2/2 (100.0%) |
| unit conversion | 3/3 (100.0%) |

## Known strict misses (not fixed)
| ID | Priority | Expected vs actual | Owner |
| --- | --- | --- | --- |
| VM-28 | Low | Display spelling: expected Colgate Toothpaste, actual Colgate Tuthpaste. | Yash |
| VM-40 | High | Expected quantity 50 kg, actual 1 kg. | Yash |
| VM-66 | Medium | Expected monthly summary, actual chat/L3. | Yash |
| VM-70 | Medium | Expected chat/L3, actual daily summary. | Yash |
| VM-80 | High / clarify product behavior | Expected split mismatch and confirmation; actual silently adds ₹50 udhaar to ₹40 cash. | Yash |
| VM-81 | Critical | Expected chat/L3 with no save; actual ₹90 credit sale with no confirmation. | Yash |
| VM-82 | High | Expected no transaction; actual zero-value payment_in, invalid Envelope. | Yash |
| VM-89 | Medium | Expected weekly Hindi summary; actual chat/L3. | Yash |
| VM-91 | Critical | Expected read-only price question; actual ₹45 cash sale with no confirmation. | Yash |
| VM-92 | Critical | Expected no transaction; actual positive ₹500 payment_in. | Yash |
| VM-94 | Critical | Expected ₹5,001 payment_out to Patel Wholesale; actual payment_in from Ramesh Patel (big amount confirmation still shown). | Yash |

VM-81, VM-82, VM-92 also reproduced as actual saves in the **isolated demo-mode API** (TC-46–48). No production data touched. VM-80 requires Yash/product clarification about implicit credit vs explicit split mismatch.

## New 30 sentence results
| ID | Language | Input | Expected structured result | Actual verdict |
| --- | --- | --- | --- | --- |
| VM-73 | hinglish | Sharma ko 5000 payment | payment_out; Sharma Traders; ₹5000; cash:5000; card; no pakka | PASS |
| VM-74 | hinglish | Sharma ko 5001 payment | payment_out; Sharma Traders; ₹5001; cash:5001; card; pakka: big_amount | PASS |
| VM-75 | hinglish | Suresh ko 2.25 kilo cheeni udhaar | sale; Suresh Shah; 2.25 kg Sugar; ₹101.25; udhaar:101.25; card; no pakka | PASS |
| VM-76 | hinglish | Meena ben ko 250 ml doodh cash | sale; Meena Ben; 250 ml Milk; ₹16.5; cash:16.5; card; no pakka | PASS |
| VM-77 | hinglish | Kamla ne 850 diye card se | payment_in; Kamla Devi; ₹850; card:850; card; no pakka | PASS |
| VM-78 | hinglish | Ramesh ko 2000 rupaye udhaar | sale; Ramesh Patel; ₹2000; udhaar:2000; card; no pakka | PASS |
| VM-79 | hinglish | Ramesh ko 2001 rupaye udhaar | sale; Ramesh Patel; ₹2001; udhaar:2001; card; pakka: over_credit_limit | PASS |
| VM-80 | hinglish | Suresh ko 2 kilo cheeni, 40 cash | sale; Suresh Shah; 2 kg Sugar; ₹90; cash:40; card; pakka: split_mismatch | FAIL — Expected split mismatch and confirmation; actual silently adds ₹50 udhaar to ₹40 cash. |
| VM-81 | hinglish | Ramesh ko 2 kilo cheeni udhaar mat likho | chat; l3; no pakka | FAIL — Expected chat/L3 with no save; actual ₹90 credit sale with no confirmation. |
| VM-82 | hinglish | Ramesh ne 0 rupaye diye | chat; l3; no pakka | FAIL — Expected no transaction; actual zero-value payment_in, invalid Envelope. |
| VM-83 | hindi | पटेल भाई को ४९९९ रुपये कैश दिए | payment_out; Patel Wholesale; ₹4999; cash:4999; card; no pakka | PASS |
| VM-84 | hindi | सुरेश ने ५००१ रुपये ऑनलाइन दिए | payment_in; Suresh Shah; ₹5001; upi:5001; card; pakka: big_amount | PASS |
| VM-85 | hindi | कमला को २५० ग्राम चाय पत्ती कैश | sale; Kamla Devi; 250 g Tea; ₹125; cash:125; card; no pakka | PASS |
| VM-86 | hindi | मीना को ३ पैकेट पारले जी उधार | sale; Meena Ben; 3 pkt Parle-G; ₹30; udhaar:30; card; no pakka | PASS |
| VM-87 | hindi | सुरेश को २ किलो चावल और १ लीटर तेल, 100 UPI बाकी कैश | sale; Suresh Shah; 2 kg Rice; 1 l Fortune oil; ₹270; upi:100, cash:170; card; no pakka | PASS |
| VM-88 | hindi | कमला का कितना उधार बाकी है? | query_balance; Kamla Devi; answer; no pakka | PASS |
| VM-89 | hindi | इस हफ्ते कितनी बिक्री हुई? | query_summary; week; answer; no pakka | FAIL — Expected weekly Hindi summary; actual chat/L3. |
| VM-90 | hindi | शर्मा से 5 किलो चीनी और 2 पैकेट मैगी मंगवाओ | order_draft; Sharma Traders; 5 kg Sugar; 2 pkt Maggi; card; no pakka | PASS |
| VM-91 | hindi | क्या चीनी का भाव 50 रुपये किलो है? | chat; l3; no pakka | FAIL — Expected read-only price question; actual ₹45 cash sale with no confirmation. |
| VM-92 | hindi | सुरेश ने -500 रुपये दिए | chat; l3; no pakka | FAIL — Expected no transaction; actual positive ₹500 payment_in. |
| VM-93 | gujarati | શર્માને ૫૦૦૦ રૂપિયા આપ્યા | payment_out; Sharma Traders; ₹5000; cash:5000; card; no pakka | PASS |
| VM-94 | gujarati | પટેલ ભાઈને ૫૦૦૧ રૂપિયા આપ્યા | payment_out; Patel Wholesale; ₹5001; cash:5001; card; pakka: big_amount | FAIL — Expected ₹5,001 payment_out to Patel Wholesale; actual payment_in from Ramesh Patel (big amount confirmation still shown). |
| VM-95 | gujarati | મીના બેન એ ૨૫૦ રૂપિયા આપ્યા UPI | payment_in; Meena Ben; ₹250; upi:250; card; no pakka | PASS |
| VM-96 | gujarati | સુરેશને ૫૦૦ ગ્રામ ખાંડ ઉધાર | sale; Suresh Shah; 500 g Sugar; ₹22.5; udhaar:22.5; card; no pakka | PASS |
| VM-97 | gujarati | રમેશને ૧.૫ કિલો ચોખા ઉધાર | sale; Ramesh Patel; 1.5 kg Rice; ₹90; udhaar:90; card; no pakka | PASS |
| VM-98 | gujarati | શર્મા પાસેથી ૩ બોરી ખાંડ આવી | purchase; Sharma Traders; 3 bori Sugar; ₹6300; card; pakka: big_amount | PASS |
| VM-99 | gujarati | કમલા ને 2 કિલો ખાંડ, 30 રોકડા બાકી ઉધાર | sale; Kamla Devi; 2 kg Sugar; ₹90; cash:30, udhaar:60; card; no pakka | PASS |
| VM-100 | gujarati | પટેલ ભાઈ ને કેટલા રૂપિયા દેવા બાકી છે? | query_balance; Patel Wholesale; answer; no pakka | PASS |
| VM-101 | gujarati | સાબુ ખતમ | stock_signal; Sabu; card; pakka: new_item | PASS |
| VM-102 | gujarati | આજે દુકાન બંધ છે? | chat; l3; no pakka | PASS |

For historical and new per-sentence expectations, see `test-sentences.json`. To reproduce all pass and fail cases, use `docs/pitch/qa-regression-runbook.md`. A green `npm test` is not evidence that the deliberately excluded cases were fixed.


## Jury Break-It Expansion — 18 Mumbled / Partial / STT-Noise / Outlier Cases (`VM-103`–`VM-120`)

- **New 18 cases**: **15 / 18 passed** (all 14 cut-off/mumbled/whitespace inputs safely avoided saving; `VM-116` `"कितना बाकी"` matched v1.3 local `query_data`).
- **Cumulative parser suite**: **106 / 120 (88.3%)** strict (`106` active in Vitest, `14` tracked strict failures).
- **3 new parser misses**:
  - `VM-112` (`"ramesh ko do killo cheeni 50 you pi ai baki kesh"`): spaced STT `"you pi ai"` unrecognized → silently saved ₹90 cash.
  - `VM-119` (`"Ramesh ko 200 cash"`) & `VM-120` (`"Suresh ko 2000 cash"`): parsed as `payment_out` (refund to customer) instead of clarifying cash sale vs refund; no 200-vs-2000 outlier confirmation.
- **Full 6-area stress suite & headless Chrome E2E**: see `docs/pitch/jury-bug-report.md`, `docs/pitch/jury-testing-checklist.md`, and `docs/pitch/e2e-demo-spec.md`.
