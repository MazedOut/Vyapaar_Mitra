<!-- OWNER: Ananya (docs/data/). Schema, setup, and teammate handoff guide. -->
# Vyapaar Mitra — Supabase Data Layer Setup & Architecture

> Never commit `.env` files or print API keys in docs, commits, or logs.

## 1. Database Schema (`supabase/migrations/`)

| File | Contents |
| --- | --- |
| `001_tables.sql` | 14 tables: `shops`, `shop_members` (`owner`/`employee`), `parties` (`customer`/`supplier`, `aliases`, `khata_token`), `items` (`aliases`, `sell_price`, `buy_price`, `pack_sizes`), `transactions`, `payment_splits`, `transaction_items`, `orders`, `order_items`, `stock_events` (`purchase`/`khatam` reorder cycles only — no stock counts), `price_history`, `reminders`, `corrections`, `audit_log`. |
| `002_views.sql` | Computed views (with `security_invoker = true`): `party_balances`, `customer_balances`, `supplier_balances`, `day_summary` (IST), `reorder_cycle_stats`, `supplier_price_comparison`, `monthly_analytics`, plus convenience views (`customers`, `suppliers`, `ledger_entries`, `payments`, `purchases`, `supplier_orders`, `shop_memory`). |
| `003_functions.sql` | Atomic Postgres RPCs: `save_action(p_shop_id, p_envelope)`, `undo_last(p_shop_id)`, `undo_by_id(p_shop_id, p_tx_id)`, `save_memory_alias(...)`, `save_correction(...)`, `receive_supplier_order(...)`. |
| `004_rls.sql` | Row Level Security enabled on every table: each shop sees only its own rows; employees and `anon` cannot delete rows; `transactions` and `audit_log` are never deleted (undo sets `status = 'undone'`). |

## 2. Demo Seed (`supabase/seed.sql`)

Seeds **Shree Ganesh Kirana** (`11111111-1111-4111-8111-111111111111`, UPI `ganeshkirana@upi`):
- **10 customers** (including **Ramesh Patel** with exact `₹1,240` due).
- **3 suppliers**: Sharma Traders (`₹14,500` due), Patel Wholesale (`₹8,200` due), Mehta Distributors (`₹4,600` due).
- **25 kirana items** with Hindi & Gujarati aliases (`cheeni` = Sugar, `lays blue` = Lay's Classic Salted, etc.).
- **14 days** of realistic udhaar sales, split payments, supplier bills, price history, reorder cycles, orders, reminders, and corrections.

## 3. Typed Data Access (`packages/data/`)

All teammates import from `@vyapaar/data` instead of writing raw SQL:
- `getData({ useMock, url, anonKey, shopId })` returns the `DataPort` implementation (`createSupabaseData` when `useMock` is `false`).
- Includes every `DataPort` method (`loadMemory`, `saveAction`, `undoLast`, `balances`, `balanceOf`, `ledger`, `todaySummary`, `khataToken`, `saveCorrection`) plus typed helpers:
  - `addCreditSale`, `recordSplitPayment`, `recordPaymentReceived`, `recordSupplierPayment`, `recordPurchase`
  - `markKhatam`, `updatePrice`, `getCustomerBalance`, `dailySummary`, `undoById`
  - `saveMemoryAlias`, `createSupplierOrder`, `receiveSupplierOrder`, `recordReminder`
  - `getReorderCycleStats`, `getSupplierPriceComparison`, `getMonthlyAnalytics`, `getKhataByToken`
- Generated types live in `packages/data/src/database.types.ts`.

## 4. Local Setup & Verification

1. Link project & push migrations:
   ```bash
   npx supabase link --project-ref <project-ref>
   npx supabase db push --remote --include-seed
   ```
2. Regenerate TypeScript types after any new migration:
   ```bash
   npx supabase gen types typescript --remote > packages/data/src/database.types.ts
   ```
3. Fetch keys locally into `.env` (gitignored, never commit):
   ```bash
   npx supabase projects api-keys --project-ref <project-ref>
   ```
4. Share credentials securely (out-of-band):
   - **Tirth (`apps/web/.env.local`)**: `VITE_USE_MOCK=0`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SHOP_ID` (**never** the `service_role` key).
   - **Jaivin (`apps/api/.env`)**: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
5. Run verification against the seeded remote database:
   ```bash
   npx tsx packages/data/tests/supabase.verify.ts
   ```
