# Vyapaar Mitra — Requirements & Setup Guide

Everything a new developer or teammate needs to run **Vyapaar Mitra** locally (demo mode or full live Supabase + Ollama + Gemini stack).

---

## 1. System & Software Requirements

| Requirement | Version / Spec | Required? | Notes |
| --- | --- | --- | --- |
| **Node.js** | `>= 22.0.0` (tested on `22.14`) | **Yes** | Enforced by `package.json` `engines` |
| **npm** | bundled with Node 22 | **Yes** | Uses npm workspaces (`packages/*`, `apps/*`) |
| **Git** | any recent version | **Yes** | Clone repo & switch branches |
| **Supabase Project** | Postgres 15+ (tested on 17.12) | Recommended | Without it, app falls back to in-memory seeded demo data (`DATA_MODE=demo`) |
| **Google AI Studio Key** | Gemini API key | Recommended | Powers L3 parse fallback, `"Salah"` advice, Bill OCR, and cross-browser voice transcription |
| **Ollama** | latest | Optional | Local offline L2 parser on `http://localhost:11434` (`gemma3:4b`) |
| **Modern Browser** | Chrome, Brave, Edge, Arc, Firefox, Safari | **Yes** | Mic works everywhere: native Web Speech primary + automatic `MediaRecorder` → `/api/transcribe` fallback |
| **HTTPS / Tunnel** | Vercel HTTPS or `localtunnel` | Only for mobile PWA install & phone mic over LAN | `localhost` is treated as secure by desktop browsers |

*(No Python, Docker, or separate build tools are required.)*

---

## 2. Recommended AI Models

| Layer | Role | Provider / Runtime | Recommended Model | Env Var | Fallback Behavior |
| --- | --- | --- | --- | --- | --- |
| **L1** | Deterministic Hinglish / Hindi / Gujarati rule + fuzzy parser + learned aliases | Local (`packages/core`) | Built-in (`Fuse.js` + regex rules, **0 ms–1 ms**) | — | Hands low-confidence / chat to L2 |
| **L2** | Local AI parser fallback (runs offline on GPU/CPU) | **Ollama** (`http://localhost:11434`) | **`gemma3:4b`** *(alt: `gemma4:e2b` if installed)* | `OLLAMA_MODEL` | Times out after `OLLAMA_TIMEOUT_MS` (`4500 ms`) or skips to L3 |
| **L3 Parse** | Cloud AI parser fallback for colloquial / mixed-language entries | **Google Gemini** (`@google/genai`) | **`gemini-3.1-flash-lite`** | `GEMINI_MODEL` | Safe chat fallback — never writes garbage to DB |
| **L3 Advice** | Business advice (`"Salah"` badge) grounded in real shop data | **Google Gemini** | **`gemini-3.1-flash-lite`** | `GEMINI_MODEL` | Offline summary advice (`offlineAdvice.ts`) |
| **Bill OCR** | Photo/camera bill scanning → strict JSON + Zod validation | **Google Gemini Vision** | **`gemini-3.1-flash-lite`** | `GEMINI_MODEL` | Retries once; returns `"Photo saaf nahi hai, dobara lo"` or clear key/offline message |
| **Voice Backup** | Cross-browser audio transcription when Web Speech returns `network` or is missing | **Google Gemini Audio** | **`gemini-3.1-flash-lite`** | `GEMINI_MODEL` | Clear prompt to retry or type below |

> **Hardware note for L2 Ollama:** `gemma3:4b` is ~3.4 GB download and runs smoothly in ~0.9–2.6 s on an 8 GB GPU (e.g. RTX 4060). On CPU-only laptops, keep Ollama off and let **L1 + Gemini L3** handle requests cleanly.

---

## 3. Environment Variables (`.env`)

Copy `.env.example` to `.env` in the repo root (read by `apps/api`). **Never commit `.env`.**

### Server-side (`.env` — never expose as `VITE_*`)

