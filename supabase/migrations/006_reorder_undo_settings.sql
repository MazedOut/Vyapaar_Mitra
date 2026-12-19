-- OWNER: Ananya (supabase). Written by Yash's agent for the smart-reorder / reminders / employee-mode task (19 Dec 2026),
-- logged in BUGS.md section 8. Run AFTER 005_learning.sql. Safe to run more than once.
--
-- 1. Undo is complete: stock_events and price_history rows now belong to their transaction (transaction_id) and
--    carry a status. Undoing a purchase / bill marks its rows undone and puts items.buy_price and last_bought_at
--    back, so the reorder rhythm and price comparison are not skewed. "khatam" and rate changes get their own
--    undo functions. Old rows are linked to their transaction by (shop, party, time) and undone ones marked.
-- 2. save_action: links those rows, a backdated bill never moves last_bought_at / buy_price backwards,
--    an item used again becomes active again (items unused for 45 days are marked inactive by the app).
-- 3. standing_orders (doodh, bread every day), shop_settings (employee mode) and the owner PIN (hashed, unreadable).
-- 4. Views reorder_cycle_stats and supplier_price_comparison count only active rows.

-- pgcrypto (crypt, gen_salt): Supabase has it in schema extensions; the PIN functions search public and extensions.
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- 1. rows that belong to a transaction
alter table public.stock_events
  add column if not exists transaction_id uuid references public.transactions(id) on delete cascade,
  add column if not exists status text not null default 'active',
  add column if not exists prev_at timestamptz;
alter table public.price_history
  add column if not exists transaction_id uuid references public.transactions(id) on delete cascade,
  add column if not exists status text not null default 'active',
  add column if not exists prev_price numeric(12,2);
alter table public.stock_events drop constraint if exists stock_events_status_check;
alter table public.stock_events add constraint stock_events_status_check check (status in ('active', 'undone'));
alter table public.price_history drop constraint if exists price_history_status_check;
alter table public.price_history add constraint price_history_status_check check (status in ('active', 'undone'));
create index if not exists idx_stock_events_tx on public.stock_events (transaction_id) where transaction_id is not null;
create index if not exists idx_price_history_tx on public.price_history (transaction_id) where transaction_id is not null;

-- link existing purchase rows: save_action wrote them with the transaction's own time and party
update public.stock_events se set transaction_id = t.id
from public.transactions t
where se.transaction_id is null and se.kind = 'purchase' and t.kind = 'purchase'
  and t.shop_id = se.shop_id and t.created_at = se.at and t.party_id is not distinct from se.party_id;
update public.price_history ph set transaction_id = t.id
from public.transactions t
where ph.transaction_id is null and ph.side = 'buy' and ph.source = 'bill' and t.kind = 'purchase'
  and t.shop_id = ph.shop_id and t.created_at = ph.at and t.party_id is not distinct from ph.supplier_id;
update public.stock_events se set status = 'undone'
from public.transactions t where se.transaction_id = t.id and t.status = 'undone' and se.status = 'active';
update public.price_history ph set status = 'undone'
from public.transactions t where ph.transaction_id = t.id and t.status = 'undone' and ph.status = 'active';

drop policy if exists stock_events_update on public.stock_events;
create policy stock_events_update on public.stock_events
  for update using (public.can_access_shop(shop_id)) with check (public.can_access_shop(shop_id));
drop policy if exists price_history_update on public.price_history;
create policy price_history_update on public.price_history
  for update using (public.can_access_shop(shop_id)) with check (public.can_access_shop(shop_id));
grant select, insert, update on public.stock_events, public.price_history to anon, authenticated;

