-- OWNER: Ananya (supabase/).
-- 002_views.sql: Computed views (balances are never stored; derived from active transactions and splits).

-- 1. Party balances (customers & suppliers)
create or replace view public.party_balances
with (security_invoker = true) as
with split_agg as (
  select
    ps.transaction_id,
    coalesce(sum(ps.amount) filter (where ps.method = 'udhaar'), 0)::numeric(12,2) as udhaar_amount
  from public.payment_splits ps
  group by ps.transaction_id
),
tx_effects as (
  select
    t.shop_id,
    t.party_id,
    t.created_at,
    case
      when t.kind = 'sale' then coalesce(sa.udhaar_amount, 0)
      when t.kind = 'payment_in' then -t.total
      when t.kind = 'purchase' then t.total
      when t.kind = 'payment_out' then -t.total
      else 0
    end as delta,
    case
      when (t.kind = 'sale' and coalesce(sa.udhaar_amount, 0) > 0) or t.kind = 'purchase'
      then t.created_at
      else null
    end as due_at
  from public.transactions t
  left join split_agg sa on sa.transaction_id = t.id
  where t.status = 'active' and t.party_id is not null
),
party_agg as (
  select
    party_id,
    coalesce(sum(delta), 0)::numeric(12,2) as balance,
    min(due_at) as min_due_at,
    max(created_at) as last_activity_at
  from tx_effects
  group by party_id
)
select
  p.id,
  p.shop_id,
  p.type,
  p.name,
  p.phone,
  p.credit_limit,
  p.khata_token,
  coalesce(pa.balance, 0)::numeric(12,2) as balance,
  case when coalesce(pa.balance, 0) > 0 then pa.min_due_at else null end as oldest_due,
  pa.last_activity_at
from public.parties p
left join party_agg pa on pa.party_id = p.id;

-- 2. Convenience customer & supplier balance views
create or replace view public.customer_balances
with (security_invoker = true) as
select * from public.party_balances where type = 'customer';

create or replace view public.supplier_balances
with (security_invoker = true) as
select * from public.party_balances where type = 'supplier';

-- 3. Semantic read views (customers, suppliers, ledger_entries, payments, purchases, supplier_orders, shop_memory)
create or replace view public.customers
with (security_invoker = true) as
select * from public.parties where type = 'customer';

create or replace view public.suppliers
with (security_invoker = true) as
select * from public.parties where type = 'supplier';

create or replace view public.ledger_entries
with (security_invoker = true) as
select
  t.id,
  t.shop_id,
  t.kind,
  t.party_id,
  p.name as party_name,
  p.type as party_type,
  t.total,
  t.status,
  t.raw_text,
  t.card_text,
  t.source,
  t.parsed_by,
  t.created_at,
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object('method', ps.method, 'amount', ps.amount, 'paidAt', ps.paid_at)
        order by ps.paid_at, ps.id
      )
      from public.payment_splits ps
      where ps.transaction_id = t.id
    ),
    '[]'::jsonb
  ) as splits
from public.transactions t
left join public.parties p on p.id = t.party_id;

create or replace view public.payments
with (security_invoker = true) as
select
  ps.id,
  ps.shop_id,
  ps.transaction_id,
  t.kind,
  t.party_id,
  ps.method,
  ps.amount,
  ps.paid_at,
  t.status
from public.payment_splits ps
join public.transactions t on t.id = ps.transaction_id;

create or replace view public.purchases
with (security_invoker = true) as
select
  t.id,
  t.shop_id,
  t.party_id as supplier_id,
  p.name as supplier_name,
  t.total,
  t.status,
  t.bill_ref,
  t.raw_text,
  t.card_text,
  t.source,
  t.created_at
from public.transactions t
left join public.parties p on p.id = t.party_id
where t.kind = 'purchase';

create or replace view public.supplier_orders
with (security_invoker = true) as
select
  o.id,
  o.shop_id,
  o.supplier_id,
  p.name as supplier_name,
  o.status,
  o.sent_at,
  o.received_at,
  o.bill_total,
  o.notes,
  o.created_at
from public.orders o
join public.parties p on p.id = o.supplier_id;

