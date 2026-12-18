<!-- OWNER: Jaivin. Only Jaivin (or Jaivin's agent) edits this file. Update before every commit. Newest entry on top. -->
# Progress: Jaivin
Area (since 18 Dec role swap): backend and AI: `apps/api/**`, `packages/api-client/**`, `docs/api/**` (Gemini/Gemma, advice, my-khata page, WhatsApp/UPI links).

## Now
- Working on: Backend API, 3-layer AI pipeline (L1 Core -> L2 Ollama Gemma -> L3 Gemini Flash), safety/RBAC enforcement, audit log, WhatsApp/UPI links, XSS-safe `/k/:token`, telemetry, docs, and tests complete on branch `jaivin`.
- Next:
  1. Run live Gemini test again once `gemini-3.8-flash` transient `503 UNAVAILABLE` high-demand spike settles (or try an alternate Flash model id from AI Studio via `GEMINI_MODEL`).
  2. Install Ollama locally and pull `gemma4:e2b` (or `gemma3:1b`) to verify live L2 responses.
  3. Switch from mock DataPort fallback to live Supabase REST (`supabaseAdmin.ts`) once Ananya finishes `001`–`004` migrations and shares `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.
  4. Deploy `apps/api` to Vercel and share `VITE_API_BASE` with Tirth.
- Blocked by:
  - Yash (`requests/jaivin.md`): add blank env vars (`OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_MS`, `GEMINI_TIMEOUT_MS`, `SUPABASE_URL`, `PUBLIC_BASE_URL`, `CORS_ORIGINS`, `EMPLOYEE_USER_IDS`) to `.env.example`, and optionally list `@vyapaar/data` in `apps/api/package.json`.
  - Ananya (`requests/jaivin.md`): confirm `save_action` / `undo_last` RPC signatures, `party_balances`, `day_summary`, `shop_members`, `parties.khata_token`, and `corrections` table.
- Contracts used: `packages/core/src/schema.ts` (`Envelope`, `Action`), `packages/core/src/ports.ts` (`DataPort`, `AgentPort`, `Correction`, `DaySummary`, `PartyBalance`), `packages/core/src/safety.ts` (`safetyCheck`), `packages/core/src/parse.ts` (`understand`), `packages/core/src/learn.ts` (`learnAlias`, `learnFromCorrection`), `packages/data` (`createMockData`).

## Log
<!-- YYYY-MM-DD HH:MM · what was done · files touched · contracts used -->
- 2026-12-18 17:22 · Built full backend API (`POST /message`, `POST /confirm`, `POST /undo`, `POST /correction`, `GET /summary/daily`, `GET /metrics`, `POST /links/reminder`, `POST /links/order`, plus `/api/*` aliases and backward-compatible `/api/health`, `/api/parse-l3`, `/api/advice`, `/k/:token`), 3-layer AI routing (L1 -> L2 Ollama Gemma -> L3 Gemini Flash via `GEMINI_MODEL` env), strict Zod `Envelope` validation + hallucinated-ID guard, employee RBAC (`403` on undo/delete & daily totals), append-only audit log with safe `price_set`/`stock_signal` undo, multilingual WhatsApp `wa.me` + `upi://pay` reminders & supplier order drafts with last prices + reorder add-ons, XSS-safe `/k/:token`, timeouts + Gemini `>=10s` deadline clamp + duplicate-call short-circuit on cloud error, telemetry logging, `createApiClient` helper in `packages/api-client`, `apps/api/tsconfig.json`, `docs/api/README.md`, `requests/jaivin.md`, and 16 passing automated tests. Verified offline + live demo sentences (`85.7%` L1 hit rate, median `1.11 ms`; `gemini-3.8-flash` returned transient HTTP 503 high demand, graceful Hinglish fallback verified). · `apps/api/**`, `packages/api-client/**`, `docs/api/README.md`, `requests/jaivin.md`, `docs/progress/jaivin.md` · `schema.ts`, `ports.ts` v1.1
