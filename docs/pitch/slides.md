<!-- OWNER: Hardik -->
# Vyapaar Mitra — 8-Slide Deck Outline (Exact Text + Architecture Spec)

Every assumption-based metric is explicitly marked `[ASSUMPTION]` so judges see clear separation between measured repo metrics and market/impact projections.

---

## Slide 1 — Title & Hook
- **Slide Title**: `Vyapaar Mitra`
- **Subtitle**: `Voice-First AI Munim for India's Kirana Stores (PS-19)`
- **Exact Body Text**:
  - **One voice message in Hinglish, Hindi, or Gujarati → Verified Khata Entry in < 1 second.**
  - Confirmation card with 10-sec Undo · `"Pakka?"` guard on risky saves · AI never writes to DB directly
  - Team **JustUsLeague** · PU Digital Hackathon 2.0 · 18 Dec 2026
- **Visual Cue**: Phone mockup showing the big orange Mic button and a green confirmation card (`Ramesh Patel: Sugar 2 kg ₹90 · UPI ₹50 + cash ₹40`).

---

## Slide 2 — The Problem: Rush Hour Breaks Typing Apps
- **Slide Title**: `1.2–1.3 Crore Kiranas Run on Talk, Not Forms`
- **Exact Body Text**:
  - **Scale**: ~1.2 to 1.3 crore kirana stores in India *(Redseer figure from proposal — verify citation)* still rely on paper khata or memory at peak hours.
  - **Why typing apps fail at the counter**:
    - Typing a split sale takes **~60 seconds** `[ASSUMPTION — target baseline vs ~5 s voice]` across 3+ screens—impossible with 4 customers waiting.
    - Forgotten udhaar, missed *"khatam"* reorders, and late supplier tracking cause **~5–10% revenue/margin leakage** `[ASSUMPTION — industry estimate]`.
    - Shopkeepers speak **Hinglish, Hindi, and Gujarati** naturally—often mixing scripts, pack sizes (*1 bori = 50 kg*), and split payments in one breath.
- **Visual Cue**: Split comparison visual: crowded kirana counter with paper slips vs 1-tap mic.

---

## Slide 3 — Live Demo: 3 Sentences, Zero Forms
- **Slide Title**: `Live Demo: Counter Speed with Built-In Safety`
- **Exact Body Text**:
  1. **Split Payment**: `"Ramesh ko 2 kilo cheeni, 50 UPI baaki cash"`
     → `Sugar 2 kg ₹90 · UPI ₹50 + cash ₹40` (saved with 10-sec **Undo**)
  2. **Balance Question (Nothing Saved)**: `"Ramesh ka kitna baaki?"`
     → Reads live ledger view + generates **WhatsApp reminder with UPI link**
  3. **High-Value Guard (`Pakka?`)**: `"Sharma ko 12000 payment"`
     → Triggers deterministic `"₹12,000 Sharma Traders ko, pakka?"` dialog (> ₹5,000 limit) before saving
- **Visual Cue**: Live Android Chrome / PWA screen cast (backup video queued on Slide 3 fallback hotkey).

---

## Slide 4 — Why We Beat Khatabook, OkCredit & Generic Bots
- **Slide Title**: `Built for Spoken Kirana Reality, Not Generic Forms or Raw LLMs`
- **Exact Table Text**:

| Capability | Khatabook / OkCredit | Generic LLM / WhatsApp Bot | **Vyapaar Mitra** |
| --- | --- | --- | --- |
| **Input Flow** | Multi-screen typed forms | Slow 2–4 s cloud round-trip | **1-breath voice → < 1 ms local card** |
| **Split Math** | Manual split entry | Prone to arithmetic drift | **Code-enforced split & remainder math** |
| **Safety & Audit** | Manual delete/edit | LLM can hallucinate writes | **`"Pakka?"` gate + soft Undo (`undone`)** |
| **Hindi vs Gujarati** | UI translation only | Confuses *"X ne"* direction | **Script/verb-aware postposition rules** |
| **Zero-App Customer Pay** | App/SMS heavy | Plain text | **WhatsApp link + UPI deep link + `/k/:token`** |

---

## Slide 5 — 3-Layer AI & Architecture Diagram
- **Slide Title**: `3-Layer Hybrid AI: Fast & Free Locally, Smart When Needed`
- **Exact Body Text**:
  - **Layer 1 (Live)**: `@vyapaar/core` deterministic + Fuse.js parser — **0.19–0.45 ms median**, **₹0 cloud cost**, handles **46/48 (95.8%)** realistic multilingual sentences (**Gujarati 16/16, Hindi 11/12, Hinglish 19/20, chit-chat 4/4**) & **89/89** core cases today.
  - **Layer 2 (Live optional / Fine-tuned R2+)**: **Gemma** via Ollama (`gemma3:4b` reachable; fine-tuned on shopkeeper `corrections` in Round 2).
  - **Layer 3 (Live Fallback)**: **Gemini** (`gemini-3.1-flash-lite`) via Hono `/api/parse-l3` only when `confidence < 0.8` or intent is `chat`/advice (with offline advice fallback).
  - **Golden Rule**: **AI never touches Postgres.** Every layer returns one `Zod`-validated `Envelope` → deterministic `safetyCheck()` → Postgres RPC `save_action()`.

