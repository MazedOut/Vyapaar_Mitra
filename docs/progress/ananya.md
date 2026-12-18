<!-- OWNER: Ananya. Only Ananya (or Ananya's agent) edits this file. Update before every commit. Newest entry on top. -->
# Progress: Ananya

## Now
- Working on: Supabase database + `packages/data` real DataPort completed and verified against live project `jkuksxruidgpeydfuafj`.
- Next:
  1. Share `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SHOP_ID` with Tirth and full Supabase env vars with Jaivin out-of-band.
  2. Support Round 2 DB migration requests via `requests/*.md` as new numbered migrations.
- Blocked by:
  - Yash (`requests/ananya.md`): add `SUPABASE_URL=` and `SUPABASE_ANON_KEY=` to `.env.example` (kept read-only per ownership rules).

## Contracts Used
- `packages/core/src/ports.ts` (`DataPort`, `LedgerEntry`, `PartyBalance`, `DaySummary`, `Correction`)
- `packages/core/src/schema.ts` (`Envelope`, `Action`, `Split`, `LineItem`, `PartyRef`, `ItemRef`)
- `packages/core/src/memory.ts` (`ShopMemory`, `ShopParty`, `ShopItem`)
- `packages/core/src/messages.ts` (`cardText`)

## Log
<!-- YYYY-MM-DD HH:MM · what was done · files touched · contracts used -->
- 2026-12-18 17:35 · Linked Supabase project `Vyapaar_mitra` (`jkuksxruidgpeydfuafj`), pushed migrations `001`–`004` (14 tables, 12 views incl. `party_balances`, `day_summary`, `reorder_cycle_stats`, `supplier_price_comparison`, `monthly_analytics`, atomic RPCs `save_action`, `undo_last`, `undo_by_id`, `save_memory_alias`, `save_correction`, `receive_supplier_order`, and per-shop RLS blocking employee/anon deletes), loaded `seed.sql` (10 customers incl. Ramesh ₹1,240 due, 3 suppliers, 25 items with Hindi/Gujarati aliases, 14 days activity), generated `database.types.ts`, implemented full `DataPort` + typed query/action helpers in `packages/data/`, wrote `docs/data/README.md`, logged `.env.example` request in `requests/ananya.md`, and verified all demo flows & RLS against the live DB. · `supabase/**`, `packages/data/**`, `docs/data/README.md`, `requests/ananya.md`, `docs/progress/ananya.md` · `schema.ts`, `ports.ts`, `memory.ts`
