-- Apply after 007. All new operations are server-only.
begin;
alter table public.parties add column if not exists archived_at timestamptz;
create table if not exists public.customer_invites (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id),
  party_id uuid not null references public.parties(id),
  code_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists invites_by_customer on public.customer_invites(shop_id, party_id, created_at desc);
alter table public.customer_invites enable row level security;
revoke all on public.customer_invites from public, anon, authenticated;
grant select, insert, update, delete on public.customer_invites to service_role;

create or replace function public.setup_shop_pin_once(p_shop uuid, p_pin text)
returns boolean language plpgsql set search_path = public, extensions as $$
begin
  perform 1 from public.shops where id = p_shop for update;
  if not found or exists(select 1 from public.shop_secrets where shop_id = p_shop and owner_pin_hash is not null)
    then return false; end if;
  return public.set_owner_pin(p_shop, null, p_pin) = 'ok';
end;
$$;

create or replace function public.create_shop_customer(p_shop uuid, p_name text, p_phone text, p_limit numeric)
returns uuid language plpgsql set search_path = public as $$
declare new_id uuid;
begin
  perform 1 from public.shops where id = p_shop for update;
  if char_length(trim(p_name)) not between 2 and 60 or p_phone !~ '^91[6-9][0-9]{9}$' then
    raise exception 'Invalid customer';
  end if;
  if exists(select 1 from public.parties where shop_id=p_shop and type='customer'
    and (lower(trim(name))=lower(trim(p_name)) or right(regexp_replace(phone,'[^0-9]','','g'),10)=right(p_phone,10)))
    then return null; end if;
  insert into public.parties(shop_id,type,name,phone,credit_limit,aliases)
    values(p_shop,'customer',trim(p_name),p_phone,p_limit,array[lower(trim(p_name))]) returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.shop_customer_list(p_shop uuid, p_status text)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',b.id,'name',b.name,'phone',b.phone,'type',b.type,'creditLimit',b.credit_limit,
    'balance',b.balance,'oldestDue',b.oldest_due,'lastActivityAt',b.last_activity_at,
    'archived',p.archived_at is not null,
    'inviteState',case when i.id is null then 'none' when i.used_at is not null then 'used'
      when i.expires_at <= now() then 'expired' else 'pending' end
  )) order by b.name), '[]'::jsonb)
  from public.party_balances b join public.parties p on p.id=b.id
  left join lateral (select id,used_at,expires_at from public.customer_invites
    where shop_id=p_shop and party_id=b.id order by created_at desc limit 1) i on true
  where b.shop_id=p_shop and b.type='customer'
    and (p_status='all' or (p.archived_at is not null)=(p_status='archived'));
$$;
revoke all on function public.setup_shop_pin_once(uuid,text), public.create_shop_customer(uuid,text,text,numeric),
  public.shop_customer_list(uuid,text) from public, anon, authenticated;
grant execute on function public.setup_shop_pin_once(uuid,text), public.create_shop_customer(uuid,text,text,numeric),
  public.shop_customer_list(uuid,text) to service_role;
commit;
