# Vyapaar Mitra — Manual QA & Testing Checklist (`docs/qa/TESTING.md`)

Run the app with `npm run demo` (API on `:8787`, web on `http://localhost:5173`).

## 0. Database Migrations to Run (Supabase SQL Editor)
Before testing live Supabase persistence for learning and v1.3 features:
- [ ] Run `supabase/migrations/005_learning.sql` (corrections & trusted aliases)
- [ ] Run `supabase/migrations/006_reorder_undo_settings.sql` (undo neutralising `stock_events`/`price_history`, `standing_orders`, `shop_settings`, owner PIN RPCs)

## 1. Core Voice, Confirmation Card, Learning & Bill Scan
- [ ] Speak or type `"Ramesh ko 2 kilo cheeni, 50 UPI baaki cash"` → confirm card shows ₹90 (UPI ₹50 + cash ₹40) with Undo.
- [ ] Tap **Badlo** on a card, fix a customer or item name twice → 2nd time shows **Sikh liya ✓** and future entries use it automatically.
- [ ] Tap **Undo** → card gets stamped Undone, balance returns, no row is deleted.
- [ ] Tap **Bill scan** → upload a bill photo → review table shows matched items, `New` badges, `price badha (+X%)` alerts when >5% above previous buy price.
- [ ] Confirm a scanned bill → saves `purchase` with `source = 'photo'`, `parsed_by = 'L3'`, bill's date, updates supplier payable & `price_history`, and checks any pending order from the same supplier.
- [ ] Upload a blurry/unreadable photo → shows `"Photo saaf nahi hai, dobara lo"`.

## 2. Smart Reorder (A)
- [ ] Open **Suppliers** → scroll to **Smart reorder (no stock count)**.
- [ ] Verify due nudges show `"X mangwani hai?"` with reason (`gap`, `khatam`, or `standing`).
- [ ] Speak `"Sharma se 20 kilo cheeni aur 10 kilo atta mangwao"` → creates draft card + WhatsApp `wa.me` link + pending order.
- [ ] Speak `"atta hatao"` → updates open order draft and gives updated `wa.me` link.
- [ ] Scan a bill from Sharma Traders → `orderMatch` reports complete or missing/qty differences; order status becomes `received` or `partial`.
- [ ] Add a standing order (e.g. Milk, 5 l, every 1 day) → appears in standing orders & due nudges.
- [ ] Click **Inactive sweep (45d)** → reports items unused for 45+ days.

## 3. Udhaar Reminders & Credit Limits (B)
- [ ] Say `"Ramesh ko reminder bhejo"` → returns WhatsApp + UPI link (`upi://pay?...`).
- [ ] Repeat `"Ramesh ko reminder bhejo"` immediately → blocked by 3-day throttle with next allowed date.
- [ ] Open **Customers → Ramesh Patel** → set credit limit (e.g. `₹1,500`) → message confirms.
- [ ] Make an udhaar sale crossing the limit → **"Pakka?"** warning fires before saving.
- [ ] Say `"Ramesh ki limit 1000"` → confirms and updates limit; **Undo** restores old limit.

## 4. Q&A Advisor & "Salah" (C)
- [ ] Ask `"sabse zyada udhaar kiska hai?"`, `"kitna udhaar baaki?"`, `"is hafte kitna becha?"`, `"is hafte kitna kharida?"`, `"cheeni ka rate kya hai?"` → answered locally at L1 with **zero AI calls**.
- [ ] Ask `"Diwali ke liye kya stock rakhu?"` → routed to Gemini, reply card displays **`Salah`** badge; nothing saved to DB.

## 5. Spoken Dates, `source: "text"`, Employee Mode + PIN, Price Comparison & Undo (D)
- [ ] Type `"kal Ramesh ko 2 kilo cheeni udhaar"` → confirm card shows yesterday's date AND `typed` indicator (`source: "text"`).
- [ ] Test `"parson"` and `"somvar ko"` → saved with correct past IST date (never future).
- [ ] Open **Settings → Employee mode & Owner PIN** → set a 4–6 digit PIN → enable Employee mode (no PIN required).
- [ ] While Employee mode is ON: try Undo or Daily Summary → blocked (`403`); try disabling Employee mode with wrong PIN → rejected (`403`); with correct PIN → returns to Owner mode.
- [ ] Open **Suppliers → Supplier price comparison** → shows cheapest supplier first per item.
- [ ] Save a `khatam`, a `price_set`, and a `purchase`, then Undo each → `stock_events` and `price_history` rows are marked `undone` (never deleted) when migration 006 is applied.

## 6. Daily Summary, Analytics & Khata Score
- [ ] Open **Today → Daily Summary** → shows real cash/UPI/card, udhaar given/collected, supplier payments, reorder due, buy-price rises; test **Sunao (hi-IN)** and **WhatsApp share**.
- [ ] Open **Settings** → check **Closing time (auto daily summary)** input saves cleanly.
- [ ] Open **Today → Analytics →** → verify all 5 `recharts` sections load real numbers (ageing `0-7 / 8-30 / 30+`, top customers, 30-day trend, supplier spend, buy-price history dropdown).
- [ ] Open **Customers** → verify Khata score badge labelled `beta` (or `Naya` for customers with little history) next to names.
