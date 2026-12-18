<!-- OWNER: Hardik -->
# Vyapaar Mitra — 5-Minute Round 1 Pitch Script

**Total Time**: 5:00 (300 seconds)  
**Target Problem Statement**: PS-19 — AI Agent for Small Businesses  
**Data Integrity Note**: All market/survey assumptions below are explicitly tagged `[ASSUMPTION — label on slide]`. All system latency, test counts, and accuracy numbers are measured directly from this repository (`@vyapaar/core` on 18 Dec 2026).

---

## Round 1 Judging Criteria Mapping

| Criterion | Weight | Where Addressed in Script |
| --- | ---: | --- |
| **Problem** | 20 | 0:00–1:25 (Shopkeeper story + Kirana paper/typing friction with labeled numbers) |
| **Approach & Feasibility** | 20 | 1:25–2:45 + 3:25–4:05 (Live 3-line demo + why we beat Khatabook/OkCredit + 3-layer architecture & deterministic safety rules) |
| **Innovation** | 20 | 2:45–4:05 (Voice-first split math, L1->L2->L3 hybrid AI where AI never writes to DB directly, "pakka?" guardrails) |
| **Progress & Plan** | 25 | 1:25–2:45 + 4:05–4:40 (Working PWA + core engine passing 129 Vitest checks at 0.33 ms median + Round 2 & Finale roadmap) |
| **Presentation & Q&A** | 15 | Full 5:00 delivery + crisp Q&A sheet (`docs/pitch/qa.md`) |

---

## Section-by-Section Timed Script

### 1. The Shopkeeper Story (`0:00 – 0:35` · 35 sec) — *Criteria: Problem (20)*
> **Slide 1 & 2**  
> "Imagine it's 8:30 PM at Shree Ganesh Kirana. Four customers are waiting at the counter. Ramesh bhai takes 2 kilos of sugar—₹90—pays ₹50 on UPI, hands over ₹40 cash, and walks out. Two minutes later, another regular asks for ₹140 of dal on udhaar.  
> Right then, the shopkeeper has a choice: stop serving the line to type three screens in an app, scribble it on a loose paper slip—or trust memory. At rush hour, entries get skipped. And every skipped udhaar entry is money straight out of the shopkeeper's pocket."

### 2. The Problem with Numbers (`0:35 – 1:25` · 50 sec) — *Criteria: Problem (20)*
> **Slide 2**  
> "India has an estimated **1.2 to 1.3 crore kirana stores** *(Redseer figure from our proposal — verify citation before final export)*, and the majority still fall back on paper khata or mental notes during peak hours.  
> Look at what happens even with digital khata apps today:  
> - **~60 seconds per entry** `[ASSUMPTION — benchmark target vs ~5 s voice entry, PRD_SRS]` to unlock, search customer, type items, split UPI vs cash, and save. During rush hour, that's impossible.  
> - **5 to 10% revenue/udhaar leakage** `[ASSUMPTION — rough industry estimate for forgotten credit & delayed collections; label clearly as estimate]` happens not because shopkeepers don't want records, but because **typing breaks the counter flow**.  
> - Existing apps treat a kirana shop like an accountant's desk. A kirana owner runs their shop by **talking** — in Hinglish, Hindi, or Gujarati."

### 3. The Live Demo — 3 Lines (`1:25 – 2:45` · 80 sec) — *Criteria: Approach & Feasibility (20), Progress & Plan (25)*
> **Slide 3 (Switch to Live Phone / Cast Screen)**  
> "So we built **Vyapaar Mitra** — a voice-first AI munim that turns spoken Hinglish, Hindi, and Gujarati into verified ledger actions in under a second. Let's run three real lines live right now."  
>
> **Demo Line 1 — Split Payment (UPI + Cash):**  
> *(Tap Mic, speak clearly)*: **`"Ramesh ko 2 kilo cheeni, 50 UPI baaki cash"`**  
> "Watch what happened: zero forms. Our engine looked up sugar at ₹45/kg, calculated ₹90, split ₹50 UPI and ₹40 cash, timestamped both, and showed a **confirmation card with a 10-second Undo**. One sentence, saved in **under 1 millisecond** locally."  
>
> **Demo Line 2 — Balance Question (Nothing Saved):**  
> *(Tap Mic)*: **`"Ramesh ka kitna baaki?"`**  
> "Mitra knows this is a **question**, not a transaction. It queries the live ledger view — **nothing is written to the database** — and gives us the exact due plus a one-tap **WhatsApp reminder with a pre-filled UPI link**."  
>
> **Demo Line 3 — Risky Save Safety Gate (`pakka?` + HoldSeal):**  
> *(Tap Mic)*: **`"Sharma ko 12000 payment"`**  
> "Now ₹12,000 is above the shop's ₹5,000 safety limit. Instead of blindly saving an AI guess, our deterministic safety code intercepts it and asks: **`'₹12,000 Sharma Traders ko, pakka?'`** Notice the brass **HoldSeal** — the owner must **press and hold for 700 milliseconds** (no accidental pocket tap) before it commits."

