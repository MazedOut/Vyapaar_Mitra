-- OWNER: Ananya (supabase). Written by Yash's agent for the learning task (19 Dec 2026), logged in BUGS.md.
-- Learning the shop's language: one row per (shop, field, phrase, corrected value), counted.
-- 1 correction = a suggestion on the card; 2 identical corrections = trusted by the parser (packages/core/src/learned.ts).
-- Safe to run more than once.

alter table public.corrections
  add column if not exists raw_phrase text,
  add column if not exists field text,
  add column if not exists wrong_value text,
  add column if not exists corrected_value text,
  add column if not exists count integer not null default 1,
  add column if not exists last_used timestamptz not null default now();

alter table public.corrections drop constraint if exists corrections_field_check;
alter table public.corrections
  add constraint corrections_field_check check (field is null or field in ('party', 'item', 'qty', 'unit', 'amount'));
alter table public.corrections drop constraint if exists corrections_count_check;
alter table public.corrections add constraint corrections_count_check check (count >= 1);

-- one learned row per shop + field + phrase + value (older v1.1 rows have field = null and are left alone)
create unique index if not exists uq_corrections_learned
  on public.corrections (shop_id, field, raw_phrase, corrected_value)
  where field is not null;
create index if not exists idx_corrections_shop_field on public.corrections (shop_id, field) where field is not null;

-- RLS per shop: select/insert existed (004); counting needs update, still limited to the caller's shop.
drop policy if exists corrections_update on public.corrections;
create policy corrections_update on public.corrections
  for update using (public.can_access_shop(shop_id)) with check (public.can_access_shop(shop_id));
grant select, insert, update on public.corrections to anon, authenticated;

-- Count one field correction atomically; returns the row's new count.
create or replace function public.record_correction(
  p_shop_id uuid,
  p_raw_text text,
  p_raw_phrase text,
  p_field text,
  p_wrong_value text,
  p_corrected_value text,
  p_wrong jsonb,
  p_fixed jsonb,
  p_layer text
)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_phrase text := lower(trim(p_raw_phrase));
  v_count integer;
begin
  if not public.can_access_shop(p_shop_id) then
    raise exception 'record_correction: no access to shop %', p_shop_id using errcode = '42501';
  end if;
  if v_phrase is null or v_phrase = '' or p_corrected_value is null or p_corrected_value = '' then
    raise exception 'record_correction: phrase and corrected value are required' using errcode = '22023';
  end if;

  insert into public.corrections
    (shop_id, raw_text, wrong_json, fixed_json, layer, raw_phrase, field, wrong_value, corrected_value, count, last_used)
  values
    (p_shop_id, p_raw_text, p_wrong, p_fixed, coalesce(p_layer, 'L1'), v_phrase, p_field, p_wrong_value, p_corrected_value, 1, now())
  on conflict (shop_id, field, raw_phrase, corrected_value) where field is not null
  do update set
    count = public.corrections.count + 1,
    last_used = now(),
    raw_text = excluded.raw_text,
    wrong_json = excluded.wrong_json,
    fixed_json = excluded.fixed_json,
    wrong_value = excluded.wrong_value,
    layer = excluded.layer
  returning count into v_count;

  return v_count;
end;
$$;

grant execute on function public.record_correction(uuid, text, text, text, text, text, jsonb, jsonb, text) to anon, authenticated;
