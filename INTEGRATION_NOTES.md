# Integration Notes — Tirth's UI & Auth (`integrate/tirth-ui`)

- **Source commit:** `5fc011b` (`feat: dashboard UI refinements and auth/customer access`, author: TirthK17) on `origin/main`
- **Branch / worktree:** `integrate/tirth-ui` in `../vm-integrate`
- **Common base across parallel branches:** `e3d6d92`
- **Dependencies added:** **0** (no `package.json` / `package-lock.json` changes in `5fc011b`)

> **Important:** `integrate/tirth-ui` branched directly from `origin/main` (`5fc011b`), so Tirth's work is already integrated at HEAD with no conflicts against `origin/main`. This document captures what changed, how demo login works, test/smoke-test proof, and exact conflict-resolution steps when merging the parallel branches (`fix/parser-safety` and `feat/page-insights`).

---

## 1. Summary of Tirth's Changes (`5fc011b` — 57 files, +3,446 / −94 lines)

### A. Auth, Roles & Customer Portal (Backend)
- `apps/api/src/app.ts` — mounts `authMiddleware`, `/api/auth`, `/api/customers`, `/api/me`
- `apps/api/src/middleware/auth.ts` — HMAC-SHA256 bearer-token verification (`AUTH_MODE=off` default keeps direct API access open; customer tokens restricted to `/api/me`)
- `apps/api/src/routes/auth.ts` — `GET /api/auth/status`, `POST /api/auth/owner/setup`, `POST /api/auth/owner`, `POST /api/auth/customer`, `GET /api/auth/me`, `POST /api/auth/logout`
- `apps/api/src/routes/customers.ts` — customer list (active/archived/all), create, archive, restore, invite generation, ledger history
- `apps/api/src/routes/me.ts` — isolated customer read-only portal (`/api/me/summary`, `/api/me/ledger`, `/api/me/pay-link`)
- `apps/api/src/services/auth-config.ts`, `auth-identity.ts`, `auth-rate-limit.ts`, `auth-store.ts`, `auth-tokens.ts`, `customer-ledger.ts`
- `apps/api/tests/auth.test.ts` — 7 unit/integration tests for auth & customer isolation
- `docs/api/auth.md` — backend auth reference

### B. Core, Data & API Client
- `packages/core/src/auth.ts`, `packages/core/src/customer-access.ts`, `packages/core/src/index.ts`, `packages/core/src/ports.ts` — auth/customer-access types and optional port methods
- `packages/data/src/customer-demo.ts`, `customer-supabase.ts`, `mock.ts`, `supabase.ts` — demo (in-memory) and Supabase RPC implementations
- `packages/api-client/src/access.ts`, `packages/api-client/src/index.ts` — `sessionFetch` (Bearer token + 401 handler), `AccessError`, `accessClient`, optional `SessionOptions` on `createAgent` / `createRemoteData` / `createApiClient`

### C. Login UI, Customer Portal & Dashboard Refinements (`apps/web`)
- **Auth & portal:** `features/auth/{AuthProvider,Login,OwnerControls,Portal,RequireRole,Resources,Timeline,Users}.tsx`, `{session,visible}.ts`, `{access,owner,portal}.css`
- **Routes & shell:** `App.tsx` (wraps app in `RequireRole`, adds `/me/*` and `/users`), `app/AppShell.tsx` (adds `OwnerControls`), `app/Providers.tsx`, `config.ts`
- **Dashboard refinements:** `routes/Home.tsx` (Counter layout, quick-action row keeping `History`, `Remind`, and `BillScanButton`), `features/home/QuickActionModals.tsx` (`HistoryModal`, `RemindModal`), `features/today/LastEntryCard.tsx`, `features/today/CounterStats.tsx`, `features/voice/VoiceBar.tsx`, `features/bill-scan/BillScanPanel.tsx`, `features/engine/useEngine.ts`, `features/parties/PartyList.tsx` (`visibleCustomers` filter), `design/glass/ClockChip.tsx`, `design/base.css`, `design/themes.css`, `i18n/strings.ts` (+535 lines)
- **PWA caching:** `apps/web/vite.config.ts` — adds `NetworkOnly` Workbox rule for authenticated `/api/data/` requests so session responses aren't cached
- **Docs:** `docs/web/customer-access.md`, `docs/web/design-notes.md`

### D. New Environment Variables (`.env.example`)
| Key | Default | Purpose |
|---|---|---|
| `AUTH_MODE` | `off` | Keeps direct API access open by default; set `on` to enforce bearer tokens on shop routes |
| `AUTH_SECRET` | _(empty)_ | Server-side HMAC secret (if empty, API logs a temporary secret warning and resets sessions on restart) |
| `VITE_SKIP_LOGIN` | `0` | Set `1` in dev (with `AUTH_MODE=off`) to bypass `/login` straight into `/` |

