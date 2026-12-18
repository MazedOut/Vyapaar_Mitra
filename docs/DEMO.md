<!-- OWNER: Yash. Demo runbook for Round 1 (7 PM IST). Pitch wording lives in docs/pitch/demo-script.md (Hardik). -->
# Vyapaar Mitra: run the demo

## 1. Setup (once, 2 minutes)
```bash
git checkout main && git pull
npm install
cp .env.example .env        # optional: fill keys (section 5). With no .env the demo still runs.
```
Needs Node 22+ and Chrome (desktop or Android) for the mic.

## 2. Run
```bash
npm run demo
```
This starts the API on http://localhost:8787 and the app on http://localhost:5173 together. Ctrl+C stops both.
After a few seconds it prints what is live, for example:
`API ready · data: demo · L2 Gemma: off (optional) · L3 Gemini: off (graceful fallback)`.

- Laptop: open http://localhost:5173.
- Phone on the same Wi-Fi: open the `Network: http://192.168.x.x:5173` address printed by Vite.
  Note: Chrome only allows the mic on `localhost` or `https`. For voice on a phone, use the laptop's mic,
  or a tunnel (`npx localtunnel --port 5173`). Typing works everywhere.
- Restarting `npm run demo` resets the demo shop (demo mode keeps data in memory).

How it flows: app → API `/api/message` → Layer 1 core parser (under 1 ms) → Layer 2 Gemma via Ollama (only if
L1 is unsure, optional) → Layer 3 Gemini (only if still unsure) → schema validation + safety rules →
"pakka?" if needed → Supabase (or the seeded demo shop) → card in the app.

## 3. Demo lines (type them, or tap the orb and speak)
| # | Say | What happens |
|---|-----|--------------|
| a | `Ramesh ko 2 kilo cheeni, 50 UPI baaki udhaar` | Saved: ₹90 = UPI ₹50 + udhaar ₹40. Card with a 10 s **Undo** ring. Live Khata updates. |
| b | `Ramesh ka kitna baaki?` | "Ramesh Patel ka ₹1,280 baaki hai" (₹1,240 opening + ₹40) with **WhatsApp bhejo** and **UPI se pay** buttons. |
| c | `Sharma ko 12000 payment` | "₹12,000 Sharma Traders ko, pakka?" Hold the seal 0.7 s (or hold Enter) → saved. |
| d | Tap **Undo** on the last card → **Haan** | Entry struck through as UNDONE; balance goes back. `Ramesh ko reminder bhejo` → WhatsApp reminder with UPI pay link. |
| e | `Sharma ko order bhejo 2 bori cheeni aur 5 litre tel` | WhatsApp order draft to Sharma with last rates (2 bori = 100 kg × ₹42) and an estimate. |
| f | `Diwali pe kya rakhu?` | Friendly advice from Gemini. Without Gemini: offline advice built from the shop's own data. |

More that work: `Maggi khatam` (reorder list), `aaj ka hisaab`, `cheeni ka rate 46`, Hindi and Gujarati versions
(`रमेश को दो किलो चीनी उधार`, `રમેશ ને 2 કિલો ખાંડ ઉધાર`), `Good morning Mitra` (chat, never saved).

## 4. Troubleshooting
| Problem | Fix |
|---|---|
| **Mic blocked** | Click the lock icon in the address bar → Microphone → Allow, then reload. On a phone over `http://192.168…` Chrome blocks the mic: type instead, or use a tunnel. The typed bar always works. |
| **Mic says "network"** | Chrome's speech recognition needs internet. Type the line instead. |
| **No internet** | Everything except voice and Gemini works offline on the laptop: the L1 parser, saving, undo, balances, links (demo data). Advice uses the offline fallback. |
| **DB down / Supabase keys wrong** | Nothing to do: the API checks Supabase once (4 s) and switches to the seeded demo shop; the terminal prints `[data] Supabase unavailable … using DATA_MODE=demo`. To force it: `DATA_MODE=demo` in `.env`. |
| **"Server se connect nahi ho paya"** | The API is not running. Run `npm run demo` (not `npm run dev`, which starts the app only). |
| **Port 5173 or 8787 busy** | Close the other terminal running the demo, or change `PORT` in `.env`. |
| **Gemini 503 / quota** | Replies fall back gracefully; try another Flash id from AI Studio in `GEMINI_MODEL`. |
| **Stale app after an update** | Hard reload (Ctrl+Shift+R); the PWA service worker caches old builds. |
| **Health check** | http://localhost:8787/api/health shows data mode, Ollama and Gemini status. |