-- ---------------------------------------------------------------- 2. save_action (from 003, with the changes above)
create or replace function public.save_action(p_shop_id uuid, p_envelope jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_action jsonb := p_envelope -> 'action';
  v_intent text := v_action ->> 'intent';
  v_at timestamptz := coalesce(nullif(p_envelope ->> 'at', '')::timestamptz, now());
  v_layer text := coalesce(nullif(p_envelope ->> 'layer', ''), 'L1');
  v_raw text := coalesce(p_envelope ->> 'raw', '');
  v_source text := coalesce(nullif(p_envelope ->> 'source', ''), 'voice');
  v_card_text text := coalesce(p_envelope ->> 'cardText', '');
  v_party_json jsonb := v_action -> 'party';
  v_party_id uuid;
  v_party_type text;
  v_party_name text;
  v_total numeric(12,2);
  v_tx_id uuid;
  v_split jsonb;
  v_line jsonb;
  v_item_json jsonb;
  v_item_id uuid;
  v_item_name text;
  v_unit text;
  v_qty numeric(12,3);
  v_unit_price numeric(12,2);
  v_line_amount numeric(12,2);
  v_order_id uuid;
  v_prev_bought timestamptz;
  v_cycle_days numeric(8,2);
  v_prev_price numeric(12,2);
  v_event_id uuid;
  v_event_prev timestamptz;
begin
  if v_intent is null then
    raise exception 'Missing action.intent in envelope';
  end if;

  -- Resolve or create party when present
  if v_party_json is not null and jsonb_typeof(v_party_json) = 'object' then
    v_party_name := coalesce(nullif(trim(v_party_json ->> 'name'), ''), 'Walk-in');
    if nullif(v_party_json ->> 'id', '') is not null then
      begin
        v_party_id := (v_party_json ->> 'id')::uuid;
      exception when invalid_text_representation then
        v_party_id := null;
      end;
    end if;

    if v_party_id is null then
      select p.id into v_party_id
      from public.parties p
      where p.shop_id = p_shop_id
        and (lower(p.name) = lower(v_party_name) or lower(v_party_name) = any(p.aliases))
      limit 1;
    end if;

    if v_party_id is null then
      v_party_type := coalesce(
        nullif(v_party_json ->> 'type', ''),
        case when v_intent in ('purchase', 'payment_out', 'order_draft') then 'supplier' else 'customer' end
      );
      insert into public.parties (shop_id, type, name, aliases)
      values (p_shop_id, v_party_type, v_party_name, array[lower(v_party_name)])
      returning id into v_party_id;

      insert into public.audit_log (shop_id, table_name, record_id, action, new_data, actor_id, reason)
      values (p_shop_id, 'parties', v_party_id, 'insert', jsonb_build_object('name', v_party_name, 'type', v_party_type), auth.uid(), 'auto_create_party');
    end if;
  end if;

  -- Saved ledger intents: sale, payment_in, purchase, payment_out
  if v_intent in ('sale', 'payment_in', 'purchase', 'payment_out') then
    v_total := coalesce(
      nullif(v_action ->> 'total', '')::numeric(12,2),
      nullif(v_action ->> 'amount', '')::numeric(12,2),
      0
    );

    insert into public.transactions (
      shop_id, kind, party_id, total, status, raw_text, card_text, source, parsed_by, created_by, created_at
    )
    values (
      p_shop_id, v_intent, v_party_id, v_total, 'active', v_raw, v_card_text, v_source, v_layer, auth.uid(), v_at
    )
    returning id into v_tx_id;

    -- Insert payment splits if present
    if jsonb_typeof(v_action -> 'splits') = 'array' then
      for v_split in select value from jsonb_array_elements(v_action -> 'splits')
      loop
        insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at)
        values (
          p_shop_id,
          v_tx_id,
          v_split ->> 'method',
          coalesce((v_split ->> 'amount')::numeric(12,2), 0),
          coalesce(nullif(v_split ->> 'paidAt', '')::timestamptz, v_at)
        );
      end loop;
    end if;

    -- Insert line items if present
    if jsonb_typeof(v_action -> 'items') = 'array' then
      for v_line in select value from jsonb_array_elements(v_action -> 'items')
      loop
        v_item_json := v_line -> 'item';
        v_item_name := coalesce(nullif(trim(v_item_json ->> 'name'), ''), 'Item');
        v_unit := coalesce(nullif(v_line ->> 'unit', ''), 'pc');
        v_qty := coalesce(nullif(v_line ->> 'qty', '')::numeric(12,3), 1);
        v_unit_price := nullif(v_line ->> 'unitPrice', '')::numeric(12,2);
        v_line_amount := nullif(v_line ->> 'amount', '')::numeric(12,2);
        v_item_id := null;

        if nullif(v_item_json ->> 'id', '') is not null then
          begin
            v_item_id := (v_item_json ->> 'id')::uuid;
          exception when invalid_text_representation then
            v_item_id := null;
          end;
        end if;

        if v_item_id is null then
          select i.id into v_item_id
          from public.items i
          where i.shop_id = p_shop_id
            and (lower(i.name) = lower(v_item_name) or lower(v_item_name) = any(i.aliases))
          limit 1;
        end if;

        if v_item_id is null then
          insert into public.items (
            shop_id, name, unit, aliases,
            sell_price,
            buy_price
          )
          values (
            p_shop_id,
            v_item_name,
            case when v_unit in ('kg','g','l','ml','pc','pkt','peti','bori','dozen') then v_unit else 'pc' end,
            array[lower(v_item_name)],
            case when v_intent = 'sale' then v_unit_price else null end,
            case when v_intent = 'purchase' then v_unit_price else null end
          )
          returning id into v_item_id;
        end if;

        insert into public.transaction_items (shop_id, transaction_id, item_id, item_name, qty, unit, unit_price, amount)
        values (p_shop_id, v_tx_id, v_item_id, v_item_name, v_qty, v_unit, v_unit_price, v_line_amount);

        -- For purchase, track reorder cycle + buy price history (never stock count)
        -- 006: an item that is used again is active again (45-day rule)
        update public.items set active = true where id = v_item_id and active = false;

        if v_intent = 'purchase' and v_item_id is not null then
          select last_bought_at, buy_price into v_prev_bought, v_prev_price from public.items where id = v_item_id;
          -- 006: gap from the latest ACTIVE purchase before this one (a bill can be dated earlier than today)
          select max(se.at) into v_prev_bought from public.stock_events se
          where se.item_id = v_item_id and se.kind = 'purchase' and se.status = 'active' and se.at < v_at;
          v_cycle_days := case when v_prev_bought is not null then round((extract(epoch from (v_at - v_prev_bought)) / 86400.0)::numeric, 2) else null end;

          insert into public.stock_events (shop_id, item_id, party_id, kind, qty, unit, at, cycle_days, transaction_id, prev_at)
          values (p_shop_id, v_item_id, v_party_id, 'purchase', v_qty, v_unit, v_at, v_cycle_days, v_tx_id,
                  (select last_bought_at from public.items where id = v_item_id));

          -- 006: a backdated bill never moves last_bought_at / buy_price backwards
          update public.items
          set buy_price = case when last_bought_at is null or v_at >= last_bought_at then coalesce(v_unit_price, buy_price) else buy_price end,
              last_bought_at = greatest(coalesce(last_bought_at, v_at), v_at)
          where id = v_item_id;

          if v_unit_price is not null and v_unit_price > 0 then
            insert into public.price_history (shop_id, item_id, supplier_id, side, price, unit, source, at, transaction_id, prev_price)
            values (p_shop_id, v_item_id, v_party_id, 'buy', v_unit_price, v_unit, 'bill', v_at, v_tx_id, v_prev_price);
          end if;
        end if;
      end loop;
    end if;

    insert into public.audit_log (shop_id, table_name, record_id, action, new_data, actor_id, reason)
    values (
      p_shop_id, 'transactions', v_tx_id, 'insert',
      jsonb_build_object('kind', v_intent, 'party_id', v_party_id, 'total', v_total, 'raw', v_raw),
      auth.uid(), 'save_action'
    );

    return jsonb_build_object('id', v_tx_id, 'savedAt', v_at, 'partyId', v_party_id);
  end if;

  -- Price set intent
  if v_intent = 'price_set' then
    v_item_json := v_action -> 'item';
    v_item_name := coalesce(nullif(trim(v_item_json ->> 'name'), ''), 'Item');
    v_unit := coalesce(nullif(v_action ->> 'unit', ''), 'pc');
    v_unit_price := (v_action ->> 'price')::numeric(12,2);

    if nullif(v_item_json ->> 'id', '') is not null then
      begin v_item_id := (v_item_json ->> 'id')::uuid; exception when invalid_text_representation then v_item_id := null; end;
    end if;
    if v_item_id is null then
      select id into v_item_id from public.items
      where shop_id = p_shop_id and (lower(name) = lower(v_item_name) or lower(v_item_name) = any(aliases))
      limit 1;
    end if;
    if v_item_id is null then
      insert into public.items (shop_id, name, unit, aliases, sell_price)
      values (p_shop_id, v_item_name, case when v_unit in ('kg','g','l','ml','pc','pkt','peti','bori','dozen') then v_unit else 'pc' end, array[lower(v_item_name)], v_unit_price)
      returning id into v_item_id;
    else
      select sell_price into v_prev_price from public.items where id = v_item_id;
      update public.items set sell_price = v_unit_price, active = true where id = v_item_id;
    end if;

    insert into public.price_history (shop_id, item_id, side, price, unit, source, at, prev_price)
    values (p_shop_id, v_item_id, 'sell', v_unit_price, v_unit, 'owner', v_at, v_prev_price)
    returning id into v_tx_id;

    insert into public.audit_log (shop_id, table_name, record_id, action, new_data, actor_id, reason)
    values (p_shop_id, 'price_history', v_tx_id, 'insert', jsonb_build_object('item_id', v_item_id, 'price', v_unit_price, 'unit', v_unit), auth.uid(), 'price_set');

    return jsonb_build_object('id', v_tx_id, 'savedAt', v_at, 'itemId', v_item_id);
  end if;

  -- Stock signal ("khatam" / reorder)
  if v_intent = 'stock_signal' then
    v_item_json := v_action -> 'item';
    v_item_name := coalesce(nullif(trim(v_item_json ->> 'name'), ''), 'Item');
    if nullif(v_item_json ->> 'id', '') is not null then
      begin v_item_id := (v_item_json ->> 'id')::uuid; exception when invalid_text_representation then v_item_id := null; end;
    end if;
    if v_item_id is null then
      select id into v_item_id from public.items
      where shop_id = p_shop_id and (lower(name) = lower(v_item_name) or lower(v_item_name) = any(aliases))
      limit 1;
    end if;
    if v_item_id is null then
      insert into public.items (shop_id, name, unit, aliases, last_khatam_at)
      values (p_shop_id, v_item_name, 'pc', array[lower(v_item_name)], v_at)
      returning id into v_item_id;
    else
      select last_bought_at, last_khatam_at into v_prev_bought, v_event_prev from public.items where id = v_item_id;
      v_cycle_days := case when v_prev_bought is not null then round((extract(epoch from (v_at - v_prev_bought)) / 86400.0)::numeric, 2) else null end;
      update public.items set last_khatam_at = greatest(coalesce(last_khatam_at, v_at), v_at), active = true where id = v_item_id;
    end if;

    insert into public.stock_events (shop_id, item_id, kind, at, cycle_days, prev_at)
    values (p_shop_id, v_item_id, 'khatam', v_at, v_cycle_days, v_event_prev)
    returning id into v_tx_id;

    insert into public.audit_log (shop_id, table_name, record_id, action, new_data, actor_id, reason)
    values (p_shop_id, 'stock_events', v_tx_id, 'insert', jsonb_build_object('item_id', v_item_id, 'kind', 'khatam'), auth.uid(), 'stock_signal');

    return jsonb_build_object('id', v_tx_id, 'savedAt', v_at, 'itemId', v_item_id);
  end if;

  -- Supplier order draft
  if v_intent = 'order_draft' then
    if v_party_id is null then
      raise exception 'Supplier is required for order_draft';
    end if;

    insert into public.orders (shop_id, supplier_id, status, notes, created_at)
    values (p_shop_id, v_party_id, 'pending', v_raw, v_at)
    returning id into v_order_id;

    if jsonb_typeof(v_action -> 'items') = 'array' then
      for v_line in select value from jsonb_array_elements(v_action -> 'items')
      loop
        v_item_json := v_line -> 'item';
        v_item_name := coalesce(nullif(trim(v_item_json ->> 'name'), ''), 'Item');
        v_unit := coalesce(nullif(v_line ->> 'unit', ''), 'pc');
        v_qty := coalesce(nullif(v_line ->> 'qty', '')::numeric(12,3), 1);
        v_item_id := null;
        if nullif(v_item_json ->> 'id', '') is not null then
          begin v_item_id := (v_item_json ->> 'id')::uuid; exception when invalid_text_representation then v_item_id := null; end;
        end if;
        insert into public.order_items (shop_id, order_id, item_id, item_name, qty, unit, last_price)
        values (p_shop_id, v_order_id, v_item_id, v_item_name, v_qty, v_unit, nullif(v_line ->> 'unitPrice', '')::numeric(12,2));
      end loop;
    end if;

    insert into public.audit_log (shop_id, table_name, record_id, action, new_data, actor_id, reason)
    values (p_shop_id, 'orders', v_order_id, 'insert', jsonb_build_object('supplier_id', v_party_id), auth.uid(), 'order_draft');

    return jsonb_build_object('id', v_order_id, 'savedAt', v_at, 'partyId', v_party_id);
  end if;

  raise exception 'Intent % cannot be saved via save_action', v_intent;
