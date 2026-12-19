<!-- OWNER: Hardik -->
# Tools, Libraries & Services Acknowledgement

Required by hackathon rules for the final slide and documentation. Only packages, APIs, and tools actually present in this repository (`package.json`, `docs/product/PRD_SRS.md`) or used by the team are listed below.

## 1. Core Application Stack (Installed in Repo)

| Category | Tool / Library | Version | Purpose in Vyapaar Mitra |
| --- | --- | --- | --- |
| Language | TypeScript | `^5.9.0` | Shared type-safe contracts (`Action`, `Envelope`, `DataPort`, `AgentPort`) across core, web, data, and API |
| Runtime | Node.js | `>=22` (LTS) | Local dev, workspace build, Hono API server |
| Frontend UI | React & React DOM | `19.3.1` | Mobile-first PWA screens (Home mic/chat, Grahak, Supplier, Party Ledger, Aaj) |
| Routing | React Router | `8.5.5` | Client-side navigation across tabs and party ledger pages |
| Build Tool | Vite + `@vitejs/plugin-react` | `8.4.4` / `6.3.1` | Fast bundling and local dev proxy to `/api` and `/k` |
| PWA | `vite-plugin-pwa` | `2.0.0` | Web App Manifest and service worker for Android "Add to Home Screen" |
| Styling | Tailwind CSS + `@tailwindcss/vite` | `4.3.5` | Responsive mobile layout and 48px+ touch targets |
| Icons | `lucide-react` | `1.94.0` | Crisp UI icons |
| UPI QR Code | `qrcode.react` | `4.2.0` | Generates UPI payment QR codes |
| Fuzzy Matching | `fuse.js` | `7.5.0` | Matches customer/supplier names, item names, and learned aliases despite typos |
| Schema & Validation | `zod` | `4.6.7` | Single runtime schema (`Envelope`, `Action`) shared by L1 parser and L3 Gemini output |
| Database & Auth | `@supabase/supabase-js` | `2.120.1` | Postgres ledger views, atomic `save_action`, `undo_last`, and Row Level Security |
| Backend Framework | `hono` + `@hono/node-server` | `5.0.3` / `2.1.13` | Lightweight API server for `/api/parse-l3`, `/api/advice`, and `/k/:token` |
| Cloud LLM (Layer 3) | `@google/genai` (Gemini API) | `3.11.1` | Structured JSON fallback (`gemini-3.1-flash-lite`) for ambiguous/complex utterances and shopkeeper business advice |
| Testing & Runner | `vitest` + `tsx` | `5.1.2` / `^4.20.0` | Runs parser unit + test-sentence suites + API tests (`npm test`: 176 tests) and CLI demo |
| Local AI (Layer 2) | Ollama + Gemma (`gemma3:4b`) | Optional runtime | On-device/local fallback before calling Gemini cloud API |

## 2. Browser Native & Zero-API Integrations

| Capability | Technology | Purpose |
| --- | --- | --- |
| Voice Input (STT) | Web Speech API (`hi-IN`, `gu-IN`, `en-IN`) | Built-in Chrome / Android Chrome speech recognition with zero API key needed |
| Customer Reminders & Orders | WhatsApp Click-to-Chat (`https://wa.me/<phone>?text=`) | Pre-filled Hinglish/polite reminder and supplier order drafts without WhatsApp Business API |
| Digital Payments | UPI Deep Links (`upi://pay?pa=&pn=&am=&cu=INR`) | Launches GPay / PhonePe / Paytm with exact shopkeeper UPI ID and due amount pre-filled |

## 3. Infrastructure & Planned Roadmap Tools (Explicitly Labeled)

| Status | Tool / Technology | Role |
| --- | --- | --- |
| Hosting (Round 1) | Vercel | Hosts `apps/web` PWA and `apps/api` serverless functions |
| Database Hosting (Round 1) | Supabase (Postgres + RLS) | Hosted database, views (`party_balances`, `day_summary`), and RPCs |
| Offline Queue (Round 2) | Dexie (IndexedDB) | Local-first offline transaction queue with background sync |
| Layer 2 Small Model (Live optional / Fine-tuned R2) | Google Gemma (`gemma3:4b` via Ollama) | Optional local fallback today; fine-tuned on shopkeeper `corrections` table in Round 2 |
| Android Packaging (Round 2) | Capacitor | Wraps `apps/web` into an installable Android APK |

## 4. Development & AI Coding Assistants Used

- **Git & GitHub**: Branch-per-owner workflow with `CODEOWNERS` and automated ownership checks (`scripts/check-owners.mjs`).
- **AI Coding Assistants**: Google Antigravity, Claude Code, and OpenAI Codex (per shared `AGENTS.md` / `CLAUDE.md` team rules — verify exact assistants used by each teammate before final slide export).
