-- OWNER: Ananya (supabase/).
-- 004_rls.sql: Row Level Security on every table.
-- Rules:
--   1. Each shop sees only its own rows.
--   2. Employees (and anon demo client) cannot delete rows.
--   3. Ledger transactions & audit_log are never deleted (undo marks status = 'undone').

create or replace function public.can_access_shop(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is not null then exists (
      select 1
      from public.shop_members sm
      where sm.shop_id = p_shop_id
        and sm.user_id = auth.uid()
        and sm.active = true
    )
    -- Demo shop fallback for Round 1 unauthenticated PWA (anon key + VITE_SHOP_ID)
    else p_shop_id = '11111111-1111-4111-8111-111111111111'::uuid
  end;
$$;

create or replace function public.is_shop_owner(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1
    from public.shop_members sm
    where sm.shop_id = p_shop_id
      and sm.user_id = auth.uid()
      and sm.role = 'owner'
      and sm.active = true
  );
$$;

-- Enable RLS on all 14 tables
alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.parties enable row level security;
alter table public.items enable row level security;
alter table public.transactions enable row level security;
alter table public.payment_splits enable row level security;
alter table public.transaction_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.stock_events enable row level security;
alter table public.price_history enable row level security;
alter table public.reminders enable row level security;
alter table public.corrections enable row level security;
alter table public.audit_log enable row level security;

-- shops
create policy shops_select on public.shops for select using (public.can_access_shop(id));
create policy shops_update_owner on public.shops for update using (public.is_shop_owner(id)) with check (public.is_shop_owner(id));

-- shop_members (read by shop members; manage by owner only; no delete for employees)
create policy shop_members_select on public.shop_members for select using (public.can_access_shop(shop_id));
create policy shop_members_insert_owner on public.shop_members for insert with check (public.is_shop_owner(shop_id));
create policy shop_members_update_owner on public.shop_members for update using (public.is_shop_owner(shop_id)) with check (public.is_shop_owner(shop_id));
create policy shop_members_delete_owner on public.shop_members for delete using (public.is_shop_owner(shop_id));

-- parties (select/insert/update by shop; delete owner only)
create policy parties_select on public.parties for select using (public.can_access_shop(shop_id));
create policy parties_insert on public.parties for insert with check (public.can_access_shop(shop_id));
create policy parties_update on public.parties for update using (public.can_access_shop(shop_id)) with check (public.can_access_shop(shop_id));
create policy parties_delete_owner on public.parties for delete using (public.is_shop_owner(shop_id));

-- items (select/insert/update by shop; delete owner only)
create policy items_select on public.items for select using (public.can_access_shop(shop_id));
create policy items_insert on public.items for insert with check (public.can_access_shop(shop_id));
create policy items_update on public.items for update using (public.can_access_shop(shop_id)) with check (public.can_access_shop(shop_id));
create policy items_delete_owner on public.items for delete using (public.is_shop_owner(shop_id));

-- transactions (select/insert/update for undo; NO delete policy ever)
create policy transactions_select on public.transactions for select using (public.can_access_shop(shop_id));
create policy transactions_insert on public.transactions for insert with check (public.can_access_shop(shop_id));
create policy transactions_update on public.transactions for update using (public.can_access_shop(shop_id)) with check (public.can_access_shop(shop_id));

-- payment_splits (select/insert; NO delete policy)
create policy payment_splits_select on public.payment_splits for select using (public.can_access_shop(shop_id));
create policy payment_splits_insert on public.payment_splits for insert with check (public.can_access_shop(shop_id));

-- transaction_items (select/insert; NO delete policy)
create policy transaction_items_select on public.transaction_items for select using (public.can_access_shop(shop_id));
create policy transaction_items_insert on public.transaction_items for insert with check (public.can_access_shop(shop_id));

-- orders & order_items (select/insert/update; delete owner only)
create policy orders_select on public.orders for select using (public.can_access_shop(shop_id));
create policy orders_insert on public.orders for insert with check (public.can_access_shop(shop_id));
create policy orders_update on public.orders for update using (public.can_access_shop(shop_id)) with check (public.can_access_shop(shop_id));
create policy orders_delete_owner on public.orders for delete using (public.is_shop_owner(shop_id));

create policy order_items_select on public.order_items for select using (public.can_access_shop(shop_id));
create policy order_items_insert on public.order_items for insert with check (public.can_access_shop(shop_id));
create policy order_items_update on public.order_items for update using (public.can_access_shop(shop_id)) with check (public.can_access_shop(shop_id));
create policy order_items_delete_owner on public.order_items for delete using (public.is_shop_owner(shop_id));

-- stock_events (select/insert; NO delete)
create policy stock_events_select on public.stock_events for select using (public.can_access_shop(shop_id));
create policy stock_events_insert on public.stock_events for insert with check (public.can_access_shop(shop_id));

-- price_history (select/insert; NO delete)
create policy price_history_select on public.price_history for select using (public.can_access_shop(shop_id));
create policy price_history_insert on public.price_history for insert with check (public.can_access_shop(shop_id));

-- reminders (select/insert/update; delete owner only)
create policy reminders_select on public.reminders for select using (public.can_access_shop(shop_id));
create policy reminders_insert on public.reminders for insert with check (public.can_access_shop(shop_id));
create policy reminders_update on public.reminders for update using (public.can_access_shop(shop_id)) with check (public.can_access_shop(shop_id));
create policy reminders_delete_owner on public.reminders for delete using (public.is_shop_owner(shop_id));

-- corrections (select/insert; NO delete)
create policy corrections_select on public.corrections for select using (public.can_access_shop(shop_id));
create policy corrections_insert on public.corrections for insert with check (public.can_access_shop(shop_id));

-- audit_log (select/insert; append-only, NO update or delete)
create policy audit_log_select on public.audit_log for select using (public.can_access_shop(shop_id));
create policy audit_log_insert on public.audit_log for insert with check (public.can_access_shop(shop_id));

-- Grants for API roles
grant usage on schema public to anon, authenticated;
grant select, insert, update on all tables in schema public to anon, authenticated;
grant delete on public.shop_members, public.parties, public.items, public.orders, public.order_items, public.reminders to authenticated;
grant execute on all functions in schema public to anon, authenticated;
