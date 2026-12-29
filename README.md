# Vyapaar Mitra

**A shopkeeper says "Ramesh ne 500 diye", and the entry is in the ledger.** Vyapaar Mitra is a voice-first AI munim (bookkeeper) for Indian kirana shops, built by **Team JustUsLeague** for PU Digital Hackathon 2.0.

Many small shops still track credit in a paper khata, because typing into an app takes too long at a busy counter. Here the owner just speaks, checks the card and moves on.

Speaks **Hinglish, Hindi, Gujarati, and English**. Every entry flows through a **confirm card with Undo** and `"pakka?"` safety checks. **The AI never writes to the database directly**, and **we never count stock** (purchases only record incoming goods, dates, and prices).

---

## System Architecture

```mermaid
flowchart LR
  User["Shopkeeper / Employee<br/>(Voice · Text · Bill Photo)"] --> Web["apps/web<br/>React + Vite PWA (:5173)<br/>Web Speech + MediaRecorder fallback"]
  Web -->|/api & /k proxy| Api["apps/api<br/>Hono REST API (:8787)"]

  subgraph AI["Tiered AI & Perception"]
    L1["L1: packages/core<br/>Rules + Fuse.js + Learned Aliases<br/>(&lt; 1 ms local)"]
    L2["L2: Ollama<br/>gemma3:4b<br/>(optional local GPU)"]
    L3["L3: Gemini Flash<br/>gemini-3.1-flash-lite<br/>(parse · advice · OCR · audio)"]
  end

  Api --> L1
  L1 -->|low confidence / chat| L2
  L2 -->|timeout / invalid| L3
  Api -->|/api/scan-bill| L3
  Api -->|/api/transcribe| L3
  Api -->|Zod + safetyCheck| Data["packages/data<br/>DataPort (Supabase / Mock)"]
  Data --> DB[("Supabase Postgres<br/>Migrations 001–008 + RLS")]
  Api -->|wa.me · upi://pay · /k/token| Links["WhatsApp · UPI · Khata Link"]
```

---

## Voice, Text & Bill Pipeline

```mermaid
sequenceDiagram
  actor Shop as Shopkeeper
  participant Web as Web PWA (useSpeech)
  participant API as Hono API
  participant Core as L1 Parser + Safety
  participant L2 as L2 Ollama (gemma3:4b)
  participant L3 as L3 Gemini (3.1-flash-lite)
  participant DB as Supabase Postgres

  Shop->>Web: Speak (1.5s silence commit) or type
  alt Web Speech unavailable / network error
    Web->>API: POST /api/transcribe (MediaRecorder audio)
    API->>L3: Transcribe hi-IN / gu-IN / en-IN
    L3-->>Web: Transcript text
  end
  Web->>API: POST /api/message
  API->>Core: understand() (L1)
  alt L1 confidence >= 0.8 (most entries)
    Core-->>API: Envelope (layer: L1)
  else Unclear / colloquial
    API->>L2: JSON parse (fast mode, 4.5s cap)
    alt L2 valid & conf >= 0.8
      L2-->>API: Envelope (layer: L2)
    else Fallback
      API->>L3: Strict schema parse / "Salah" advice
      L3-->>API: Envelope (layer: L3)
    end
  end
  API->>Core: Zod validate + ID guard + safetyCheck()
  alt Needs "pakka?" (big amount, new party, over limit, undo)
    API-->>Web: PakkaSheet confirmation prompt
    Shop->>API: POST /api/confirm
  end
  API->>DB: save_action() RPC (never direct AI write)
  DB-->>Web: Confirm card with Undo & "Badlo" learning
```

---

## Models Used

| Layer | Model | Runs Where | Used For |
| --- | --- | --- | --- |
| **L1** | Deterministic rules + `Fuse.js` + learned aliases | Local (`packages/core`) | Fast parsing (~0.3 ms median), spoken dates, local data Q&A |
| **L2** | **`gemma3:4b`** *(alt: `gemma4:e2b`)* | Local Ollama (`:11434`, optional) | Offline parse fallback (JSON mode, 4.5 s cap) |
| **L3** | **`gemini-3.1-flash-lite`** | Google Gemini API (`@google/genai`) | Cloud parse fallback, `"Salah"` advice, Bill OCR, cross-browser voice backup |

Set model IDs in `.env` (`GEMINI_MODEL`, `OLLAMA_MODEL`) — never hard-coded in source.

---

## Status

A working hackathon prototype. The repo has **326 automated tests** (234 for the core parser, 92 for the API), and everything runs in demo mode without any keys.

Before using it with a real shop:

- **Turn login on.** `AUTH_MODE` is `off` by default so the demo opens straight away. Set `AUTH_MODE=enforce` and a private `AUTH_SECRET`. See [`docs/api/auth.md`](docs/api/auth.md).
- **Review the database policies.** Migration `004` allows anonymous access to the seeded demo shop.

---

## Quick Start

Full prerequisites, environment variables, browser notes, and troubleshooting: **[`REQUIREMENTS.md`](REQUIREMENTS.md)**.

