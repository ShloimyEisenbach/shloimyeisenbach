-- Etsy orders and listings, copied in by the site's server every 10 minutes (functions/_etsy-sync.ts).
-- Only the admin can read them, and only the server can write them. Needs 0017 (the Etsy connection).
-- Buyer names, email addresses, street addresses and messages are deliberately not stored.
-- Etsy's API terms limit how old shown data may be: 6 hours for listings, 24 hours for everything else.
-- The read rules below enforce that, so out-of-date rows are hidden until the next successful sync.
-- All amounts are whole hundredths of the currency (1234 = 12.34).

create table if not exists public.etsy_sync_status (
  id boolean primary key default true check (id), -- one row only
  shop_id bigint not null,
  last_run_at timestamptz,
  last_error text,
  orders_checked_at timestamptz,    -- last time every order change up to that moment had been copied
  listings_checked_at timestamptz,  -- last time a full pass over the listings finished
  -- Where the next run continues
  orders_since bigint not null default 0,
  orders_offset int not null default 0,
  listings_state text not null default 'active',
  listings_offset int not null default 0,
  listings_pass_at timestamptz not null default now(),
  listings_prev_pass_at timestamptz,
  -- One run at a time
  run_id uuid,
  run_until timestamptz
);

create table if not exists public.etsy_orders (
  receipt_id bigint primary key,
  status text not null default '',
  is_paid boolean not null default false,
  is_shipped boolean not null default false,
  ship_country text,
  currency text not null default '',
  grand_total bigint not null default 0,
  subtotal bigint not null default 0,
  shipping_total bigint not null default 0,
  tax_total bigint not null default 0,
  discount_total bigint not null default 0,
  item_count int not null default 0,
  items jsonb not null default '[]',
  ordered_at timestamptz not null,
  updated_at timestamptz not null,
  ship_by timestamptz,
  synced_at timestamptz not null default now()
);
create index if not exists etsy_orders_ordered on public.etsy_orders (ordered_at desc);

create table if not exists public.etsy_listings (
  listing_id bigint primary key,
  title text not null default '',
  state text not null,
  quantity int not null default 0,
  price bigint not null default 0,
  currency text not null default '',
  url text,
  image_url text,
  skus text[] not null default '{}',
  views int not null default 0,
  favorites int not null default 0,
  created_at timestamptz,
  updated_at timestamptz,
  ends_at timestamptz,
  synced_at timestamptz not null default now()
);
create index if not exists etsy_listings_state on public.etsy_listings (state, updated_at desc);

alter table public.etsy_sync_status enable row level security;
alter table public.etsy_orders enable row level security;
alter table public.etsy_listings enable row level security;
revoke all on public.etsy_sync_status, public.etsy_orders, public.etsy_listings from anon, authenticated;
grant select on public.etsy_sync_status, public.etsy_orders, public.etsy_listings to authenticated;

drop policy if exists "admin reads etsy sync status" on public.etsy_sync_status;
create policy "admin reads etsy sync status" on public.etsy_sync_status for select to authenticated using (public.is_admin());
drop policy if exists "admin reads fresh etsy orders" on public.etsy_orders;
create policy "admin reads fresh etsy orders" on public.etsy_orders for select to authenticated using (
  public.is_admin() and (synced_at > now() - interval '24 hours'
    or exists (select 1 from public.etsy_sync_status s where s.orders_checked_at > now() - interval '24 hours')));
drop policy if exists "admin reads fresh etsy listings" on public.etsy_listings;
create policy "admin reads fresh etsy listings" on public.etsy_listings for select to authenticated using (
  public.is_admin() and synced_at > now() - interval '6 hours');

-- Remove everything copied from Etsy (used on disconnect, and when a different shop is connected).
-- A run that is still going loses its run_id, so it can't put anything back.
create or replace function public.etsy_clear_synced() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from etsy_sync_status where true;
  delete from etsy_orders where true;
  delete from etsy_listings where true;
end $$;

