-- OWNER: Ananya (supabase/).
-- 003_functions.sql: Atomic RPCs for save_action, undo_last, corrections/aliases, and supplier orders.

-- 1. Atomic save_action(p_shop_id, p_envelope)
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
        if v_intent = 'purchase' and v_item_id is not null then
          select last_bought_at into v_prev_bought from public.items where id = v_item_id;
          v_cycle_days := case when v_prev_bought is not null then round((extract(epoch from (v_at - v_prev_bought)) / 86400.0)::numeric, 2) else null end;

          insert into public.stock_events (shop_id, item_id, party_id, kind, qty, unit, at, cycle_days)
          values (p_shop_id, v_item_id, v_party_id, 'purchase', v_qty, v_unit, v_at, v_cycle_days);

          update public.items
          set last_bought_at = v_at,
              buy_price = coalesce(v_unit_price, buy_price)
          where id = v_item_id;

          if v_unit_price is not null and v_unit_price > 0 then
            insert into public.price_history (shop_id, item_id, supplier_id, side, price, unit, source, at)
            values (p_shop_id, v_item_id, v_party_id, 'buy', v_unit_price, v_unit, 'bill', v_at);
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
      update public.items set sell_price = v_unit_price where id = v_item_id;
    end if;

    insert into public.price_history (shop_id, item_id, side, price, unit, source, at)
    values (p_shop_id, v_item_id, 'sell', v_unit_price, v_unit, 'owner', v_at)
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
      select last_bought_at into v_prev_bought from public.items where id = v_item_id;
      v_cycle_days := case when v_prev_bought is not null then round((extract(epoch from (v_at - v_prev_bought)) / 86400.0)::numeric, 2) else null end;
      update public.items set last_khatam_at = v_at where id = v_item_id;
    end if;

    insert into public.stock_events (shop_id, item_id, kind, at, cycle_days)
    values (p_shop_id, v_item_id, 'khatam', v_at, v_cycle_days)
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

-- 2. Undo last active transaction (marks undone, never deletes)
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

  update public.transactions
  set status = 'undone'
  where id = v_tx.id;

  insert into public.audit_log (shop_id, table_name, record_id, action, old_data, new_data, actor_id, reason)
  values (
    p_shop_id, 'transactions', v_tx.id, 'undo',
    jsonb_build_object('status', 'active', 'kind', v_tx.kind, 'total', v_tx.total),
    jsonb_build_object('status', 'undone'),
    auth.uid(), 'undo_last'
  );

  return v_tx.id;
end;
$$;

-- 3. Undo specific transaction by id (marks undone, never deletes)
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

  update public.transactions
  set status = 'undone'
  where id = v_tx.id;

  insert into public.audit_log (shop_id, table_name, record_id, action, old_data, new_data, actor_id, reason)
  values (
    p_shop_id, 'transactions', v_tx.id, 'undo',
    jsonb_build_object('status', 'active', 'kind', v_tx.kind, 'total', v_tx.total),
    jsonb_build_object('status', 'undone'),
    auth.uid(), 'undo_by_id'
  );

  return v_tx.id;
end;
$$;

-- 4. Save memory alias (moves alias away from wrong entity and adds to target)
create or replace function public.save_memory_alias(
  p_shop_id uuid,
  p_kind text,
  p_entity_id uuid,
  p_alias text
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_alias text := lower(trim(p_alias));
begin
  if length(v_alias) < 2 then
    return false;
  end if;

  if p_kind = 'party' then
    update public.parties
    set aliases = array_remove(aliases, v_alias)
    where shop_id = p_shop_id and id <> p_entity_id and v_alias = any(aliases);

    update public.parties
    set aliases = array_append(aliases, v_alias)
    where shop_id = p_shop_id and id = p_entity_id and not (v_alias = any(aliases));
    return found;
  elsif p_kind = 'item' then
    update public.items
    set aliases = array_remove(aliases, v_alias)
    where shop_id = p_shop_id and id <> p_entity_id and v_alias = any(aliases);

    update public.items
    set aliases = array_append(aliases, v_alias)
    where shop_id = p_shop_id and id = p_entity_id and not (v_alias = any(aliases));
    return found;
  end if;

  return false;
end;
$$;

-- 5. Save owner correction + persist all learned aliases
create or replace function public.save_correction(
  p_shop_id uuid,
  p_raw_text text,
  p_wrong jsonb,
  p_fixed jsonb,
  p_layer text,
  p_learned jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_entry jsonb;
begin
  insert into public.corrections (shop_id, raw_text, wrong_json, fixed_json, layer, learned_aliases)
  values (p_shop_id, p_raw_text, p_wrong, p_fixed, p_layer, coalesce(p_learned, '[]'::jsonb))
  returning id into v_id;

  if jsonb_typeof(p_learned) = 'array' then
    for v_entry in select value from jsonb_array_elements(p_learned)
    loop
      perform public.save_memory_alias(
        p_shop_id,
        v_entry ->> 'kind',
        (v_entry ->> 'id')::uuid,
        v_entry ->> 'alias'
      );
    end loop;
  end if;

  return v_id;
end;
$$;

-- 6. Mark supplier order received (updates order and logs purchase stock_events)
create or replace function public.receive_supplier_order(
  p_shop_id uuid,
  p_order_id uuid,
  p_bill_total numeric default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_oi record;
  v_now timestamptz := now();
  v_prev timestamptz;
  v_cycle numeric(8,2);
begin
  select * into v_order from public.orders where shop_id = p_shop_id and id = p_order_id;
  if not found then
    return null;
  end if;

  update public.orders
  set status = 'received',
      received_at = v_now,
      bill_total = coalesce(p_bill_total, bill_total)
  where id = v_order.id;

  for v_oi in select * from public.order_items where order_id = v_order.id and item_id is not null
  loop
    select last_bought_at into v_prev from public.items where id = v_oi.item_id;
    v_cycle := case when v_prev is not null then round((extract(epoch from (v_now - v_prev)) / 86400.0)::numeric, 2) else null end;

    insert into public.stock_events (shop_id, item_id, party_id, kind, qty, unit, at, cycle_days)
    values (p_shop_id, v_oi.item_id, v_order.supplier_id, 'purchase', v_oi.qty, v_oi.unit, v_now, v_cycle);

    update public.items set last_bought_at = v_now where id = v_oi.item_id;
  end loop;

  insert into public.audit_log (shop_id, table_name, record_id, action, old_data, new_data, actor_id, reason)
  values (p_shop_id, 'orders', v_order.id, 'update', jsonb_build_object('status', v_order.status), jsonb_build_object('status', 'received'), auth.uid(), 'receive_supplier_order');

  return v_order.id;
end;
$$;
