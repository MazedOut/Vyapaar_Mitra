-- OWNER: Ananya (supabase/).
-- 001_tables.sql: Core schema for Vyapaar Mitra (PRD_SRS 5.3).
-- No stock-count tables: we track purchases and khatam reorder cycles only.

create extension if not exists pgcrypto;

-- 1. Shops
create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_phone text,
  upi_id text,
  language text not null default 'hinglish' check (language in ('hinglish', 'hindi', 'gujarati', 'english')),
  confirm_limit numeric(12,2) not null default 5000 check (confirm_limit >= 0),
  employee_limit numeric(12,2) not null default 1000 check (employee_limit >= 0),
  created_at timestamptz not null default now()
);

-- 2. Shop members (owner / employee roles)
create table if not exists public.shop_members (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  role text not null check (role in ('owner', 'employee')),
  display_name text not null,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_shop_members_shop_user
  on public.shop_members (shop_id, user_id)
  where user_id is not null;
create index if not exists idx_shop_members_shop on public.shop_members (shop_id);

-- 3. Parties (customers and suppliers)
create table if not exists public.parties (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  type text not null check (type in ('customer', 'supplier')),
  name text not null,
  phone text,
  aliases text[] not null default '{}',
  credit_limit numeric(12,2) check (credit_limit is null or credit_limit >= 0),
  khata_token text not null default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(),
  constraint parties_khata_token_unique unique (khata_token)
);

create index if not exists idx_parties_shop_type on public.parties (shop_id, type);
create index if not exists idx_parties_aliases_gin on public.parties using gin (aliases);

-- 4. Items + Hindi/Gujarati aliases (no stock count column)
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  unit text not null default 'pc' check (unit in ('kg', 'g', 'l', 'ml', 'pc', 'pkt', 'peti', 'bori', 'dozen')),
  aliases text[] not null default '{}',
  sell_price numeric(12,2) check (sell_price is null or sell_price >= 0),
  buy_price numeric(12,2) check (buy_price is null or buy_price >= 0),
  pack_sizes jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  last_bought_at timestamptz,
  last_khatam_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_items_shop_active on public.items (shop_id, active);
create index if not exists idx_items_aliases_gin on public.items using gin (aliases);

-- 5. Transactions (ledger entries: sale, payment_in, purchase/bill, payment_out)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  kind text not null check (kind in ('sale', 'payment_in', 'purchase', 'payment_out')),
  party_id uuid references public.parties(id) on delete restrict,
  total numeric(12,2) not null default 0 check (total >= 0),
  status text not null default 'active' check (status in ('active', 'undone')),
  raw_text text not null default '',
  card_text text not null default '',
  source text not null default 'voice' check (source in ('voice', 'text', 'photo')),
  parsed_by text not null default 'L1' check (parsed_by in ('L1', 'L2', 'L3')),
  bill_ref text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_shop_created
  on public.transactions (shop_id, created_at desc);
create index if not exists idx_transactions_party_created
  on public.transactions (party_id, created_at desc);
create index if not exists idx_transactions_shop_status_kind
  on public.transactions (shop_id, status, kind);

-- 6. Payment splits (method, amount, timestamp)
create table if not exists public.payment_splits (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  method text not null check (method in ('upi', 'cash', 'card', 'udhaar')),
  amount numeric(12,2) not null check (amount >= 0),
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_splits_tx on public.payment_splits (transaction_id);
create index if not exists idx_payment_splits_shop_paid on public.payment_splits (shop_id, paid_at desc);

-- 7. Transaction line items
create table if not exists public.transaction_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  item_id uuid references public.items(id) on delete restrict,
  item_name text not null,
  qty numeric(12,3) not null check (qty > 0),
  unit text not null,
  unit_price numeric(12,2),
  amount numeric(12,2),
  created_at timestamptz not null default now()
);

create index if not exists idx_tx_items_tx on public.transaction_items (transaction_id);
create index if not exists idx_tx_items_item on public.transaction_items (item_id);

-- 8. Supplier orders (draft, pending, sent, received, partial)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  supplier_id uuid not null references public.parties(id) on delete restrict,
  status text not null default 'pending' check (status in ('draft', 'pending', 'sent', 'received', 'partial', 'cancelled')),
  sent_at timestamptz,
  received_at timestamptz,
  bill_total numeric(12,2),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_shop_status on public.orders (shop_id, status, created_at desc);
create index if not exists idx_orders_supplier on public.orders (supplier_id);

-- 9. Supplier order items
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  item_id uuid references public.items(id) on delete restrict,
  item_name text not null,
  qty numeric(12,3) not null check (qty > 0),
  unit text not null,
  last_price numeric(12,2),
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order on public.order_items (order_id);

-- 10. Stock events (reorder cycles only: purchase and khatam; NO stock-count)
create table if not exists public.stock_events (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  party_id uuid references public.parties(id) on delete set null,
  kind text not null check (kind in ('purchase', 'khatam')),
  qty numeric(12,3),
  unit text,
  at timestamptz not null default now(),
  cycle_days numeric(8,2),
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_events_item_at on public.stock_events (shop_id, item_id, at desc);

-- 11. Price history (buy & sell rates)
create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  supplier_id uuid references public.parties(id) on delete set null,
  side text not null check (side in ('buy', 'sell')),
  price numeric(12,2) not null check (price > 0),
  unit text not null,
  source text not null default 'owner' check (source in ('owner', 'bill', 'govt', 'mandi')),
  at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_price_history_item_side on public.price_history (shop_id, item_id, side, at desc);

-- 12. Payment reminders
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  party_id uuid not null references public.parties(id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 0),
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'sms', 'khata_link')),
  sent_at timestamptz not null default now(),
  next_at timestamptz,
  status text not null default 'sent' check (status in ('draft', 'sent', 'paid', 'dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_reminders_shop_party on public.reminders (shop_id, party_id, sent_at desc);

-- 13. Corrections / shop memory learning
create table if not exists public.corrections (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  raw_text text not null,
  wrong_json jsonb not null,
  fixed_json jsonb not null,
  layer text not null check (layer in ('L1', 'L2', 'L3')),
  learned_aliases jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_corrections_shop_created on public.corrections (shop_id, created_at desc);

-- 14. Audit log (immutable trail for Undo & safety)
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  table_name text not null,
  record_id uuid not null,
  action text not null check (action in ('insert', 'update', 'undo')),
  old_data jsonb,
  new_data jsonb,
  actor_id uuid references auth.users(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_log_shop_created on public.audit_log (shop_id, created_at desc);
create index if not exists idx_audit_log_record on public.audit_log (table_name, record_id);