create or replace view public.shop_memory
with (security_invoker = true) as
select
  c.id,
  c.shop_id,
  c.raw_text,
  c.wrong_json,
  c.fixed_json,
  c.layer,
  c.learned_aliases,
  c.created_at
from public.corrections c;

-- 4. Daily summary view (Asia/Kolkata IST dates)
create or replace view public.day_summary
with (security_invoker = true) as
with tx_ist as (
  select
    t.id,
    t.shop_id,
    t.kind,
    t.total,
    (t.created_at at time zone 'Asia/Kolkata')::date as summary_date
  from public.transactions t
  where t.status = 'active'
),
tx_counts as (
  select
    shop_id,
    summary_date,
    count(*)::int as entries,
    coalesce(sum(total) filter (where kind = 'payment_in'), 0)::numeric(12,2) as udhaar_back,
    coalesce(sum(total) filter (where kind = 'purchase'), 0)::numeric(12,2) as purchases_total,
    coalesce(sum(total) filter (where kind = 'payment_out'), 0)::numeric(12,2) as payments_out_total
  from tx_ist
  group by shop_id, summary_date
),
split_totals as (
  select
    ti.shop_id,
    ti.summary_date,
    coalesce(sum(ps.amount) filter (where ti.kind in ('sale', 'payment_in') and ps.method = 'upi'), 0)::numeric(12,2) as upi,
    coalesce(sum(ps.amount) filter (where ti.kind in ('sale', 'payment_in') and ps.method = 'cash'), 0)::numeric(12,2) as cash,
    coalesce(sum(ps.amount) filter (where ti.kind in ('sale', 'payment_in') and ps.method = 'card'), 0)::numeric(12,2) as card,
    coalesce(sum(ps.amount) filter (where ti.kind = 'sale' and ps.method = 'udhaar'), 0)::numeric(12,2) as udhaar_given
  from tx_ist ti
  left join public.payment_splits ps on ps.transaction_id = ti.id
  group by ti.shop_id, ti.summary_date
)
select
  tc.shop_id,
  tc.summary_date,
  coalesce(st.upi, 0)::numeric(12,2) as upi,
  coalesce(st.cash, 0)::numeric(12,2) as cash,
  coalesce(st.card, 0)::numeric(12,2) as card,
  (coalesce(st.upi, 0) + coalesce(st.cash, 0) + coalesce(st.card, 0))::numeric(12,2) as total,
  coalesce(st.udhaar_given, 0)::numeric(12,2) as udhaar_given,
  tc.udhaar_back,
  tc.purchases_total,
  tc.payments_out_total,
  tc.entries
from tx_counts tc
left join split_totals st
  on st.shop_id = tc.shop_id and st.summary_date = tc.summary_date;

-- 5. Reorder-cycle stats view (purchase + khatam rhythm)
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

-- 6. Supplier price comparison view (latest buy price per item & supplier)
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
where ph.side = 'buy'
order by ph.shop_id, ph.item_id, ph.supplier_id, ph.at desc;

-- 7. Monthly analytics view
create or replace view public.monthly_analytics
with (security_invoker = true) as
select
  t.shop_id,
  date_trunc('month', t.created_at at time zone 'Asia/Kolkata')::date as month_start,
  count(*) filter (where t.status = 'active')::int as active_entries,
  count(*) filter (where t.status = 'undone')::int as undone_entries,
  coalesce(sum(t.total) filter (where t.status = 'active' and t.kind = 'sale'), 0)::numeric(12,2) as sales_total,
  coalesce(sum(t.total) filter (where t.status = 'active' and t.kind = 'payment_in'), 0)::numeric(12,2) as collections_total,
  coalesce(sum(t.total) filter (where t.status = 'active' and t.kind = 'purchase'), 0)::numeric(12,2) as purchases_total,
  coalesce(sum(t.total) filter (where t.status = 'active' and t.kind = 'payment_out'), 0)::numeric(12,2) as payments_out_total,
  count(*) filter (where t.status = 'active' and t.parsed_by = 'L1')::int as l1_count,
  count(*) filter (where t.status = 'active' and t.parsed_by = 'L2')::int as l2_count,
  count(*) filter (where t.status = 'active' and t.parsed_by = 'L3')::int as l3_count
from public.transactions t
group by t.shop_id, date_trunc('month', t.created_at at time zone 'Asia/Kolkata')::date;
