<!-- OWNER: Jaivin -->
# Vyapaar Mitra API (`apps/api` & `packages/api-client`)

Backend server, 3-layer AI pipeline (Core Engine L1 -> Ollama Gemma L2 -> Gemini Flash L3), safety enforcement, audit log, and WhatsApp/UPI click-to-chat link generation.

## Architecture

```text
POST /message { shopId, userId, text }
   │
   ├─► Layer 1: @vyapaar/core understand()           (~0.3 ms, deterministic)
   │      └─ confidence >= 0.8 & non-chat? ── yes ──► safetyCheck()
   │
   ├─► Layer 2: Ollama local Gemma (/api/chat)       (strict JSON schema)
   │      └─ Envelope.safeParse() + ID guard + safetyCheck()
   │
   └─► Layer 3: Gemini Flash (@google/genai)         (GEMINI_MODEL from env)
          └─ Envelope.safeParse() + ID guard + safetyCheck()
          └─ intent === 'chat' -> friendly Hinglish "mitra" reply grounded in shop data

After validation (AI NEVER writes to DB directly):
   ├─► RBAC: employees cannot undo/delete or view daily totals (HTTP 403)
   ├─► Confirmation gate ("pakka?"): big amounts (> confirmLimit), undo, new party/item, split mismatch, over credit limit, employee limit
   ├─► DataPort (@vyapaar/data mock or Supabase REST RPC)
   ├─► Append-only audit log (undo sets status = 'undone', never deletes)
   └─► Telemetry log: { layerUsed, latencyMs, intent, route }
```

## Endpoints

All new endpoints are mounted both at root (e.g. `/message`) and under `/api` (e.g. `/api/message`) for Vite proxy compatibility.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health + Ollama reachability + Gemini/Supabase config status + local hit-rate headline |
| `POST` | `/message` (`/api/message`) | Main voice/text pipeline `{ shopId, userId, text, role?, language? }` |
| `POST` | `/confirm` (`/api/confirm`) | Confirm/cancel a pending `"pakka?"` action `{ shopId, userId, confirmationId, confirmed }` |
| `POST` | `/undo` (`/api/undo`) | Undo last active action (owner only; employees receive `403`) |
| `POST` | `/correction` (`/api/correction`) | Learn alias corrections (`{ shopId, userId, heard, correct }` or `{ shopId, userId, wrong, fix }`) |
| `GET` | `/summary/daily?shopId=...&userId=...` | Today's summary + dues + reorder list + layer metrics (owner only; employees receive `403`) |
| `GET` | `/metrics` (`/api/metrics`) | Layer breakdown (`L1`/`L2`/`L3`), `localHandledPct`, `l1HandledPct`, median latency, recent events |
| `POST` | `/links/reminder` (`/api/links/reminder`) | Generate polite multilingual `wa.me` udhaar reminder with `upi://pay` link |
| `POST` | `/links/order` (`/api/links/order`) | Generate `wa.me` supplier order draft with last prices & reorder add-on suggestions |
| `POST` | `/api/parse-l3` | Backward-compatible `AgentPort.parseL3({ text, memory }) -> Envelope` |
| `POST` | `/api/advice` | Backward-compatible `AgentPort.advice({ question, summary?, shopId? }) -> { answer }` |
| `GET` | `/k/:token` | Read-only XSS-safe customer khata HTML page with `upi://pay` button |
| `POST` | `/api/bill` | Round 2 stub (`501`) |

## Environment variables

Create `apps/api/.env` (gitignored — never commit real keys!):

```env
PORT=8787
GEMINI_API_KEY=
GEMINI_MODEL=
GEMINI_TIMEOUT_MS=15000
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=gemma4:e2b
OLLAMA_TIMEOUT_MS=4500
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
PUBLIC_BASE_URL=http://localhost:8787
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
EMPLOYEE_USER_IDS=
```

> **Rule:** `GEMINI_MODEL` is ALWAYS read from env and never hard-coded. If `GEMINI_API_KEY` or `GEMINI_MODEL` is missing, Gemini routes return a friendly Hinglish fallback instead of crashing.

## Setup & running locally

### 1. Optional: pull a small local Gemma model for Layer 2 (Ollama)

Install Ollama from https://ollama.com, then pull a small Gemma model:

```bash
# Recommended lightweight Gemma 4 edge model
ollama pull gemma4:e2b

# Or an even smaller Gemma 3 1B model for low-RAM laptops
ollama pull gemma3:1b
# (then set OLLAMA_MODEL=gemma3:1b in apps/api/.env)
```

Start Ollama (`ollama serve`) — it listens on `http://localhost:11434` by default. If Ollama is not running, the server automatically skips straight to Layer 3 (Gemini Flash) within `OLLAMA_TIMEOUT_MS`.

### 2. Start the API server

From the repo root:

```bash
npm run dev:api
```

Server starts on `http://localhost:8787`.

### 3. Test with the demo sentences

```powershell
# 1) Split payment (L1, instant)
Invoke-RestMethod -Method Post http://localhost:8787/message -ContentType 'application/json' `
  -Body '{"shopId":"demo-shop","userId":"owner","text":"Ramesh ko 2 kilo cheeni, 50 UPI baaki cash"}'

# 2) Balance question (answer only, nothing saved)
Invoke-RestMethod -Method Post http://localhost:8787/message -ContentType 'application/json' `
  -Body '{"shopId":"demo-shop","userId":"owner","text":"Ramesh ka kitna baaki?"}'

# 3) Large amount gate (₹12,000 -> pakka?)
Invoke-RestMethod -Method Post http://localhost:8787/message -ContentType 'application/json' `
  -Body '{"shopId":"demo-shop","userId":"owner","text":"Sharma ko 12000 payment"}'

# 4) Stock signal + supplier order draft with WhatsApp link & add-on suggestion
Invoke-RestMethod -Method Post http://localhost:8787/message -ContentType 'application/json' `
  -Body '{"shopId":"demo-shop","userId":"owner","text":"Maggi khatam"}'
Invoke-RestMethod -Method Post http://localhost:8787/message -ContentType 'application/json' `
  -Body '{"shopId":"demo-shop","userId":"owner","text":"Sharma se 20 kilo cheeni aur 10 lays mangwao"}'

# 5) Advice question (Layer 3 Gemini Flash in friendly Hinglish)
Invoke-RestMethod -Method Post http://localhost:8787/message -ContentType 'application/json' `
  -Body '{"shopId":"demo-shop","userId":"owner","text":"Diwali pe kya rakhu?"}'

# 6) Check live telemetry ("X% handled locally")
Invoke-RestMethod http://localhost:8787/metrics
```

### 4. Run automated API tests & type-check

```bash
npx tsx --test apps/api/tests/api.test.ts
npx tsc -p apps/api
```

## Security & design rules

- **No secrets in browser or git:** `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` stay strictly on the server and are never logged or returned.
- **No direct AI writes:** Every Layer 2/3 JSON output is validated with `Envelope.safeParse()`, checked for hallucinated entity IDs (unknown IDs become `isNew: true`), and passed through deterministic `safetyCheck()`.
- **Role enforcement:** When Supabase is configured, roles are loaded from `shop_members` server-side. Employees are blocked (`403`) from `/undo`, employee-restricted confirmations, and `/summary/daily`.
- **XSS-safe `/k/:token`:** Every dynamic value in `khataPage.ts` is HTML-escaped and payment hrefs are allowlisted to `upi://pay?`.
- **WhatsApp & UPI without Business API:** Uses `https://wa.me/<phone>?text=` and `upi://pay?pa=&pn=&am=&cu=INR&tn=`.