> **Never commit** `.env`, API keys, Supabase keys, or `AUTH_SECRET`.

### E. New Supabase Migration
- `supabase/migrations/008_customer_access.sql` (**apply after `007_service_role_grants.sql` on live Supabase**)
  - Adds `parties.archived_at`
  - Creates `public.customer_invites` (RLS enabled, `service_role` only)
  - Adds `service_role`-only RPCs: `setup_shop_pin_once`, `create_shop_customer`, `shop_customer_list`
  - **Not yet applied** to the live Supabase project in this branch; must be run before enabling real customer management / first-time Supabase PIN setup.

---

## 2. Demo Login & Opening the Right Shop

Login does **not** block `DATA_MODE=demo` and requires zero Supabase connection:

1. **Interactive demo login (default `VITE_SKIP_LOGIN=0`):**
   - Start API: `DATA_MODE=demo PORT=8791 npx tsx apps/api/src/dev.ts`
   - Start Web: `VITE_API_PROXY=http://localhost:8791 npm run dev -w @vyapaar/web -- --port 5177 --strictPort`
   - Visit `/login` → select **Shopkeeper** → since `hasPin: false` initially, enter any 4–6 digit PIN twice (`POST /api/auth/owner/setup`). That same PIN is shared with `GET /api/settings` (`hasPin: true`).
   - Signs into `demo-shop` (**Shree Ganesh Kirana**) and redirects to `/` (Counter).
   - Customer sessions sign in via invite code + last 4 phone digits (`POST /api/auth/customer`) and are isolated to `/me`.
2. **Instant dev bypass:**
   - With `AUTH_MODE=off` and `VITE_SKIP_LOGIN=1` in dev, `AuthProvider` sets `bypass = true` and `RequireRole` opens `/` (Counter) directly on `demo-shop`.
3. **Preserved core product flows:**
   - `Home.tsx` keeps `OrbSphere`, `VoiceBar`, `BillScanButton`, `ConfirmCard` (with Undo / Badlo), `AnswerCard`, `PakkaSheet`, `HistoryModal`, `RemindModal`, `LastEntryCard`, `CounterStats`.
   - `AppShell.tsx` keeps `OwnerControls` and `ClosingSummaryWatcher`.
   - `Settings.tsx` keeps `EmployeeModeCard`, `LearnedList`, closing-time input, theme/lang/sound/perf/install controls.
   - No stock counting was added.

---

## 3. Exact Overlap Matrix Across Parallel Branches (Base `e3d6d92`)

Other active branches inspected (read-only via `git diff`, neither worktree touched):
- **`fix/parser-safety`** (`b3eb7cf` in main folder): 12 files (`apps/api/src/services/pipeline.ts`, `packages/core/src/{index,parse,questions}.ts`, `packages/core/tests/ai-fixes.{json,test.ts}`, `scripts/sync-fix-cases.mjs`, plus shared AI-test files)
- **`feat/page-insights`** (`b8c2167` in `../vm-pages`): 29 files (`packages/core/src/pageInsights.ts`, `apps/api/src/{routes/analytics,services/analyticsData,services/demo30Day,services/store}.ts`, `apps/web/src/features/insights/*`, `apps/web/src/routes/{Customers,Suppliers,Today}.tsx`, `apps/web/src/features/ledger/LedgerBook.tsx`, `apps/web/src/features/parties/{PartyList,reminder}.ts`, `apps/web/src/App.tsx`, `packages/api-client/src/index.ts`, `packages/core/src/index.ts`, `package.json`, tests, shared AI-test files)
- **`origin/hardik`** (`bfcf0ac`, separate QA branch not merged here): `bfcf0ac`, `fdcfb43`, `7b65eac`

### Overlapping Files & Exact Merge Resolution Recipes