## 5. Environment variables
Put them in `.env` at the repo root (the API reads it). Nothing is required for the demo.

| Variable | Used by | Purpose | Required? | Where to get it | Browser-safe? |
|---|---|---|---|---|---|
| `SUPABASE_URL` | API | Supabase project URL | Optional (else demo data) | Supabase dashboard → Project Settings → API → Project URL | Yes (public) but only the API reads it |
| `SUPABASE_SERVICE_ROLE_KEY` | API | Full DB access for saves, undo, role lookup | Recommended with Supabase | Same page → `service_role` key | **No, server only. Never in a `VITE_` var.** |
| `SUPABASE_ANON_KEY` | API | Used if there is no service key (RLS applies) | Optional | Same page → `anon` `public` key | Yes |
| `SHOP_ID` | API | Which shop row to use | Optional (default seed shop `11111111-1111-4111-8111-111111111111`) | `supabase/seed.sql` or the `shops` table | Yes |
| `DATA_MODE` | API | `auto` (default), `supabase` or `demo` | Optional | — | Yes |
| `GEMINI_API_KEY` | API | Layer 3 parsing and advice | Optional (graceful fallback) | aistudio.google.com → Get API key | **No, server only** |
| `GEMINI_MODEL` | API | Exact Gemini Flash model id (never hard-coded) | Needed with the key | AI Studio → model picker → copy the id | Yes |
| `GEMINI_TIMEOUT_MS` | API | Gemini timeout | Optional (15000) | — | Yes |
| `OLLAMA_URL` | API | Layer 2 local Gemma | Optional (`http://localhost:11434`) | Install Ollama (ollama.com), it serves on that URL | Yes |
| `OLLAMA_MODEL` | API | Gemma model name | Optional (`gemma4:e2b`) | `ollama pull <model>` | Yes |
| `OLLAMA_TIMEOUT_MS` | API | L2 timeout | Optional (4500) | — | Yes |
| `PORT` | API | API port | Optional (8787) | — | Yes |
| `PUBLIC_BASE_URL` | API | Public API URL for `/k/<token>` khata links | Optional | Your deployed API URL | Yes |
| `CORS_ORIGINS` | API | Allowed app origins (deployed app) | Optional (localhost:5173) | Your deployed app URL | Yes |
| `EMPLOYEE_USER_IDS` | API | User ids treated as employees | Optional | — | Yes |
| `VITE_API_BASE` | App | API URL when the app is deployed separately | Optional (empty in dev: Vite proxies) | Your deployed API URL | Yes |

`VITE_USE_MOCK`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SHOP_ID` are no longer read by the app (it reads all
data through the API). Ananya's `npx tsx packages/data/tests/supabase.verify.ts` still uses the Supabase ones.

### Live setup notes (18 Dec, verified)
- Supabase: the `service_role` key gets "permission denied" because `004_rls.sql` grants tables only to `anon` and
  `authenticated`. The server then uses the anon key (RLS applies) and everything works. Permanent fix for Ananya:
  a new migration with `grant select, insert, update on all tables in schema public to service_role;` and
  `grant execute on all functions in schema public to service_role;`.
- Gemini: `gemini-3.8-flash` hung (over 25 s, high demand) on 18 Dec; `gemini-3.1-flash-lite` answers in about 1 s.
  Set `GEMINI_MODEL` accordingly; the old id is kept as a comment in `.env`.
- Gemma (`gemma3:4b` on CPU): the first call loads the model (about 25 s). L2 has a 4.5 s limit, so a cold Gemma
  only adds a short wait before Gemini. Warm it once before the demo: `ollama run gemma3:4b "ok"`.
- Each live message takes about 0.5 s (database round trips); advice takes 5 to 8 s with Gemini.

## 6. Checks before going on stage
```bash
npm test          # core parser + API tests
npm run build     # app builds
npm run demo      # then run lines a–f once, restart to reset the demo shop
```
