<!-- OWNER: Hardik -->
# Vyapaar Mitra — Judge Q&A Sheet (14 Questions)

Every answer below is grounded in the implemented architecture (`packages/core`, `apps/web`, `apps/api`, `supabase/`), measured test results (`data/test-results.md`), and `docs/product/PRD_SRS.md`. Assumptions are explicitly labeled.

---

### 1. How is Vyapaar Mitra different from Khatabook, OkCredit, or Vyapar?
Those apps are **form-first digital ledgers**: during rush hour a shopkeeper still has to unlock the phone, pick a party, type amounts, and select payment modes (~60 s `[ASSUMPTION]`). Vyapaar Mitra is **voice-first and multi-intent**: one sentence (*"Ramesh ko 2 kilo cheeni, 50 UPI baaki cash"*) prices the item from shop memory, computes the split, timestamps it, and saves with a 10-second Undo—plus handles *"khatam"* reorder signals, voice price updates, and business Q&A in the same mic bar.

### 2. Why won't a generic WhatsApp bot or ChatGPT wrapper do this?
Three reasons:
1. **Cost & Latency**: Sending every ₹20 biscuit sale to a cloud LLM adds 2–4 s latency and token cost. Our Layer 1 engine runs in **< 1 ms** locally for ₹0.
2. **Linguistic Precision**: Hindi *"Ramesh ne 500 diye"* means Ramesh paid us (`payment_in`), while Gujarati *"Sharma ne 2000 aapya"* means we paid Sharma (`payment_out`). Our parser explicitly switches direction rules by script and Gujarati verb markers.
3. **Safety**: Generic bots hallucinate totals or mutate state freely. Our AI **never writes to Postgres directly**.

### 3. "Isn't this just an AI wrapper?"
No—**46 of 48 (95.8%)** realistic multilingual sentences (and **89 of 89** core sentences) execute **without calling any LLM at all**, via our own deterministic TypeScript + `Fuse.js` engine (`packages/core`) at **0.19–0.45 ms median**. Even when Layer 2 (Gemma) or Layer 3 (Gemini) is triggered for ambiguous sentences, it only returns a `Zod`-validated JSON `Envelope`, which our deterministic `safetyCheck()` and Postgres RPC `save_action()` validate before any write happens.

### 4. What happens if the AI mishears a number, party name, or amount?
Three layers of protection:
1. **Confirmation Card + Soft Undo**: Every saved card shows the exact parsed breakdown and a 10-second **Undo** button (or voice *"Last wala galat tha"*). Undo **never deletes** rows—it marks `status = 'undone'` (`undo_last`) for a full audit trail.
2. **"Pakka?" Gate**: Amounts above `confirm_limit` (default ₹5,000), any `undo`, any `new_party` / `new_item`, split mismatches, or credit-limit breaches force an explicit `"Haan / Nahi"` confirmation dialog before writing.
3. **Alias Learning**: Corrections call `learnFromCorrection()` and save the misheard phrase as an alias so the parser gets it right on the very next sentence.

### 5. How accurate is it on Hindi and Gujarati, especially accents and script mixing?
We evaluated `@vyapaar/core` on **48 realistic test sentences** across Hinglish, Hindi Devanagari, and Gujarati (`data/test-sentences.json`, re-run 19 Dec):
- **Overall L1 strict accuracy**: **46 / 48 (95.8%)** at **0.45 ms median** *(up from 32/48 = 66.7% on 18 Dec)*
- **Gujarati**: **16 / 16 (100.0%)**
- **Hinglish**: **19 / 20 (95.0%)** *(only `VM-28` display folding `Colgate Tuthpaste`, deferred R2)*
- **Hindi Devanagari**: **11 / 12 (91.7%)** *(only `VM-40` returning `qty: 1` instead of `50` across `"gehun ka ata"`)*
- **Chit-chat safety**: **4 / 4 (100.0%)** routed to `l3`, nothing saved
- **Core regression suite**: **89 / 89 (100%)**
Anything L1 misses or marks `confidence < 0.8` routes automatically to Layer 2 (Ollama Gemma) and Layer 3 (`gemini-3.1-flash-lite` via `/api/parse-l3`).

### 6. How do you protect shopkeeper privacy and customer data?
- **Row Level Security (RLS)** on every Supabase table ensures a user can only read/write rows belonging to their `shop_id`.
- **Server-Only Secrets**: The Gemini API key and Supabase service key live only in `apps/api` server environment variables—never shipped to the browser.
- **Scoped Customer Links**: The `/k/:token` my-khata link uses a random 16-byte `khata_token` served via the backend, showing only that customer's own balance and UPI pay button.

