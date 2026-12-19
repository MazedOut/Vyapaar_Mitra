<!-- OWNER: Hardik -->
# Layer 1 Core Engine Evaluation Report

- **Date**: 19 Dec 2026 (re-run after `08932c5` integration pull)
- **Previous Baseline (18 Dec)**: 32 / 48 (66.7%), median 0.57 ms
- **Engine**: `@vyapaar/core` `understand(say, demoMemory)` (Layer 1 deterministic + Fuse.js parser)
- **Dataset**: `data/test-sentences.json` (48 sentences: 20 Hinglish, 12 Hindi Devanagari, 16 Gujarati)
- **Overall L1 Strict Pass Rate**: **46 / 48 (95.8%)** *(+14 cases / +29.1 percentage points)*
- **Median Latency**: **0.45 ms** across the 48-sentence suite (NFR target: < 50 ms)
- **Demo Lines Pass Rate**: **3 / 3 (100%)** (`VM-01`, `VM-02`, `VM-03`)

## Accuracy Breakdown

### By Language
| Language | 18 Dec | 19 Dec | Total | Accuracy |
| --- | ---: | ---: | ---: | ---: |
| Hinglish | 16 | **19** | 20 | **95.0%** |
| Hindi (Devanagari) | 7 | **11** | 12 | **91.7%** |
| Gujarati | 9 | **16** | 16 | **100.0%** |
| **Total** | **32** | **46** | **48** | **95.8%** |

### By Category
| Category | Passed | Total | Accuracy | Notes |
| --- | ---: | ---: | ---: | --- |
| `split_payment` | 5 | 5 | 100.0% | Hinglish, Hindi, Gujarati (incl. `ગૂગલ પે`) all pass |
| `credit_sale` | 5 | 5 | 100.0% | All pass (incl. Gujarati `૩ પેકેટ`) |
| `payment_received` | 4 | 4 | 100.0% | All pass (incl. Hindi `ऑनलाइन`) |
| `stock_purchase` | 3 | 3 | 100.0% | All pass (incl. `શર્મા`/`પટેલ ભાઈ પાસેથી` & `शर्मा ट्रेडर्स`) |
| `supplier_payment` | 2 | 2 | 100.0% | Gujarati `શર્મા ને 2500 આપ્યા` correctly routes to `payment_out` |
| `large_amount_pakka` | 4 | 4 | 100.0% | All >₹5,000 cases trigger `needsConfirm: true` (`big_amount`) |
| `price_update` | 4 | 4 | 100.0% | Hinglish, Hindi, Gujarati all pass |
| `balance_question` | 4 | 4 | 100.0% | All route to `answer`, nothing saved |
| `summary_question` | 2 | 2 | 100.0% | Both `galla` and `कितनी बिक्री` now pass |
| `reminder` | 1 | 1 | 100.0% | Gujarati `રમેશ ને રિમાઇન્ડર મોકલો` now passes |
| `correction_undo` | 3 | 3 | 100.0% | All trigger `needsConfirm: true` (`undo`) |
| `chit_chat` | 4 | 4 | 100.0% | **Fixed:** all 4 route to `chat` (`l3`), nothing saved |
| `khatam_reorder` | 3 | 4 | 75.0% | `VM-28` only: display name folded to `Colgate Tuthpaste` (deferred R2) |
| `supplier_order` | 2 | 3 | 66.7% | `VM-40` only: `qty` returned `1` instead of `50` across `"gehun ka ata"` |

## Remaining 2 Strict Failures (Logged in `requests/hardik.md`)

| ID | Lang | Category | Say | Expected | Actual L1 Output |
| --- | --- | --- | --- | --- | --- |
| VM-28 | hinglish | `khatam_reorder` | Colgate toothpaste khatam | `item.name: "Colgate Toothpaste"` | `item.name: "Colgate Tuthpaste"` (display folding; deferred to Round 2) |
| VM-40 | hindi | `supplier_order` | पटेल भाई से 50 किलो गेहूं का आटा मंगवाना है | `items[0].qty: 50` (`kg`) | `order_draft`, `Patel Wholesale`, `Wheat flour`, **`qty: 1`** (`"gehun ka"` separated `"50 kg"` from matched `"ata"`) |

## Full Per-Sentence Pass / Fail Log

