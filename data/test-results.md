<!-- OWNER: Hardik -->
# Layer 1 Core Engine Evaluation Report

- **Date**: 18 Dec 2026
- **Engine**: `@vyapaar/core` `understand(say, demoMemory)` (Layer 1 deterministic + Fuse.js parser)
- **Dataset**: `data/test-sentences.json` (48 sentences: 20 Hinglish, 12 Hindi Devanagari, 16 Gujarati)
- **Overall L1 Pass Rate**: **32 / 48 (66.7%)**
- **Median Latency**: **0.57 ms** across the 48-sentence suite (`0.33 ms` across 104 sentences in `npm test`)
- **Demo Lines Pass Rate**: **3 / 3 (100%)** (`VM-01`, `VM-02`, `VM-03`)

## Accuracy Breakdown

### By Language
| Language | Passed | Total | Accuracy |
| --- | ---: | ---: | ---: |
| Hinglish | 16 | 20 | 80.0% |
| Hindi (Devanagari) | 7 | 12 | 58.3% |
| Gujarati | 9 | 16 | 56.3% |
| **Total** | **32** | **48** | **66.7%** |

### By Category
| Category | Passed | Total | Accuracy | Notes |
| --- | ---: | ---: | ---: | --- |
| `large_amount_pakka` | 4 | 4 | 100.0% | All >₹5,000 cases trigger `needsConfirm: true` (`big_amount`) |
| `price_update` | 4 | 4 | 100.0% | Hinglish, Hindi, Gujarati all pass |
| `balance_question` | 4 | 4 | 100.0% | All route to `answer`, nothing saved |
| `correction_undo` | 3 | 3 | 100.0% | All trigger `needsConfirm: true` (`undo`) |
| `supplier_payment` | 2 | 2 | 100.0% | Gujarati `શર્મા ને 2500 આપ્યા` correctly routes to `payment_out` |
| `split_payment` | 4 | 5 | 80.0% | `VM-12` failed (`ગૂગલ પે` -> `gugal pe` not mapped to `upi`) |
| `credit_sale` | 4 | 5 | 80.0% | `VM-08` failed (`પેકેટ` -> `peket` missing from `UNIT_WORDS`) |
| `payment_received` | 3 | 4 | 75.0% | `VM-14` failed (`ऑनलाइन` -> `onlain` not mapped to `upi`) |
| `khatam_reorder` | 2 | 4 | 50.0% | `VM-27` (`પૂરી` + `ગઈ` fuzzy-matched Sugar), `VM-28` (`Colgate Tuthpaste` folded display name) |
| `stock_purchase` | 1 | 3 | 33.3% | `VM-18` (`tredars` missed Sharma Traders), `VM-19` (glued `પાસેથી` -> `pasethi`) |
| `supplier_order` | 1 | 3 | 33.3% | `VM-40` (3-word `gehun ka ata` qty gap), `VM-41` (`pasethi` + `મંગાવો`) |
| `summary_question` | 0 | 2 | 0.0% | `VM-36` (`hua` fuzzy-matched Sugar), `VM-37` (`कितनी`/`बिक्री` missing) |
| `reminder` | 0 | 1 | 0.0% | `VM-38` (`રિમાઇન્ડર`/`મોકલો` missing) |
| `chit_chat` | 0 | 4 | 0.0% | Critical: non-transactional chat false-matched items/postpositions instead of routing to `l3` |

## Per-Sentence Pass / Fail Log