### 4. Why We Beat Khatabook, OkCredit & WhatsApp Bots (`2:45 – 3:25` · 40 sec) — *Criteria: Innovation (20), Approach & Feasibility (20)*
> **Slide 4**  
> "Why doesn't a kirana owner just use Khatabook, OkCredit, or a generic WhatsApp chatbot?  
> 1. **vs Khatabook / OkCredit / Vyapar**: Those are **form-first** ledgers. They cannot turn *'2 kilo cheeni, 50 UPI baaki cash'* into an itemized split entry in one breath, and they don't answer business questions or take price updates by voice.  
> 2. **vs Generic WhatsApp / LLM Bots**: Sending every routine sale to a cloud LLM costs money, takes 2–4 seconds, hallucinates numbers, and mixes up Gujarati *'ne'* (paid **to**) vs Hindi *'ne'* (paid **by**).  
> **Vyapaar Mitra is voice-first, code-validated, and built around Indian postpositions and split payments from day one.**"

### 5. The 3-Layer AI & Deterministic Safety Architecture (`3:25 – 4:05` · 40 sec) — *Criteria: Innovation (20), Approach & Feasibility (20)*
> **Slide 5**  
> "Under the hood, we don't send every rupee to Gemini. We use a **3-Layer Hybrid AI Pipeline**:  
> - **Layer 1 (Live today)**: Our own deterministic TypeScript + Fuse.js parser (`@vyapaar/core`). It normalizes Devanagari, Gujarati script, and Hinglish number words, detects language direction, and runs in **0.33 to 0.57 ms median** locally on the phone — handling **80% of Hinglish** and **66.7% overall** on our 48-sentence adversarial test set today, at **₹0 cloud cost**.  
> - **Layer 2 (Round 2+)**: A fine-tuned **Gemma** small model trained on real shopkeeper `corrections` so local slang and dialects resolve offline/on-edge.  
> - **Layer 3 (Live fallback)**: **Gemini** is called *only* when L1 confidence drops below `0.8` or the user asks open-ended advice (*'Diwali pe kya extra rakhu?'*).  
> **Crucial rule: The AI never writes to the database directly.** Every layer outputs one strict `Zod`-validated `Envelope`, deterministic code runs `safetyCheck()`, and balances are computed by SQL views—never stored as mutable numbers."

### 6. Roadmap: Round 2 & Finale (`4:05 – 4:40` · 35 sec) — *Criteria: Progress & Plan (25)*
> **Slide 6**  
> "Here is where we are and where we go next:  
> - **Done for Round 1**: Core L1 parser + shared contracts (`129/129` Vitest tests passing), React PWA with mic & Undo/Pakka cards, Supabase schema + RLS, and Hono + Gemini L3 API.  
> - **Round 2 (Tomorrow)**:  
>   1. **Udhaar Collection Agent**: scheduled WhatsApp reminders with read-only `/k/:token` customer khata + UPI QR/deep link, plus credit-limit alerts.  
>   2. **Smart Buying**: Gemini Vision bill-photo scan (`POST /api/bill`), `'khatam'` reorder lists, and supplier price-rise alerts.  
>   3. **Offline Queue & Android APK**: Dexie IndexedDB offline sync + Capacitor APK wrapper + Gemma Layer 2.  
> - **Finale (Sunday)**: **Khata-to-Credit Score** for formal lender access, **Group Buying** across nearby kiranas, and **NFC Khata Cards** for tap-and-pay regulars."

### 7. Impact & Close (`4:40 – 5:00` · 20 sec) — *Criteria: Problem (20), Presentation (15)*
> **Slide 7 & 8**  
> "If a single kirana saves just **15 minutes a day** `[ASSUMPTION]` and recovers **1–2% of forgotten udhaar** `[ASSUMPTION]`, Vyapaar Mitra pays for itself in week one—without changing how the shopkeeper talks or runs their counter.  
> **Speak like a shopkeeper. Keep books like a CA. Never lose an udhaar.** Thank you — we're ready for your questions."
