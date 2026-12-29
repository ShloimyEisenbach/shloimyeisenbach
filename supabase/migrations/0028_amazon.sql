-- The Nestl Amazon dashboard on shop.shloimyeisenbach.com: products, competitors, daily results and the sync's state.
-- Needs 0001. Safe to run again. The owner only: Etsy managers can't see any of this.
-- Money is in whole hundredths of a US dollar. An empty value means Amazon didn't give one; it is never stored as 0.

-- ───────── Keys: only the site's server (secret key) can open these two tables, not even the owner's browser ─────────
create table if not exists public.amazon_connection (
  kind text primary key check (kind in ('seller', 'ads')),
  client_id text not null,
  client_secret text not null,
  refresh_token text,                 -- empty for 'ads' until the owner has approved access at Amazon
  refresh_expires_at timestamptz,     -- Amazon Ads asks for a new approval after a year
  access_token text,
  access_expires_at timestamptz,
  account_id text,                    -- 'ads': the advertising profile
  account_name text,
  needs_reconnect boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.amazon_sign_ins (
  state_hash text primary key check (state_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null
);
alter table public.amazon_connection enable row level security;
alter table public.amazon_sign_ins enable row level security;
revoke all on public.amazon_connection, public.amazon_sign_ins from public, anon, authenticated;
grant select, insert, update, delete on public.amazon_connection, public.amazon_sign_ins to service_role;

-- ───────── What to follow: up to 5 products, and up to 3 competitors for each ─────────
create table if not exists public.amazon_products (
  asin text primary key check (asin ~ '^[A-Z0-9]{10}$'),
  slot int not null check (slot between 1 and 5),
  name text not null check (length(name) between 1 and 60),
  target_acos numeric(6, 2) check (target_acos > 0 and target_acos <= 1000),
  constraint amazon_products_slot unique (slot) deferrable initially deferred
);
create table if not exists public.amazon_competitors (
  id uuid primary key default gen_random_uuid(),
  product text not null references public.amazon_products(asin) on delete cascade,
  slot int not null check (slot between 1 and 3),
  asin text not null check (asin ~ '^[A-Z0-9]{10}$'),
  name text not null default '' check (length(name) <= 60),
  unique (product, slot),
  unique (product, asin)
);

-- ───────── Results: one row per day and ASIN, so a day from an upload and from the sync is never counted twice ─────────
create table if not exists public.amazon_sales (
  day date not null,
  asin text not null check (asin ~ '^[A-Z0-9]{10}$'),
  sales bigint, units int, sessions int, usp numeric(8, 2),
  primary key (day, asin)
);
create table if not exists public.amazon_ads (
  day date not null,
  asin text not null check (asin ~ '^[A-Z0-9]{10}$'),
  spend bigint, sales bigint,
  primary key (day, asin)
);
-- Which days are in, where they came from, and a fingerprint that recognizes the same upload
create table if not exists public.amazon_days (
  kind text not null check (kind in ('sales', 'ads')),
  day date not null check (day >= '2020-01-01'),
  source text not null check (source in ('sync', 'upload')),
  window_days int,                    -- ads: how many days after a click a sale still counts
  hash text,
  saved_at timestamptz not null default now(),
  primary key (kind, day)
);
-- Featured Offer price per New York day. Kept for good.
create table if not exists public.amazon_prices (
  day date not null check (day >= '2020-01-01'),
  asin text not null check (asin ~ '^[A-Z0-9]{10}$'),
  price bigint check (price > 0),     -- empty: Amazon shows no Featured Offer
  shipping bigint check (shipping >= 0), -- empty: Amazon didn't give it
  coupon_type text check (coupon_type in ('percent', 'amount')),
  coupon numeric(10, 2) check (coupon > 0),
  source text not null check (source in ('sync', 'upload', 'typed')),
  checked_at timestamptz not null default now(),
  primary key (day, asin),
  check ((coupon is null) = (coupon_type is null))
);
create table if not exists public.amazon_done (
  task text primary key check (length(task) <= 200),
  done_at timestamptz not null default now()
);

-- ───────── The sync: each source has its own row, so one that fails never holds up the others ─────────
create table if not exists public.amazon_sync (
  source text primary key check (source in ('sales', 'ads', 'prices')),
  run_day date,                       -- the New York day this run is for
  state text not null default 'idle' check (state in ('idle', 'working', 'failed', 'done')),
  job jsonb not null default '{}',    -- where to continue
  tries int not null default 0,
  next_try_at timestamptz,
  lease uuid, lease_until timestamptz, -- one try at a time
  last_try_at timestamptz,
  last_success_at timestamptz,        -- real results were received and saved
  verified_at timestamptz,            -- a real request to Amazon was accepted
  last_error text,
  note text
);
insert into public.amazon_sync (source) values ('sales'), ('ads'), ('prices') on conflict do nothing;

do $$ declare t text; begin
  foreach t in array array['amazon_products', 'amazon_competitors', 'amazon_sales', 'amazon_ads', 'amazon_days', 'amazon_prices', 'amazon_done', 'amazon_sync'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('drop policy if exists "owner only" on public.%I', t);
    if t = 'amazon_sync' then
      execute format('grant select on public.%I to authenticated', t);
      execute format('create policy "owner only" on public.%I for select to authenticated using ((select public.is_admin()))', t);
    else
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
      execute format('create policy "owner only" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    end if;
  end loop;
end $$;

-- Replaces whole days in one go. Runs with the caller's own rights, so the rules above decide who may use it.
create or replace function public.amazon_save(p_kind text, p_days date[], p_rows jsonb, p_source text, p_window int default null, p_hashes jsonb default '{}') returns void
language plpgsql security invoker set search_path = public as $$
begin
  if p_kind = 'sales' then
    delete from amazon_sales where day = any(p_days);
    insert into amazon_sales (day, asin, sales, units, sessions, usp)
      select day, asin, sales, units, sessions, usp from jsonb_populate_recordset(null::amazon_sales, p_rows) where day = any(p_days);
  elsif p_kind = 'ads' then
    delete from amazon_ads where day = any(p_days);
    insert into amazon_ads (day, asin, spend, sales)
      select day, asin, spend, sales from jsonb_populate_recordset(null::amazon_ads, p_rows) where day = any(p_days);
  else raise exception 'Unknown kind';
  end if;
  insert into amazon_days (kind, day, source, window_days, hash, saved_at)
    select p_kind, d, p_source, p_window, p_hashes ->> d::text, now() from unnest(p_days) d
  on conflict (kind, day) do update set source = excluded.source, window_days = excluded.window_days, hash = excluded.hash, saved_at = excluded.saved_at;
end $$;
revoke all on function public.amazon_save(text, date[], jsonb, text, int, jsonb) from public, anon;
grant execute on function public.amazon_save(text, date[], jsonb, text, int, jsonb) to authenticated, service_role;

-- Replaces the product list in one go, and keeps the competitors of products that stay.
create or replace function public.amazon_set_products(p_rows jsonb) returns void
language plpgsql security invoker set search_path = public as $$
begin
  delete from amazon_products where asin not in (select r ->> 'asin' from jsonb_array_elements(p_rows) r);
  insert into amazon_products (asin, slot, name, target_acos)
    select r ->> 'asin', n, r ->> 'name', (r ->> 'target_acos')::numeric from jsonb_array_elements(p_rows) with ordinality x(r, n)
  on conflict (asin) do update set slot = excluded.slot, name = excluded.name, target_acos = excluded.target_acos;
end $$;
revoke all on function public.amazon_set_products(jsonb) from public, anon;
grant execute on function public.amazon_set_products(jsonb) to authenticated;