| ID | Lang | Category | Demo | Say | Expected Intent | L1 Result | Status | Failure Detail |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| VM-01 | hinglish | split_payment | YES (1) | Ramesh ko 2 kilo cheeni, 50 UPI baaki cash | `sale` | `sale` (`card`, ₹90 = UPI ₹50 + cash ₹40) | PASS | — |
| VM-02 | hinglish | balance_question | YES (2) | Ramesh ka kitna baaki? | `query_balance` | `query_balance` (`answer`, Ramesh Patel) | PASS | — |
| VM-03 | hinglish | large_amount_pakka | YES (3) | Sharma ko 12000 payment | `payment_out` | `payment_out` (`card`, `pakka?` `big_amount`) | PASS | — |
| VM-04 | hinglish | credit_sale | — | Ramesh ko 2 kilo cheeni udhaar | `sale` | `sale` (`card`, udhaar ₹90) | PASS | — |
| VM-05 | hindi | credit_sale | — | रमेश को दो किलो आटा उधार लिख दो | `sale` | `sale` (`card`, udhaar ₹80) | PASS | — |
| VM-06 | gujarati | credit_sale | — | રમેશને ૨ કિલો ચોખા ઉધાર લખી દો | `sale` | `sale` (`card`, udhaar ₹120) | PASS | — |
| VM-07 | hinglish | credit_sale | — | Kamla aunty ko 500 gram chai patti udhaar | `sale` | `sale` (`card`, udhaar ₹250) | PASS | — |
| VM-08 | gujarati | credit_sale | — | મીનાબેન ને ૩ પેકેટ મેગી ઉધાર | `sale` | `sale` (qty `1`, total `14`) | FAIL | `peket` (translit of `પેકેટ`) not in `UNIT_WORDS`; expected qty `3`, total `42` |
| VM-09 | hindi | split_payment | — | रमेश को 1 लीटर तेल और 2 पारले जी, 100 UPI बाकी कैश | `sale` | `sale` (`card`, UPI ₹100 + cash ₹70) | PASS | — |
| VM-10 | gujarati | split_payment | — | સુરેશ ને ૨ કિલો દાળ, ૨૦૦ UPI બાકી રોકડા | `sale` | `sale` (`card`, UPI ₹200 + cash ₹80) | PASS | — |
| VM-11 | hinglish | split_payment | — | Suresh ne 500 diye, 300 PhonePe baaki cash | `payment_in` | `payment_in` (`card`, UPI ₹300 + cash ₹200) | PASS | — |
| VM-12 | gujarati | split_payment | — | મીના બેન ને 1 લીટર દૂધ, 40 ગૂગલ પે અને 26 રોકડા | `sale` | `sale` (splits `{cash:26, udhaar:40}`) | FAIL | `gugal pe` (translit of `ગૂગલ પે`) not mapped to `upi` |
| VM-13 | hinglish | payment_received | — | Meena ben ne 400 diye cash | `payment_in` | `payment_in` (`card`, cash ₹400) | PASS | — |
| VM-14 | hindi | payment_received | — | कमला ने 600 रुपये ऑनलाइन दिए | `payment_in` | `payment_in` (splits `{cash:600}`) | FAIL | `onlain` (translit of `ऑनलाइन`) not mapped to `upi` |
| VM-15 | gujarati | payment_received | — | રમેશભાઈ એ ૫૦૦ રૂપિયા આપ્યા | `payment_in` | `payment_in` (`card`, cash ₹500) | PASS | — |
| VM-16 | gujarati | payment_received | — | સુરેશ પાસેથી 750 રોકડા આવ્યા | `payment_in` | `payment_in` (`card`, cash ₹750) | PASS | — |
| VM-17 | hinglish | stock_purchase | — | Sharma se 1 bori cheeni aayi | `purchase` | `purchase` (`card`, ₹2,100) | PASS | — |
| VM-18 | hindi | stock_purchase | — | शर्मा ट्रेडर्स से 30 किलो चावल आया 1650 | `purchase` | `purchase` (`new_party: "Sharma Tredars"`) | FAIL | `sharma tredars` missed `Sharma Traders` (Fuse threshold `0.25`) |
| VM-19 | gujarati | stock_purchase | — | પટેલ ભાઈ પાસેથી 25 કિલો દાળ આવી 3200 | `purchase` | `sale` (`Ramesh Patel`, ₹3,500) | FAIL | Glued `પાસેથી` -> `pasethi` missed `pase thi` (`FROM_GU`); fallback matched `Ramesh Patel` |
| VM-20 | hinglish | supplier_payment | — | Patel bhai ko 3000 payment UPI se | `payment_out` | `payment_out` (`card`, UPI ₹3,000) | PASS | — |
| VM-21 | gujarati | supplier_payment | — | શર્મા ને 2500 આપ્યા | `payment_out` | `payment_out` (`card`, cash ₹2,500) | PASS | — |
| VM-22 | hindi | large_amount_pakka | — | शर्मा को बारह हज़ार रुपये दिए | `payment_out` | `payment_out` (`card`, `pakka?` ₹12,000) | PASS | — |
| VM-23 | gujarati | large_amount_pakka | — | પટેલ ભાઈ ને ૧૨,૦૦૦ રૂપિયા આપ્યા | `payment_out` | `payment_out` (`card`, `pakka?` ₹12,000) | PASS | — |
| VM-24 | hinglish | large_amount_pakka | — | Sharma se 100 kilo toor dal aayi 12500 | `purchase` | `purchase` (`card`, `pakka?` ₹12,500) | PASS | — |
| VM-25 | hinglish | khatam_reorder | — | Fortune tel khatam ho gaya | `stock_signal` | `stock_signal` (`card`, Fortune oil) | PASS | — |
| VM-26 | hindi | khatam_reorder | — | चाय पत्ती खत्म हो गई | `stock_signal` | `stock_signal` (`card`, Tea) | PASS | — |
| VM-27 | gujarati | khatam_reorder | — | મેગી પૂરી થઈ ગઈ | `stock_signal` | `sale` (`Maggi` + `Sugar`) | FAIL | `puri` missing from `KW.stock`; `gai` fuzzy-matched `Sugar` |
| VM-28 | hinglish | khatam_reorder | — | Colgate toothpaste khatam | `stock_signal` | `stock_signal` (`Colgate Tuthpaste`) | FAIL | `fold()` converted `oo` -> `u` before `title()` created `new_item` name |
| VM-29 | hinglish | price_update | — | Cheeni aaj se 48 kilo | `price_set` | `price_set` (`card`, ₹48/kg) | PASS | — |
| VM-30 | hindi | price_update | — | आटा का भाव 42 रुपये किलो कर दो | `price_set` | `price_set` (`card`, ₹42/kg) | PASS | — |
| VM-31 | gujarati | price_update | — | દૂધ નો ભાવ હવે 68 રૂપિયા લીટર | `price_set` | `price_set` (`card`, ₹68/l) | PASS | — |
| VM-32 | hinglish | price_update | — | Toor dal ab 145 rupaye kilo | `price_set` | `price_set` (`card`, ₹145/kg) | PASS | — |
| VM-33 | hindi | balance_question | — | सुरेश का कितना बाकी है? | `query_balance` | `query_balance` (`answer`, Suresh Shah) | PASS | — |
| VM-34 | gujarati | balance_question | — | મીનાબેન ના કેટલા રૂપિયા બાકી છે? | `query_balance` | `query_balance` (`answer`, Meena Ben) | PASS | — |
| VM-35 | hinglish | balance_question | — | Sharma ko kitna dena baaki hai? | `query_balance` | `query_balance` (`answer`, Sharma Traders) | PASS | — |
| VM-36 | hinglish | summary_question | — | Aaj kitna galla hua? | `query_summary` | `sale` (`Sugar` matched `"hua"`) | FAIL | `"hua"` fuzzy-matched `Sugar`, blocking `query_summary` (`!lines.length`) |
| VM-37 | hindi | summary_question | — | आज कितनी बिक्री हुई? | `query_summary` | `sale` (`hui` / missing words) | FAIL | `"kitni"` not in `KW.ask`, `"bikri"` not in `KW.summary` |
| VM-38 | gujarati | reminder | — | રમેશ ને રિમાઇન્ડર મોકલો | `reminder` | `chat` (`l3`, party `undefined`) | FAIL | `"rimaindar"` not in `KW.reminder`; `"moklo"` missing from `KW.gujarati` |
| VM-39 | hinglish | supplier_order | — | Sharma se 10 kilo dal aur 2 peti maggi mangwao | `order_draft` | `order_draft` (`card`) | PASS | — |
| VM-40 | hindi | supplier_order | — | पटेल भाई से 50 किलो गेहूं का आटा मंगवाना है | `order_draft` | `order_draft` (qty `1` instead of `50`) | FAIL | 3-word `"gehun ka ata"` left `"50 kg"` separated from matched `"ata"` token |
| VM-41 | gujarati | supplier_order | — | શર્મા પાસેથી 20 કિલો ખાંડ અને 5 લીટર તેલ મંગાવો | `order_draft` | `sale` | FAIL | Glued `pasethi` + `"mangavo"` (`મંગાવો`) missed `from` and `KW.order` |
| VM-42 | hinglish | correction_undo | — | Arre galat likh diya, undo karo | `undo` | `undo` (`card`, `pakka?`) | PASS | — |
| VM-43 | hindi | correction_undo | — | पिछली एंट्री गलत हो गई, हटा दो | `undo` | `undo` (`card`, `pakka?`) | PASS | — |
| VM-44 | gujarati | correction_undo | — | છેલ્લી એન્ટ્રી ખોટી છે, રદ કરો | `undo` | `undo` (`card`, `pakka?`) | PASS | — |
| VM-45 | hinglish | chit_chat | — | Bhai aaj garmi bahut hai, thoda rest kar lu? | `chat` (`l3`) | `query_summary` (`answer`, conf 0.9) | FAIL | `aaj` + `?` triggered `query_summary` with no summary keyword |
| VM-46 | hindi | chit_chat | — | दीवाली के लिए दुकान में कौन सा नया सामान रखूं? | `chat` (`l3`) | `sale` (`card`, `new_party: "Divali"`) | FAIL | `"divali ke"` matched `"ke"` postposition as a new party sale |
| VM-47 | gujarati | chit_chat | — | આજે માર્કેટમાં ખાંડ નો ભાવ કેમ વધ્યો છે? | `chat` (`l3`) | `sale` (`card`, conf 1.0) | FAIL | `"khand no"` matched Sugar + postposition even with `કેમ` + `?` |
| VM-48 | hinglish | chit_chat | — | Good morning Mitra, kaise ho? | `chat` (`l3`) | `sale` (`card`, `Maggi` matched `"gud"`) | FAIL | `"gud"` (`Good`) fuzzy-matched `Maggi` (`magi`) at Fuse threshold `0.35` |
