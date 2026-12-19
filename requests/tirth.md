# Change requests from tirth
One line each: file or package, what you need, why. The owner ticks it when done.

- `packages/core/src/ports.ts` + `packages/data`: optional `updateSettings({ shopName, upiId, confirmLimit })` so Settings can persist shop edits instead of showing read-only values in Round 2. *(Deferred to Round 2 by Yash: not needed for the demo; needs a `ports.ts` change plus a migration from Ananya.)*
- `packages/core/src/ports.ts` + `packages/data`: optional `undoById(id)` if we want Undo buttons on older confirmation cards beyond `undoLast()`. *(Deferred to Round 2 by Yash: Ananya's `undo_by_id` RPC exists; Undo now goes through the server's `/api/undo`, which undoes the latest entry safely.)*
- **Jaivin** `apps/api` + `packages/api-client`: add `POST /api/confirm/cancel` accepting `{ confirmationId }` and expose `cancelConfirmation` on `createApiClient` so Pakka "No"/Esc/backdrop cancels server-side pending confirmations.
- **Jaivin** `apps/api` + `packages/api-client`: return structured `undone: boolean` and `undoneKind?: 'entry' | 'reorder' | 'price'` from `POST /api/undo` (and `undo()` return type) so the UI never infers undo state from reply text.
- **Jaivin** `packages/api-client`: expose `health()` calling `GET /api/health` (returning `{ ok, storage: 'supabase' | 'mock', ... }`) so `apps/web` can render a real Demo/Live badge without importing/calling `fetch('/api/...')` directly.
- **Ananya** `packages/core/src/ports.ts` + `packages/data`: add an optional hourly series on `DaySummary` (or `todayHourly()`) if we want a real time-series sparkline on Today.
- **Ananya** `packages/core/src/ports.ts` + `packages/data`: add optional `lastActivityAt?: string` on `PartyBalance` so party lists can sort accurately by recent activity (until then the chip is labeled "Oldest due").
- **Yash** `apps/web/package.json` + `package-lock.json`: add `@fontsource-variable/fraunces`, `@fontsource-variable/inter`, `@fontsource-variable/noto-sans-devanagari`, `@fontsource-variable/noto-serif-devanagari`, `@fontsource-variable/noto-sans-gujarati`, and `@fontsource-variable/noto-serif-gujarati` so serif and sans fonts self-host offline without Google Fonts `<link>`s.
- **Yash** `apps/web/package.json`: add `"typecheck": "tsc --noEmit"` to `scripts`.