### Architecture Diagram Description (for Slide Graphic / Mermaid)
- **Visual Layout (Left-to-Right Pipeline)**:
  1. **Box 1 (Phone PWA — `apps/web`)**: Big Mic (`Web Speech API: hi-IN / gu-IN / en-IN`) + Typed Fallback → emits `raw text`.
  2. **Box 2 (Layer 1 On-Device Core — `packages/core`)**: `normalize()` (Devanagari/Gujarati → Latin, number words, `bori`/`peti`) → `understand()` + `Fuse.js` → `safetyCheck()`.
  3. **Decision Diamond (`Envelope.route`)**:
     - Branch A (`route === 'card'` & `confidence >= 0.8`): Show `PakkaDialog` if `needsConfirm` → `ConfirmCard` with 10s Undo → `DataPort.saveAction()`.
     - Branch B (`route === 'answer'`): Read-only query (`balanceOf` / `todaySummary`), **0 DB writes** + WhatsApp/UPI deep link.
     - Branch C (`route === 'l3'` or `confidence < 0.8`): `AgentPort.parseL3()` → **Hono Server (`apps/api`)** → **Layer 2 Gemma (R2)** / **Layer 3 Gemini** → returns same `Zod Envelope` → re-runs `safetyCheck()`.
  4. **Box 4 (Data & Security — `supabase/`)**: Postgres RPC `save_action(jsonb)` + `undo_last()` (`status = 'undone'`, never `DELETE`) + SQL Views (`party_balances`, `day_summary`) + RLS per `shop_id`.

```mermaid
flowchart LR
  Mic["Phone PWA (Web Speech / Text)"] --> L1["L1: @vyapaar/core (~0.5 ms, ₹0)"]
  L1 -->|"route: answer"| ReadDB["Read Ledger Views (0 writes)"]
  L1 -->|"route: l3 / conf < 0.8"| API["Hono API -> L2 Gemma (R2) / L3 Gemini"]
  API -->|"Zod Envelope + safetyCheck()"| Gate
  L1 -->|"route: card"| Gate{"needsConfirm? (pakka?)"}
  Gate -->|"Yes -> Haan / No"| Save["Postgres RPC save_action() + RLS"]
  Save --> Card["ConfirmCard + 10s Soft Undo"]
```

---

## Slide 6 — Progress Today & Hackathon Roadmap
- **Slide Title**: `Built Today (Round 1) & Execution Plan (Round 2 → Finale)`
- **Exact Body Text**:
  - **Live Today (`npm run demo`)**:
    - Monorepo with shared Zod contracts (`@vyapaar/core`), **160 core + 16 API = 176 automated tests passing**
    - Paper × Onyx React PWA (`Home`, `Grahak`, `Supplier`, `PartyLedger`, `Aaj`, `Settings`) — WCAG-AA audited, `HoldSeal` 700 ms confirm, `UndoRing`, swipe-to-remind
    - Live Supabase Postgres + RLS (`001`–`004` migrations: 14 tables, 12 views, atomic `save_action` / `undo_last`, auto fallback to seeded demo shop)
    - Hono API with 3-layer routing (L1 → L2 Ollama Gemma → L3 Gemini Flash), advisor route + offline fallback, and XSS-safe `/k/:token` my-khata page
  - **Round 2 (Sat)**: Udhaar collection agent (scheduled reminders + credit-limit warnings), Smart Buying (Gemini bill-photo OCR, *"khatam"* reorder list, supplier price comparison), Dexie offline queue, Gemma Layer 2, Capacitor Android APK.
  - **Finale (Sun)**: Khata-to-Credit Score (consent-based lender readiness), Group Buying across local kiranas, NFC Khata Card.

---

## Slide 7 — Impact & Business Model
- **Slide Title**: `Real Kirana Impact with Sustainable Unit Economics`
- **Exact Body Text**:
  - **Shopkeeper Impact**:
    - **~15–20 min/day saved** `[ASSUMPTION]` by replacing ~60 s typed entries `[ASSUMPTION]` with < 5 s voice entries.
    - **1–2% udhaar recovery uplift** `[ASSUMPTION]` via instant WhatsApp + pre-filled UPI links.
    - **Zero training barrier**: works on a ₹7,000 Android phone in Chrome with 48px+ touch targets.
  - **Business Model**:
    1. **Free Core Khata** (voice entry, customer ledger, WhatsApp/UPI reminders) for viral kirana adoption; 80%+ local L1 parsing keeps marginal AI cost near ₹0.
    2. **Pro Shop Tier** (₹99–₹199/mo `[ASSUMPTION]`): supplier bill OCR, reorder nudges, price-rise alerts, employee mode.
    3. **Fintech / B2B Layer**: Consent-based Khata-to-Credit Score for NBFC/bank working-capital partnerships + group buying.

---

## Slide 8 — Tools, Libraries & Acknowledgements
- **Slide Title**: `Built With & Acknowledgements`
- **Exact Body Text**:
  - **Frontend & PWA**: React 19, TypeScript, Vite, Tailwind CSS, `vite-plugin-pwa`, React Router, `lucide-react`, `qrcode.react`, Web Speech API (`hi-IN`, `gu-IN`, `en-IN`)
  - **Core Engine & Validation**: `fuse.js` (fuzzy matching), `zod` (shared Envelope contract), `vitest` + `tsx --test` (**176 tests**)
  - **Backend, AI & Data**: Supabase (Postgres + RLS), Hono, Ollama + Gemma (`gemma3:4b`), `@google/genai` (`gemini-3.1-flash-lite`), WhatsApp Click-to-Chat (`wa.me`), UPI Deep Links (`upi://pay`)
  - **Hosting & Planned R2 Stack**: Vercel, Dexie (IndexedDB, R2), fine-tuned Gemma (R2), Capacitor (APK, R2)
  - **AI Coding Assistants**: Google Antigravity, Claude Code, OpenAI Codex *(confirm exact list used across team before presenting)*