| File | Branches touching it | How to resolve |
|---|---|---|
| `packages/core/src/index.ts` | `integrate/tirth-ui`, `fix/parser-safety`, `feat/page-insights` | Keep **all 3** edits: `asksPayables` export on `./parse` (parser), `export * from './pageInsights';` (pages), and `export type * from './auth';` + `export type * from './customer-access';` (Tirth). |
| `packages/api-client/src/index.ts` | `integrate/tirth-ui`, `feat/page-insights` | Keep Tirth's `sessionFetch` / `accessClient` / `AccessError` / optional `SessionOptions` on `createAgent`, `createRemoteData`, and `createApiClient`; add `feat/page-insights`'s `getJson` helper inside `createApiClient` (so it inherits Tirth's authenticated `fetch`) plus `customerInsights`, `supplierInsights`, `partyInsights`, and the 3 new `@vyapaar/core` type imports (`PartyDetailInsightsResult`, `PaymentModeFilter`, `SupplierInsightsResult`, `DateRangeKey`, `CustomerInsightsResult`). |
| `apps/web/src/App.tsx` | `integrate/tirth-ui`, `feat/page-insights` | Keep Tirth's `<RequireRole>`, `/me/*` (`Portal`), and `/users` (`Users`) routes; replace `<Route path="/analytics" element={<Analytics />} />` with `feat/page-insights`'s `<Route path="/analytics" element={<Navigate to="/customers" replace />} />` and remove the unused lazy `Analytics` import. |
| `apps/web/src/features/parties/PartyList.tsx` | `integrate/tirth-ui`, `feat/page-insights` | Keep Tirth's `import { visibleCustomers } from '../auth/visible';` and `setRows(await visibleCustomers(next, type));`; keep `feat/page-insights`'s optional props (`headerSlot`, `partyPredicate`, `hideSummaryIsland = false`, `hideRemindAll = false`), predicate filtering, and conditional summary/remind rendering. |
| `reports/ai-test-2026-12-19-1613.{jsonl,md}`, `scripts/ai-test-run.ts`, `tests/ai-run/inputs.json`, `tests/golden/golden.json` | `fix/parser-safety`, `feat/page-insights` | Not touched by Tirth. When merging parser + pages, keep the latest version from `fix/parser-safety` (or check diff before merging). |

**Recommended merge order into `main`:**
1. `integrate/tirth-ui` (already based on `origin/main` `5fc011b`)
2. `fix/parser-safety` (only 1 code conflict: `packages/core/src/index.ts`)
3. `feat/page-insights` (4 code conflicts listed above — each is a few lines)
4. Run `npm test`, `npm run build`, all 4 `tsc --noEmit`, and `npx tsx --test apps/api/tests/auth.test.ts` after merging.

---

## 4. Verification Results (`integrate/tirth-ui`)

### Automated Checks (all PASS)
- `npm.cmd test`: **PASS** — **227/227** core tests (164 parser sentences, median 0.51 ms) + **64/64** API tests
- `npx.cmd tsx --test apps/api/tests/auth.test.ts`: **PASS** — **7/7** auth tests *(note: run separately from `npm test`)*
- `npx.cmd tsc --noEmit` across `packages/core`, `packages/data`, `apps/api`, `apps/web`: **PASS** (0 errors)
- `npm.cmd run build`: **PASS** (`built in 952ms`, 39 precached PWA entries)

### Live Smoke Test (`DATA_MODE=demo`, API `:8791` + Web `:5177`, `AUTH_MODE=off`)
- `GET /api/health` → `200` (`ok: true`, L1 ready, L2 `gemma3:4b` reachable, L3 configured, `storage: "demo"`)
- `GET /api/auth/status` → `200` (`mode: "off"`, `signedSessions: true`, `hasPin: false`, `shopName: "Shree Ganesh Kirana"`, all 4 capabilities `true`)
- `POST /api/auth/owner/setup` (`{"pin":"1234"}`) → `200` (`role: "shopkeeper"`, bearer token issued)
- `POST /api/auth/owner` (`{"pin":"1234"}`) → `200` (`role: "shopkeeper"`, `shopId: "demo-shop"`, bearer token issued)
- `GET /api/auth/me` (with Bearer token) → `200` (`role: "shopkeeper"`, `shopId: "demo-shop"`)
- `GET /api/customers` → `200` (4 demo customers)
- `POST /api/message` (`"aaj ka hisab"`) → `200` (`L1`, `16.25ms`, `intent: "query_summary"`, reply returned)
- `GET /api/summary/daily?shopId=demo-shop` → `200` (all expected keys present)
- `GET /api/analytics?shopId=demo-shop` → `200` (all expected keys present)
- `GET /api/settings?shopId=demo-shop` → `200` (`hasPin: true`, `upiId: "ganeshkirana@upi"`, `employeeMode: false`, `persisted: false`)
- `POST /api/scan-bill` (`{}`) → `422` (route mounted and Zod validation active)
- `POST /api/auth/logout` → `200` (`{"ok":true}`)
- `GET http://localhost:5177/` (Vite dev server with `VITE_API_PROXY=http://localhost:8791`) → `200` (2,178 bytes)

### Browser Click-Through Status
- Automated Chrome DevTools click-through was **blocked** in this environment earlier (`ENOENT: DevToolsActivePort` — remote debugging is not enabled at `chrome://inspect/#remote-debugging`).
- Manual click-through checklist to run on `http://localhost:5177` (with API on `:8791`):
  1. `/login` → Shopkeeper → set demo PIN (e.g. `1234`) twice → lands on `/` (Counter)
  2. Counter/Speak → send `"aaj ka hisab"` or test mic/orb + Bill scan button opens panel
  3. `/customers` → list loads (4 demo customers)
  4. `/suppliers` → list loads
  5. `/today` → summary & card actions load
  6. `/settings` → `hasPin`, Employee Mode, Learned list, closing time render
  7. `/users` → customer invite/archive controls work in demo mode