-- Start a run: returns where to continue, or null when another run is still going or this shop was just disconnected.
create or replace function public.etsy_sync_begin(p_shop bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s etsy_sync_status;
begin
  if not exists (select 1 from etsy_connection where shop_id = p_shop) then return null; end if;
  if exists (select 1 from etsy_sync_status where shop_id <> p_shop) then perform etsy_clear_synced(); end if;
  insert into etsy_sync_status (shop_id) values (p_shop) on conflict (id) do nothing;
  update etsy_sync_status set run_id = gen_random_uuid(), run_until = now() + interval '5 minutes', last_run_at = now()
    where shop_id = p_shop and (run_until is null or run_until < now())
    returning * into s;
  if not found then return null; end if;
  return jsonb_build_object('run', s.run_id, 'orders_since', s.orders_since, 'orders_offset', s.orders_offset,
    'listings_state', s.listings_state, 'listings_offset', s.listings_offset);
end $$;

-- Save one page of orders together with the place to continue from. Returns false when the run is no longer valid.
create or replace function public.etsy_sync_save_orders(p_run uuid, p_rows jsonb, p_since bigint, p_offset int, p_done boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update etsy_sync_status set orders_since = p_since, orders_offset = p_offset,
    orders_checked_at = case when p_done then last_run_at else orders_checked_at end
    where run_id = p_run;
  if not found then return false; end if;
  insert into etsy_orders (receipt_id, status, is_paid, is_shipped, ship_country, currency, grand_total, subtotal, shipping_total, tax_total, discount_total, item_count, items, ordered_at, updated_at, ship_by, synced_at)
  select receipt_id, status, is_paid, is_shipped, ship_country, currency, grand_total, subtotal, shipping_total, tax_total, discount_total, item_count, items, ordered_at, updated_at, ship_by, now()
    from jsonb_populate_recordset(null::etsy_orders, p_rows)
  on conflict (receipt_id) do update set
    status = excluded.status, is_paid = excluded.is_paid, is_shipped = excluded.is_shipped,
    ship_country = excluded.ship_country, currency = excluded.currency, grand_total = excluded.grand_total, subtotal = excluded.subtotal,
    shipping_total = excluded.shipping_total, tax_total = excluded.tax_total, discount_total = excluded.discount_total,
    item_count = excluded.item_count, items = excluded.items, ordered_at = excluded.ordered_at, updated_at = excluded.updated_at,
    ship_by = excluded.ship_by, synced_at = excluded.synced_at;
  -- Keep 180 days of orders (the dashboard compares 12 weeks with the 12 before); older ones stay on Etsy
  if p_done then delete from etsy_orders where ordered_at < now() - interval '180 days'; end if;
  return true;
end $$;

-- Save one page of listings together with the place to continue from.
create or replace function public.etsy_sync_save_listings(p_run uuid, p_rows jsonb, p_state text, p_offset int, p_done boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update etsy_sync_status set listings_state = p_state, listings_offset = p_offset where run_id = p_run;
  if not found then return false; end if;
  insert into etsy_listings (listing_id, title, state, quantity, price, currency, url, image_url, skus, views, favorites, created_at, updated_at, ends_at, synced_at)
  select listing_id, title, state, quantity, price, currency, url, image_url, skus, views, favorites, created_at, updated_at, ends_at, now()
    from jsonb_populate_recordset(null::etsy_listings, p_rows)
  on conflict (listing_id) do update set
    title = excluded.title, state = excluded.state, quantity = excluded.quantity, price = excluded.price, currency = excluded.currency,
    url = excluded.url, image_url = excluded.image_url, skus = excluded.skus, views = excluded.views, favorites = excluded.favorites,
    created_at = excluded.created_at, updated_at = excluded.updated_at, ends_at = excluded.ends_at, synced_at = excluded.synced_at;
  if p_done then
    -- Gone from Etsy: not seen in this pass or the one before (a listing that moves mid-pass can be missed once)
    delete from etsy_listings l using etsy_sync_status s where l.synced_at < s.listings_prev_pass_at;
    update etsy_sync_status set listings_checked_at = now(), listings_prev_pass_at = listings_pass_at, listings_pass_at = now() where run_id = p_run;
  end if;
  return true;
end $$;

create or replace function public.etsy_sync_finish(p_run uuid, p_error text) returns void
language sql security definer set search_path = public as $$
  update etsy_sync_status set run_id = null, run_until = null, last_error = left(p_error, 300) where run_id = p_run;
$$;

revoke all on function public.etsy_clear_synced() from public, anon, authenticated;
revoke all on function public.etsy_sync_begin(bigint) from public, anon, authenticated;
revoke all on function public.etsy_sync_save_orders(uuid, jsonb, bigint, int, boolean) from public, anon, authenticated;
revoke all on function public.etsy_sync_save_listings(uuid, jsonb, text, int, boolean) from public, anon, authenticated;
revoke all on function public.etsy_sync_finish(uuid, text) from public, anon, authenticated;
grant execute on function public.etsy_clear_synced() to service_role;
grant execute on function public.etsy_sync_begin(bigint) to service_role;
grant execute on function public.etsy_sync_save_orders(uuid, jsonb, bigint, int, boolean) to service_role;
grant execute on function public.etsy_sync_save_listings(uuid, jsonb, text, int, boolean) to service_role;
grant execute on function public.etsy_sync_finish(uuid, text) to service_role;