end;
$$;

-- Mark a transaction's stock_events / price_history undone and put the items back where they were,
-- unless a later active purchase has moved them on since.
create or replace function public.neutralise_tx_events(p_shop_id uuid, p_tx_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  r record;
begin
  for r in
    select distinct on (se.item_id) se.item_id, se.at, se.prev_at
    from public.stock_events se
    where se.shop_id = p_shop_id and se.transaction_id = p_tx_id and se.status = 'active'
    order by se.item_id, se.at
  loop
    if not exists (
      select 1 from public.stock_events x
      where x.item_id = r.item_id and x.kind = 'purchase' and x.status = 'active'
        and (x.transaction_id is distinct from p_tx_id) and x.at > r.at
    ) then
      update public.items set last_bought_at = (
        select coalesce(max(x.at), r.prev_at) from public.stock_events x
        where x.item_id = r.item_id and x.kind = 'purchase' and x.status = 'active' and (x.transaction_id is distinct from p_tx_id)
      ) where id = r.item_id;
    end if;
  end loop;

  for r in
    select distinct on (ph.item_id) ph.item_id, ph.at, ph.prev_price
    from public.price_history ph
    where ph.shop_id = p_shop_id and ph.transaction_id = p_tx_id and ph.status = 'active'
    order by ph.item_id, ph.at
  loop
    if not exists (
      select 1 from public.price_history x
      where x.item_id = r.item_id and x.side = 'buy' and x.status = 'active'
        and (x.transaction_id is distinct from p_tx_id) and x.at > r.at
    ) then
      update public.items set buy_price = coalesce(r.prev_price, buy_price) where id = r.item_id;
    end if;
  end loop;

  update public.stock_events set status = 'undone' where shop_id = p_shop_id and transaction_id = p_tx_id;
  update public.price_history set status = 'undone' where shop_id = p_shop_id and transaction_id = p_tx_id;
end;
$$;

create or replace function public.undo_last(p_shop_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tx public.transactions%rowtype;
begin
  select * into v_tx
  from public.transactions
  where shop_id = p_shop_id and status = 'active'
  order by created_at desc, id desc
  limit 1;
  if not found then
    return null;
  end if;
  update public.transactions set status = 'undone' where id = v_tx.id;
  perform public.neutralise_tx_events(p_shop_id, v_tx.id);
  insert into public.audit_log (shop_id, table_name, record_id, action, old_data, new_data, actor_id, reason)
  values (p_shop_id, 'transactions', v_tx.id, 'undo',
    jsonb_build_object('status', 'active', 'kind', v_tx.kind, 'total', v_tx.total),
    jsonb_build_object('status', 'undone'), auth.uid(), 'undo_last');
  return v_tx.id;
end;
$$;

create or replace function public.undo_by_id(p_shop_id uuid, p_tx_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_tx public.transactions%rowtype;
begin
  select * into v_tx
  from public.transactions
  where shop_id = p_shop_id and id = p_tx_id and status = 'active';
  if not found then
    return null;
  end if;
  update public.transactions set status = 'undone' where id = v_tx.id;
  perform public.neutralise_tx_events(p_shop_id, v_tx.id);
  insert into public.audit_log (shop_id, table_name, record_id, action, old_data, new_data, actor_id, reason)
  values (p_shop_id, 'transactions', v_tx.id, 'undo',
    jsonb_build_object('status', 'active', 'kind', v_tx.kind, 'total', v_tx.total),
    jsonb_build_object('status', 'undone'), auth.uid(), 'undo_by_id');
  return v_tx.id;
end;
$$;

-- Undo one "khatam" (stock_events row of kind khatam): items.last_khatam_at goes back.
create or replace function public.undo_stock_event(p_shop_id uuid, p_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ev public.stock_events%rowtype;
begin
  select * into v_ev from public.stock_events
  where shop_id = p_shop_id and id = p_id and kind = 'khatam' and status = 'active';
  if not found then
    return null;
  end if;
  update public.stock_events set status = 'undone' where id = v_ev.id;
  update public.items set last_khatam_at = (
    select coalesce(max(x.at), v_ev.prev_at) from public.stock_events x
    where x.item_id = v_ev.item_id and x.kind = 'khatam' and x.status = 'active'
  ) where id = v_ev.item_id;
  insert into public.audit_log (shop_id, table_name, record_id, action, old_data, new_data, actor_id, reason)
  values (p_shop_id, 'stock_events', v_ev.id, 'undo', jsonb_build_object('status', 'active'), jsonb_build_object('status', 'undone'), auth.uid(), 'undo_stock_event');
  return v_ev.id;
end;
$$;

-- Undo one rate change (price_history row of side sell, source owner): items.sell_price goes back.
create or replace function public.undo_price(p_shop_id uuid, p_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ph public.price_history%rowtype;
begin
  select * into v_ph from public.price_history
  where shop_id = p_shop_id and id = p_id and status = 'active' and transaction_id is null;
  if not found then
    return null;
  end if;
  update public.price_history set status = 'undone' where id = v_ph.id;
  if not exists (
    select 1 from public.price_history x
    where x.item_id = v_ph.item_id and x.side = v_ph.side and x.status = 'active' and x.at > v_ph.at
  ) then
    if v_ph.side = 'sell' then
      update public.items set sell_price = coalesce(v_ph.prev_price, sell_price) where id = v_ph.item_id;
    else
      update public.items set buy_price = coalesce(v_ph.prev_price, buy_price) where id = v_ph.item_id;
    end if;
  end if;
  insert into public.audit_log (shop_id, table_name, record_id, action, old_data, new_data, actor_id, reason)
  values (p_shop_id, 'price_history', v_ph.id, 'undo', jsonb_build_object('status', 'active'), jsonb_build_object('status', 'undone'), auth.uid(), 'undo_price');
  return v_ph.id;
end;
$$;

-- ---------------------------------------------------------------- 3. standing orders, settings, owner PIN
create table if not exists public.standing_orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  qty numeric(12,3) not null check (qty > 0),
  unit text not null,
  supplier_id uuid references public.parties(id) on delete set null,
  every_days integer not null default 1 check (every_days between 1 and 60),
  active boolean not null default true,
  last_ordered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_standing_orders_shop on public.standing_orders (shop_id) where active;
alter table public.standing_orders enable row level security;
drop policy if exists standing_orders_select on public.standing_orders;
create policy standing_orders_select on public.standing_orders for select using (public.can_access_shop(shop_id));
drop policy if exists standing_orders_insert on public.standing_orders;
create policy standing_orders_insert on public.standing_orders for insert with check (public.can_access_shop(shop_id));
drop policy if exists standing_orders_update on public.standing_orders;
create policy standing_orders_update on public.standing_orders for update using (public.can_access_shop(shop_id)) with check (public.can_access_shop(shop_id));
grant select, insert, update on public.standing_orders to anon, authenticated;

-- Readable by the app: employee mode. The PIN hash lives in shop_secrets (RLS on, no policies: nobody reads it).
create table if not exists public.shop_settings (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  employee_mode boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.shop_settings enable row level security;
drop policy if exists shop_settings_select on public.shop_settings;
create policy shop_settings_select on public.shop_settings for select using (public.can_access_shop(shop_id));
grant select on public.shop_settings to anon, authenticated;

create table if not exists public.shop_secrets (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  owner_pin_hash text,
  failed_tries integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.shop_secrets enable row level security;
revoke all on public.shop_secrets from anon, authenticated;

-- PIN check with a lock: 5 wrong tries lock it for 5 minutes. No PIN set yet = 'no_pin'.
create or replace function public.check_owner_pin(p_shop_id uuid, p_pin text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v public.shop_secrets%rowtype;
begin
  if not public.can_access_shop(p_shop_id) then
    raise exception 'no access to this shop';
  end if;
  select * into v from public.shop_secrets where shop_id = p_shop_id;
  if not found or v.owner_pin_hash is null then
    return 'no_pin';
  end if;
  if v.locked_until is not null and v.locked_until > now() then
    return 'locked';
  end if;
  if crypt(coalesce(p_pin, ''), v.owner_pin_hash) = v.owner_pin_hash then
    update public.shop_secrets set failed_tries = 0, locked_until = null where shop_id = p_shop_id;
    return 'ok';
  end if;
  update public.shop_secrets
  set failed_tries = failed_tries + 1,
      locked_until = case when failed_tries + 1 >= 5 then now() + interval '5 minutes' else null end
  where shop_id = p_shop_id;
  return 'wrong';
end;
$$;

-- Set or change the owner PIN (4 to 6 digits). Changing it needs the old PIN.
create or replace function public.set_owner_pin(p_shop_id uuid, p_old_pin text, p_new_pin text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_check text;
begin
  if p_new_pin !~ '^[0-9]{4,6}$' then
    return 'bad_pin';
  end if;
  v_check := public.check_owner_pin(p_shop_id, p_old_pin);
  if v_check not in ('ok', 'no_pin') then
    return v_check;
  end if;
  insert into public.shop_secrets (shop_id, owner_pin_hash, failed_tries, locked_until, updated_at)
  values (p_shop_id, crypt(p_new_pin, gen_salt('bf')), 0, null, now())
  on conflict (shop_id) do update set owner_pin_hash = excluded.owner_pin_hash, failed_tries = 0, locked_until = null, updated_at = now();
  return 'ok';
end;
$$;

-- Settings the app shows: UPI id, employee mode, whether a PIN is set.
create or replace function public.get_shop_settings(p_shop_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.can_access_shop(p_shop_id) then
    raise exception 'no access to this shop';
  end if;
  return jsonb_build_object(
    'upiId', (select upi_id from public.shops where id = p_shop_id),
    'employeeMode', coalesce((select employee_mode from public.shop_settings where shop_id = p_shop_id), false),
    'hasPin', exists (select 1 from public.shop_secrets where shop_id = p_shop_id and owner_pin_hash is not null)
  );
end;
$$;

-- Save settings. Switching employee mode ON needs nothing; switching it OFF or changing the UPI id needs the owner PIN
-- (once a PIN is set). Returns 'ok', 'wrong', 'locked' or 'bad_upi'.
create or replace function public.save_shop_settings(p_shop_id uuid, p_upi_id text, p_employee_mode boolean, p_pin text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mode boolean;
  v_check text;
begin
  if not public.can_access_shop(p_shop_id) then
    raise exception 'no access to this shop';
  end if;
  select employee_mode into v_mode from public.shop_settings where shop_id = p_shop_id;
  v_mode := coalesce(v_mode, false);
  if (p_upi_id is not null) or (p_employee_mode is not null and p_employee_mode = false and v_mode) then
    v_check := public.check_owner_pin(p_shop_id, p_pin);
    if v_check not in ('ok', 'no_pin') then
      return v_check;
    end if;
  end if;
  if p_upi_id is not null then
    if p_upi_id <> '' and p_upi_id !~ '^[A-Za-z0-9._-]{2,}@[A-Za-z0-9.-]{2,}$' then
      return 'bad_upi';
    end if;
    update public.shops set upi_id = nullif(p_upi_id, '') where id = p_shop_id;
  end if;
  if p_employee_mode is not null then
    insert into public.shop_settings (shop_id, employee_mode, updated_at) values (p_shop_id, p_employee_mode, now())
    on conflict (shop_id) do update set employee_mode = excluded.employee_mode, updated_at = now();
  end if;
  return 'ok';
end;
$$;

revoke all on function public.check_owner_pin(uuid, text) from public;
revoke all on function public.set_owner_pin(uuid, text, text) from public;
revoke all on function public.get_shop_settings(uuid) from public;
revoke all on function public.save_shop_settings(uuid, text, boolean, text) from public;
grant execute on function public.check_owner_pin(uuid, text), public.set_owner_pin(uuid, text, text),
  public.get_shop_settings(uuid), public.save_shop_settings(uuid, text, boolean, text),
  public.neutralise_tx_events(uuid, uuid), public.undo_stock_event(uuid, uuid), public.undo_price(uuid, uuid),
  public.save_action(uuid, jsonb), public.undo_last(uuid), public.undo_by_id(uuid, uuid)
  to anon, authenticated;

-- ---------------------------------------------------------------- 4. views count only active rows
create or replace view public.reorder_cycle_stats
with (security_invoker = true) as
with ev as (
  select
    se.shop_id,
    se.item_id,
    count(*) filter (where se.kind = 'purchase')::int as purchase_count,
    count(*) filter (where se.kind = 'khatam')::int as khatam_count,
    max(se.at) filter (where se.kind = 'purchase') as last_bought_at,
    max(se.at) filter (where se.kind = 'khatam') as last_khatam_at,
    round(avg(se.cycle_days) filter (where se.cycle_days is not null), 1) as avg_cycle_days
  from public.stock_events se
  where se.status = 'active'
  group by se.shop_id, se.item_id
)
select
  i.id as item_id,
  i.shop_id,
  i.name as item_name,
  i.unit,
  coalesce(ev.purchase_count, 0) as purchase_count,
  coalesce(ev.khatam_count, 0) as khatam_count,
  coalesce(ev.last_bought_at, i.last_bought_at) as last_bought_at,
  coalesce(ev.last_khatam_at, i.last_khatam_at) as last_khatam_at,
  ev.avg_cycle_days,
  case
    when coalesce(ev.last_bought_at, i.last_bought_at) is not null and ev.avg_cycle_days is not null
    then coalesce(ev.last_bought_at, i.last_bought_at) + make_interval(days => greatest(1, round(ev.avg_cycle_days)::int))
    else null
  end as predicted_next_order_at,
  (
    coalesce(ev.last_khatam_at, i.last_khatam_at) is not null
    and coalesce(ev.last_khatam_at, i.last_khatam_at) >= coalesce(ev.last_bought_at, i.last_bought_at, '-infinity'::timestamptz)
  ) as needs_reorder
from public.items i
left join ev on ev.item_id = i.id and ev.shop_id = i.shop_id
where i.active = true;

create or replace view public.supplier_price_comparison
with (security_invoker = true) as
select distinct on (ph.shop_id, ph.item_id, ph.supplier_id)
  ph.shop_id,
  ph.item_id,
  i.name as item_name,
  ph.supplier_id,
  p.name as supplier_name,
  ph.price as buy_price,
  ph.unit,
  ph.source,
  ph.at as recorded_at
from public.price_history ph
join public.items i on i.id = ph.item_id
left join public.parties p on p.id = ph.supplier_id
where ph.side = 'buy' and ph.status = 'active'
order by ph.shop_id, ph.item_id, ph.supplier_id, ph.at desc;

grant select on public.reorder_cycle_stats, public.supplier_price_comparison to anon, authenticated;