| ID | Lang | Category | Demo | Say | Expected Intent | Status |
| --- | --- | --- | --- | --- | --- | --- |
| VM-01 | hinglish | split_payment | YES (1) | Ramesh ko 2 kilo cheeni, 50 UPI baaki cash | `sale` | PASS |
| VM-02 | hinglish | balance_question | YES (2) | Ramesh ka kitna baaki? | `query_balance` | PASS |
| VM-03 | hinglish | large_amount_pakka | YES (3) | Sharma ko 12000 payment | `payment_out` | PASS |
| VM-04 | hinglish | credit_sale | — | Ramesh ko 2 kilo cheeni udhaar | `sale` | PASS |
| VM-05 | hindi | credit_sale | — | रमेश को दो किलो आटा उधार लिख दो | `sale` | PASS |
| VM-06 | gujarati | credit_sale | — | રમેશને ૨ કિલો ચોખા ઉધાર લખી દો | `sale` | PASS |
| VM-07 | hinglish | credit_sale | — | Kamla aunty ko 500 gram chai patti udhaar | `sale` | PASS |
| VM-08 | gujarati | credit_sale | — | મીનાબેન ને ૩ પેકેટ મેગી ઉધાર | `sale` | PASS |
| VM-09 | hindi | split_payment | — | रमेश को 1 लीटर तेल और 2 पारले जी, 100 UPI बाकी कैश | `sale` | PASS |
| VM-10 | gujarati | split_payment | — | સુરેશ ને ૨ કિલો દાળ, ૨૦૦ UPI બાકી રોકડા | `sale` | PASS |
| VM-11 | hinglish | split_payment | — | Suresh ne 500 diye, 300 PhonePe baaki cash | `payment_in` | PASS |
| VM-12 | gujarati | split_payment | — | મીના બેન ને 1 લીટર દૂધ, 40 ગૂગલ પે અને 26 રોકડા | `sale` | PASS |
| VM-13 | hinglish | payment_received | — | Meena ben ne 400 diye cash | `payment_in` | PASS |
| VM-14 | hindi | payment_received | — | कमला ने 600 रुपये ऑनलाइन दिए | `payment_in` | PASS |
| VM-15 | gujarati | payment_received | — | રમેશભાઈ એ ૫૦૦ રૂપિયા આપ્યા | `payment_in` | PASS |
| VM-16 | gujarati | payment_received | — | સુરેશ પાસેથી 750 રોકડા આવ્યા | `payment_in` | PASS |
| VM-17 | hinglish | stock_purchase | — | Sharma se 1 bori cheeni aayi | `purchase` | PASS |
| VM-18 | hindi | stock_purchase | — | शर्मा ट्रेडर्स से 30 किलो चावल आया 1650 | `purchase` | PASS |
| VM-19 | gujarati | stock_purchase | — | પટેલ ભાઈ પાસેથી 25 કિલો દાળ આવી 3200 | `purchase` | PASS |
| VM-20 | hinglish | supplier_payment | — | Patel bhai ko 3000 payment UPI se | `payment_out` | PASS |
| VM-21 | gujarati | supplier_payment | — | શર્મા ને 2500 આપ્યા | `payment_out` | PASS |
| VM-22 | hindi | large_amount_pakka | — | शर्मा को बारह हज़ार रुपये दिए | `payment_out` | PASS |
| VM-23 | gujarati | large_amount_pakka | — | પટેલ ભાઈ ને ૧૨,૦૦૦ રૂપિયા આપ્યા | `payment_out` | PASS |
| VM-24 | hinglish | large_amount_pakka | — | Sharma se 100 kilo toor dal aayi 12500 | `purchase` | PASS |
| VM-25 | hinglish | khatam_reorder | — | Fortune tel khatam ho gaya | `stock_signal` | PASS |
| VM-26 | hindi | khatam_reorder | — | चाय पत्ती खत्म हो गई | `stock_signal` | PASS |
| VM-27 | gujarati | khatam_reorder | — | મેગી પૂરી થઈ ગઈ | `stock_signal` | PASS |
| VM-28 | hinglish | khatam_reorder | — | Colgate toothpaste khatam | `stock_signal` | FAIL (display spelling `Colgate Tuthpaste`) |
| VM-29 | hinglish | price_update | — | Cheeni aaj se 48 kilo | `price_set` | PASS |
| VM-30 | hindi | price_update | — | आटा का भाव 42 रुपये किलो कर दो | `price_set` | PASS |
| VM-31 | gujarati | price_update | — | દૂધ નો ભાવ હવે 68 રૂપિયા લીટર | `price_set` | PASS |
| VM-32 | hinglish | price_update | — | Toor dal ab 145 rupaye kilo | `price_set` | PASS |
| VM-33 | hindi | balance_question | — | सुरेश का कितना बाकी है? | `query_balance` | PASS |
| VM-34 | gujarati | balance_question | — | મીનાબેન ના કેટલા રૂપિયા બાકી છે? | `query_balance` | PASS |
| VM-35 | hinglish | balance_question | — | Sharma ko kitna dena baaki hai? | `query_balance` | PASS |
| VM-36 | hinglish | summary_question | — | Aaj kitna galla hua? | `query_summary` | PASS |
| VM-37 | hindi | summary_question | — | आज कितनी बिक्री हुई? | `query_summary` | PASS |
| VM-38 | gujarati | reminder | — | રમેશ ને રિમાઇન્ડર મોકલો | `reminder` | PASS |
| VM-39 | hinglish | supplier_order | — | Sharma se 10 kilo dal aur 2 peti maggi mangwao | `order_draft` | PASS |
| VM-40 | hindi | supplier_order | — | पटेल भाई से 50 किलो गेहूं का आटा मंगवाना है | `order_draft` | FAIL (`qty: 1` instead of `50`) |
| VM-41 | gujarati | supplier_order | — | શર્મા પાસેથી 20 કિલો ખાંડ અને 5 લીટર તેલ મંગાવો | `order_draft` | PASS |
| VM-42 | hinglish | correction_undo | — | Arre galat likh diya, undo karo | `undo` | PASS |
| VM-43 | hindi | correction_undo | — | पिछली एंट्री गलत हो गई, हटा दो | `undo` | PASS |
| VM-44 | gujarati | correction_undo | — | છેલ્લી એન્ટ્રી ખોટી છે, રદ કરો | `undo` | PASS |
| VM-45 | hinglish | chit_chat | — | Bhai aaj garmi bahut hai, thoda rest kar lu? | `chat` (`l3`) | PASS |
| VM-46 | hindi | chit_chat | — | दीवाली के लिए दुकान में कौन सा नया सामान रखूं? | `chat` (`l3`) | PASS |
| VM-47 | gujarati | chit_chat | — | આજે માર્કેટમાં ખાંડ નો ભાવ કેમ વધ્યો છે? | `chat` (`l3`) | PASS |
| VM-48 | hinglish | chit_chat | — | Good morning Mitra, kaise ho? | `chat` (`l3`) | PASS |