| Variable | Required? | Default | Purpose |
| --- | --- | --- | --- |
| `PORT` | No | `8787` | API server port (`apps/api`) |
| `DATA_MODE` | No | `auto` | `auto` (Supabase if reachable, else demo) · `supabase` · `demo` |
| `SUPABASE_URL` | Yes (for DB) | — | Supabase Project Settings → API → Project URL |
| `SUPABASE_ANON_KEY` | Yes (for DB) | — | Supabase anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional (secret) | — | Server-only key (used with `007_service_role_grants.sql`) |
| `SHOP_ID` | No | `11111111-1111-4111-8111-111111111111` | Default demo shop UUID |
| `GEMINI_API_KEY` | Yes (for L3 / OCR / audio backup) | — | Get from [Google AI Studio](https://aistudio.google.com/) |
| `GEMINI_MODEL` | Yes (with key) | `gemini-3.1-flash-lite` | Exact Gemini Flash model ID (never hard-coded) |
| `GEMINI_TIMEOUT_MS` | No | `15000` | Timeout in ms for Gemini calls |
| `OLLAMA_URL` | No | `http://localhost:11434` | Local Ollama server base URL |
| `OLLAMA_MODEL` | No | `gemma3:4b` | Installed Ollama model name (`ollama pull gemma3:4b`) |
| `OLLAMA_TIMEOUT_MS` | No | `4500` | Max ms to wait on L2 before falling back to L3 |
| `PUBLIC_BASE_URL` | No | request origin | Base URL used in `/k/<token>` customer khata links |
| `CORS_ORIGINS` | No | `http://localhost:5173` | Comma-separated allowed browser origins |
| `EMPLOYEE_USER_IDS` | No | — | Comma-separated user IDs treated as employees |
| `AUTH_MODE` | No | `off` | `off` (demo, no login needed) · `enforce` (login required on the API). See `docs/api/auth.md` |
| `AUTH_SECRET` | With `enforce` in production | — | Private random value that signs login sessions. Keep it server-side |

### Web app (`apps/web/.env.local` — browser-safe)

| Variable | Required? | Default | Purpose |
| --- | --- | --- | --- |
| `VITE_API_BASE` | Prod only | `""` (empty) | Leave empty in dev (Vite proxies `/api` and `/k` to `:8787`); set to deployed API URL in production |

*(Legacy `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SHOP_ID` are no longer required by the web app — it reads all data via `apps/api`. They remain optional in `.env.example` for `packages/data/tests/supabase.verify.ts`.)*

---

## 4. Supabase Database Migrations (in Exact Order)

If using Supabase, run these files in **SQL Editor** (or via Supabase MCP/CLI) in exact order, followed by seed data:

1. `supabase/migrations/001_tables.sql` — Core tables (`shops`, `parties`, `items`, `transactions`, `payment_splits`, `orders`, `stock_events`, `price_history`, `reminders`, `corrections`, `audit_log`)
2. `supabase/migrations/002_views.sql` — Views (`party_balances`, `day_summary`, `reorder_cycle_stats`, `supplier_price_comparison`)
3. `supabase/migrations/003_functions.sql` — Core RPCs (`save_action`, `undo_last`, `undo_by_id`)
4. `supabase/migrations/004_rls.sql` — Row Level Security policies
5. `supabase/migrations/005_learning.sql` — Shop alias learning (`corrections` columns + `record_correction()` RPC)
6. `supabase/migrations/006_reorder_undo_settings.sql` — `standing_orders`, `shop_settings`, `shop_secrets` (hashed owner PIN), complete Undo for `price_history` / `stock_events`, active-only views
7. `supabase/migrations/007_service_role_grants.sql` — Explicit `service_role` privileges on `public` schema
8. `supabase/migrations/008_customer_access.sql` — Customer invites, archiving and first-time owner PIN setup (needs the `service_role` key)
9. `supabase/seed.sql` *(optional)* — Seeds realistic demo kirana shop (`11111111-1111-4111-8111-111111111111`)

> **Check migration status:** `GET http://localhost:8787/api/health` (`setup.learning: "on"`) and `GET http://localhost:8787/api/settings?shopId=<SHOP_ID>` (`persisted: true`).

---

## 5. Ports Used

| Service | Default Port | URL |
| --- | --- | --- |
| Web PWA (`apps/web`, Vite) | `5173` | `http://localhost:5173` |
| API Server (`apps/api`, Hono) | `8787` | `http://localhost:8787` |
| Ollama L2 *(optional)* | `11434` | `http://localhost:11434` |

---

## 6. Installation & Verification Commands

```bash
# 1. Install all workspace dependencies
npm install

# 2. Configure environment (optional — works in demo mode with zero keys)
cp .env.example .env

# 3. (Optional) Start local L2 Ollama
ollama pull gemma3:4b
ollama serve

# 4. Run API (:8787) + Web PWA (:5173) together
npm run demo

# 5. Verify everything is wired up
curl http://localhost:8787/api/health

# 6. Run automated tests, typechecks, and production build
npm test
npx tsc --noEmit -p packages/core/tsconfig.json
npx tsc --noEmit -p packages/data/tsconfig.json
npx tsc --noEmit -p apps/api/tsconfig.json
npx tsc --noEmit -p apps/web/tsconfig.json
npm run build
```

*(On Windows PowerShell where script execution blocks `npm.ps1`, use `npm.cmd` and `npx.cmd`.)*