```bash
# 1. Get the code and install (Node.js 22+)
git clone https://github.com/MazedOut/Vyapaar_Mitra.git
cd Vyapaar_Mitra
npm install

# 2. Copy env template (works in demo mode even with zero keys)
cp .env.example .env

# 3. (Optional) Start local L2 Ollama
ollama pull gemma3:4b
ollama serve

# 4. Run API (:8787) + Web PWA (:5173) together
npm run demo

# 5. Run all tests & production build
npm test
npm run build
```

*(Windows PowerShell: use `npm.cmd` if execution policy blocks `npm.ps1`.)*

### Local URLs
- **Web App:** `http://localhost:5173`
- **API Health:** `http://localhost:8787/api/health`
- **Settings Persistence Check:** `http://localhost:8787/api/settings?shopId=11111111-1111-4111-8111-111111111111`

---

## Key Features

- **Voice-first entries & edits:** Hinglish, Hindi, Gujarati, English · `1.5 s` silence detection · automatic `MediaRecorder → Gemini /api/transcribe` fallback for Brave, Edge, Arc, Firefox, and VPNs.
- **Safety & Learning:** Confirm card with Undo (also neutralises `price_history` & `stock_events`), `"pakka?"` guardrails, `"Badlo"` field corrections (`1` fix = hint, `2` identical fixes = trusted `"Sikh liya ✓"`).
- **Bill / photo scanning:** Camera/gallery upload → compressed JPEG → Gemini Vision (`POST /api/scan-bill`) → fuzzy + learned matching → editable review table → `>5%` buy-price rise alert.
- **Smart reorder:** Learned purchase-gap nudges, `"khatam"` signals, standing orders, voice order draft/edit → WhatsApp `wa.me` link, scanned-bill vs pending-order matching, 45-day inactive item sweep.
- **Udhaar, Reminders & Khata:** Customer credit limits with warnings, 3-day reminder throttle with WhatsApp + `upi://pay` links, read-only `/k/<token>` customer khata page, beta Khata score (`0–100` / `"Naya"`).
- **Analytics & Daily Summary:** Cash vs UPI, udhaar given/collected, supplier payments, buy-price rises, `hi-IN` read-aloud, closing-time auto trigger, WhatsApp share, and 5 Recharts visualizations.
- **Advisor & Modes:** Zero-AI local data Q&A vs Gemini advice labelled `"Salah"`, spoken past dates (`kal`, `parson`, `somvar`), `source: "text"` tracking, supplier price comparison, and Employee Mode with hashed owner PIN.

---

## Repository Structure

```mermaid
flowchart TD
  Root["Vyapaar Mitra"]
  Root --> Apps["apps/<br/>web (React+Vite PWA) · api (Hono)"]
  Root --> Pkgs["packages/<br/>core (parser+contracts) · data (Supabase/mock) · api-client"]
  Root --> DB["supabase/<br/>migrations (001–008) · seed.sql"]
  Root --> Docs["docs/<br/>product/ · team/ · qa/ · progress/ · pitch/ · api/ · core/ · data/ · web/"]
  Root --> Data["data/<br/>test-sentences · e2e-test-cases · training/"]
  Root --> Misc["scripts/ · requests/ · tests/fixtures/"]
```

| Path | Description |
| --- | --- |
| `REQUIREMENTS.md` | Full setup requirements, models, env table, migrations, ports |
| `docs/product/PRD_SRS.md` | Product requirements & functional spec |
| `docs/team/TEAM_TASKS.md` | Ownership map, product principles, git workflow |
| `docs/qa/BUGS.md` | Audit history & v1.3 A–E completion table |
| `docs/qa/TESTING.md` | Manual end-to-end QA checklist |
| `docs/DEMO.md` | Hackathon demo runbook & sample sentences |
| `docs/pitch/` | Pitch deck, scripts, Q&A, phone QA, test plan |
| `supabase/migrations/` | SQL migrations `001`–`008` (apply in numeric order) |
| `AGENTS.md` / `CLAUDE.md` | Coding agent rules & ownership boundaries |

---

## Core Scripts

| Command | Action |
| --- | --- |
| `npm run demo` | Start API (`:8787`) and Web PWA (`:5173`) together |
| `npm test` | Run `@vyapaar/core` (Vitest) + `apps/api` (`node:test`) suites |
| `npm run build` | Build production PWA bundle (`apps/web/dist`) |
| `npm run export:training` | Export shop corrections as JSONL (git-ignored) |
| `npm run check-owners -- <name>` | Verify edited paths against `scripts/ownership.json` |

---

## Team JustUsLeague

| Member | Area |
| --- | --- |
| [Yash Jadhav](https://github.com/MazedOut) | Core engine and repo: parser, shared contracts, integration |
| [Tirth Bariya](https://github.com/TirthK17) | Frontend: the web app |
| Ananya Yadav | Data: Supabase database and data layer |
| Jaivin Vachhani | Backend and AI: API, Gemini and Ollama |
| Hardik Joshi | Pitch, demo and test data |