### 7. What is your business model? Can ₹0-margin kiranas pay for this?
Three-stage monetization (all projections labeled `[ASSUMPTION]`):
1. **Free Core Khata**: Voice entries, ledger, and WhatsApp/UPI reminders stay free to drive adoption—feasible because Layer 1 handles routine entries at ₹0 AI cost.
2. **Paid Pro Tier (Round 2 features)**: Bill photo OCR, automated supplier order reconciliation, price-rise alerts, and employee access controls.
3. **Fintech & B2B Partnerships (Finale+)**: Consent-based **Khata-to-Credit Score** for NBFCs/banks to underwrite working-capital loans, plus hyperlocal **group buying** margins with wholesalers.

### 8. How does this scale to 100,000+ shops without blowing up LLM costs?
Because **80%+ of daily entries** (routine sales, payments, balance queries, *"khatam"* signals) resolve in **Layer 1 on the shopkeeper's phone** in under 1 ms using cached `ShopMemory` (`parties` + `items`). Only ambiguous tail sentences and advice queries hit `/api/parse-l3` (Gemini Flash), and Round 2 adds a fine-tuned **Gemma** Layer 2 trained on our `corrections` table to push cloud calls even lower.

### 9. What happens when shop Wi-Fi or mobile data drops (offline use)?
- **Round 1 today**: Layer 1 (`@vyapaar/core`) already runs 100% locally in-browser with zero network calls; typed text works offline on cached `ShopMemory`, though Chrome's Web Speech API requires internet for STT and Supabase sync needs connectivity.
- **Round 2**: **Dexie (IndexedDB)** queues offline entries locally and syncs to Supabase when signal returns, paired with **offline Indic speech / Gemma Layer 2** on the roadmap for Capacitor APK.

### 10. Why did you explicitly exclude full stock counting?
A typical neighborhood kirana stocks 1,500–3,000 SKUs `[ASSUMPTION]` across loose grains, sachets, and local brands with no barcodes. Asking an owner to count every Parle-G packet guarantees app abandonment within a week. Instead, Vyapaar Mitra tracks **intent-driven inventory**: `"Maggi khatam"` adds to the reorder list instantly, `"Sharma se 2 bori cheeni aayi"` logs purchases, and Round 2 adds **purchase-rhythm reorder nudges** without tedious stock audits.

### 11. Why use WhatsApp click-to-chat instead of the official WhatsApp Business API?
Zero onboarding friction and zero per-message cost on day one. Every kirana owner already has WhatsApp installed. `whatsappReminder()` builds a `https://wa.me/<phone>?text=...` deep link with a polite Hinglish message, exact due amount, and a `upi://pay` link—so the owner taps once, sends from their own trusted number, and the customer needs no new app.

### 12. How do you prevent an employee or helper from deleting entries or committing fraud?
Our SRS defines **Employee Mode** (`role = 'employee'`):
- `safetyCheck()` enforces `employee_limit` (default ₹1,000): any entry above ₹1,000 or any `undo` triggers `"Owner ki permission chahiye"`.
- Postgres RLS blocks employees from viewing shop totals or deleting rows.
- Every save records `created_by`, `raw_text`, `source`, and `parsed_by`, and Undo only flips `status = 'undone'`, preserving a tamper-evident ledger.

### 13. Why is the database balance a SQL view instead of a stored column?
If a stored `balance` column ever gets out of sync during a partial write, concurrent edit, or undo, trust in the khata is destroyed permanently. In Vyapaar Mitra, customer balance is **always computed** by `party_balances` (udhaar splits on active sales minus active `payment_in`), and `save_action(jsonb)` commits transaction + splits atomically in one Postgres function.

### 14. Will this actually run on a ₹7,000 Android phone?
Yes—that is a core non-functional requirement (SRS 5.2). `apps/web` is a lightweight Vite + React PWA (no heavy 3D/ML runtime shipped to the client in Round 1), with large 48px+ touch targets (`MicButton` is `64px × 64px`), mobile viewport (`max-w-md`, `h-dvh`), and installability to the Android home screen. During our Phone QA audit, we already caught and logged missing PWA PNG icons and list scroll-height (`h-full`) fixes for Tirth before live testing.
