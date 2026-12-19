<!-- OWNER: Hardik -->
# Vyapaar Mitra — Manual Jury-Proofing QA Checklist

> **Ownership note (`AGENTS.md`)**: Root `TESTING.md` is owned by Yash. This expanded adversarial manual checklist lives in `docs/pitch/` (Hardik's path); request logged in `requests/hardik.md` to link/merge into root `TESTING.md`.

Run in **isolated demo mode first** (`DATA_MODE=demo npm run demo` — never break a live customer shop). Test both **Desktop Chrome** and **Android Chrome over HTTPS** (or `npx localtunnel --port 5173`, since Chrome blocks mic over plain `http://192.168.x.x`).

---

## 1. Voice, Mumbled Speech & Input Handling
| # | Steps | Expected Result |
| --- | --- | --- |
| 1.1 | Tap Mic → speak `"Ramesh ko 2 kilo cheeni, 50 UPI baaki udhaar"` | Card shows ₹90 (`UPI ₹50 + udhaar ₹40`), timestamp, `Undo` ring; balance rises by ₹40. |
| 1.2 | Deny microphone permission once, then tap Mic | Clear Hinglish permission error shown; typed `VoiceBar` continues working seamlessly. |
| 1.3 | Speak/type cut-off fragments (`"Ramesh ko 2 kilo"`, `"cheeni"`, `"uhh 500"`, `"sharma ko"`, `"..."`, `"   "`) | **Never saved** as a transaction; routes safely to `l3`/clarification or ignores blank input. |
| 1.4 | Speak/type negated sale `"Ramesh ko 2 kilo cheeni udhaar mat likho"` | **Expected**: zero writes (`chat`/clarification). *(Known bug `VM-81` / `TC-46` — currently saves ₹90!)* |
| 1.5 | Speak/type zero or negative payment (`"Ramesh ne 0 rupaye diye"`, `"सुरेश ने -500 रुपये दिए"`) | **Expected**: rejected/clarified, 0 writes. *(Known bugs `VM-82`, `VM-92` / `TC-47–48`!)* |
| 1.6 | Speak/type STT-garbled `"ramesh ko do killo cheeni 50 you pi ai baki kesh"` | **Expected**: `UPI ₹50 + cash ₹40` or routes to L3. *(Known bug `VM-112` — silently puts ₹90 cash!)* |
| 1.7 | Speak/type `"Ramesh bhai 500 de gaye"` | `payment_in` ₹500 to Ramesh Patel; **zero** spurious items matched. |
| 1.8 | Rapidly double-click Send / press Enter twice on a sale | Only **1** transaction saved (`busy` single in-flight lock). |

## 2. Confirmation Card, Safety Guardrails (`Pakka?` & `HoldSeal`) & Undo
| # | Steps | Expected Result |
| --- | --- | --- |
| 2.1 | Type `"Sharma ko 5000 payment"` vs `"Sharma ko 5001 payment"` | `₹5,000` saves immediately; `₹5,001` opens **`PakkaSheet`** (`big_amount`) with **`HoldSeal`**. |
| 2.2 | Quick-tap `HoldSeal` (~100 ms) on `₹12,000` payment | Does **NOT** save; ring cancels cleanly. |
| 2.3 | Press-and-hold `HoldSeal` for 700 ms (or hold `Enter` / accessible Confirm) | Vibrates (on Android), plays `pakka` chime, commits ₹12,000 payment once. |
| 2.4 | Tap `Nahi` on `PakkaSheet` | Cancels confirmation; 0 DB writes; retrying same `confirmationId` returns `409`. |
| 2.5 | Type `"Naresh ko 3 kilo chawal udhaar"` (unknown customer) | `PakkaSheet` triggers `new_party` warning before saving. |
| 2.6 | Type `"Ramesh ko 2 kilo cheeni, 120 cash"` (payment > ₹90 total) | `PakkaSheet` triggers `split_mismatch` warning. |
| 2.7 | With Ramesh balance ₹1,000 (limit ₹2,000): enter `+1000` vs `+1001` udhaar | `+1000` saves cleanly; `+1001` triggers `over_credit_limit`. |
| 2.8 | **200-vs-2000 outlier test**: enter `"Suresh ko 2000 cash"` on a shop where usual sale is ₹200 | **Expected**: warning/confirmation on 10× outlier. *(Known gap `S-04` — no outlier rule yet!)* |
| 2.9 | Save a sale, wait 10 s observing `UndoRing` | Ring drains smoothly & auto-hides after 10 s. |
| 2.10 | Tap `Undo` on card → confirm `Haan` | Card stamped **Undone**, balance reverts, **row is never deleted** (`status='undone'`). |
| 2.11 | Save `price_set` (`Sugar 45 → 46`), `khatam` (`Maggi khatam`), and `purchase`, then Undo each | Old price restored (`45`); `stock_events` & `price_history` marked `undone` (after migration `006`). |

## 3. Learning Loop (`"Badlo"` → `"Sikh liya ✓"`)
| # | Steps | Expected Result |
| --- | --- | --- |
| 3.1 | Save an entry for Ramesh → tap **Badlo** → change party to Suresh Shah | Old Ramesh entry marked undone; new Suresh entry saved; `count: 1` (hint shown, not trusted yet). |
| 3.2 | Repeat exact same correction a 2nd time | `count: 2`, `trusted: true` → **`Sikh liya ✓`** shown; future sentences use learned mapping. |
| 3.3 | Verify learned alias in a second shop (`shopB`) | `0` leaked aliases across shops (strict tenant isolation). |
| 3.4 | Disconnect internet → submit a fix | Fix queues in IndexedDB outbox and syncs when back online. |

## 4. Bill Scan OCR & JSON Validator
| # | Steps | Expected Result |
| --- | --- | --- |
| 4.1 | Open **Bill scan** → upload clear printed/handwritten bill photo | Review table shows matched supplier/items, `New` badges, `price badha (+X%)` when >5% above prior buy price. |
| 4.2 | Confirm scanned bill | Saves `purchase` with `source='photo'`, `parsed_by='L3'`, bill's date; checks pending supplier order. |
| 4.3 | Upload blurry/low-confidence (`<0.45`) or unreadable image | Shows `"Photo saaf nahi hai, dobara lo"`; nothing saved. |
| 4.4 | Verify negative rate, zero qty, empty `items`, or malformed JSON from vision | Rejected safely (1 retry on malformed JSON, then blurry message). |
| 4.5 | Check printed bill where `sum(items) !== total` (e.g., ₹2,100 vs ₹9,999) | **Expected**: flagged/rejected. *(Known gap `B-06` — `BillScanResultSchema` lacks total reconciliation!)* |

## 5. Smart Reorder, Standing Orders & Supplier Price Comparison
| # | Steps | Expected Result |
| --- | --- | --- |
| 5.1 | Open **Suppliers → Smart reorder** | Lists due nudges (`gap`, `khatam`, `standing`) with reasons. |
| 5.2 | Type `"Sharma se 20 kilo cheeni aur 10 kilo atta mangwao"` then `"atta hatao"` | Creates draft order (`wa.me` link), then updates open draft & regenerates link. |
| 5.3 | Scan a bill from Sharma Traders matching the pending order | Reports complete / missing / qty diff; updates status to `received` or `partial`. |
| 5.4 | Open **Supplier price comparison** | Cheapest supplier listed first per item. |

## 6. Reminders, 3-Day Throttle, Credit Limits & Customer Khata Link
| # | Steps | Expected Result |
| --- | --- | --- |
| 6.1 | Say `"Ramesh ko reminder bhejo"` (balance > 0) | Returns `wa.me/<phone>?text=...` + `upi://pay?...` + `/k/<token>` link. |
| 6.2 | Repeat `"Ramesh ko reminder bhejo"` immediately | Blocked with HTTP **429** (`REMINDER_THROTTLED`), shows `nextAt` date (3-day gap). |
| 6.3 | Send reminder to a **different** customer (Suresh, balance > 0) | Allowed (`200 OK`) — throttle is per customer. |
| 6.4 | Open `/k/<token>` in incognito browser | Shows **only** that customer's balance, **hides undone entries**, escapes any `<script>` XSS payload, and link follows the host/origin the app was opened on. |
| 6.5 | Say `"Ramesh ki limit 1000"` → Undo | Updates credit limit, then Undo restores previous limit. |

## 7. Local Data Q&A vs Gemini `Salah`, Spoken Dates & Employee Mode
| # | Steps | Expected Result |
| --- | --- | --- |
| 7.1 | Ask `"sabse zyada udhaar kiska hai?"`, `"kitna udhaar baaki?"`, `"is hafte kitna becha?"`, `"cheeni ka rate kya hai?"` | Answered locally at **L1 with zero AI calls**. |
| 7.2 | Ask `"Diwali ke liye kya stock rakhu?"` (with Gemini key vs keyless) | With key: Gemini reply with **`Salah`** badge. Keyless: friendly offline data-backed fallback. 0 DB writes. |
| 7.3 | Type `"kal Ramesh ko 2 kilo cheeni udhaar"` | Card shows **yesterday's IST date** AND **`typed`** (`source='text'`). |
| 7.4 | Set 4–6 digit Owner PIN in **Settings** → turn ON **Employee mode** | Undo, daily totals, `price_set`, `limit_set`, and `>₹1,000` entries blocked (`403` / owner approval). |
| 7.5 | Try turning OFF Employee mode with wrong PIN, then correct PIN | Wrong PIN rejected (`403`); correct PIN restores Owner mode. |

## 8. Daily Summary, Analytics, Khata Score & Offline/Security
| # | Steps | Expected Result |
| --- | --- | --- |
| 8.1 | Open **Today → Daily Summary** after split sale, payment, supplier pay, and 1 undone entry | Cash, UPI, card, udhaar given, udhaar collected, and supplier payments match to the paisa; undone excluded. |
| 8.2 | Open **Today → Analytics →** | All 5 `recharts` panels render (ageing `0-7/8-30/30+`, top customers, 30d trend, supplier spend, buy-price history). |
| 8.3 | Check new customer (no repayment history) in **Customers** | Khata score shows `Naya` / `beta` (`score: null`, no fake number). |
| 8.4 | Start server with copied `.env.example` (comment-only lines, no keys) | `/api/health` names missing keys (never values); Counter displays red setup banner. |
| 8.5 | Check Android Chrome layout (`360px` & `412px`), `Parchment`/`Night` themes, PWA install, offline reload | Zero horizontal overflow, readable Devanagari/Gujarati fonts, standalone launch works, cached shell loads offline. |
| 8.6 | Open `/unknown-route` and reload `/party/c1` directly | Clean `NotFound` page; deep-link reload works via SPA rewrite. |
