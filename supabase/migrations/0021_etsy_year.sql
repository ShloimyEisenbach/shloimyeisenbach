-- Keep a full year of Etsy orders instead of 180 days, and copy in the older ones. Needs 0018.
-- Safe to run before or after the site is updated, and safe to run twice.
-- The normal copy (0018) follows changes of the last 180 days. Older orders are read separately, newest first:
-- history_until is how far back that has got (orders placed before it are still to be copied), and null means finished.
-- The default starts it a day inside the 180 days, for the order copy that exists now and for any later one.
alter table public.etsy_sync_status add column if not exists history_until bigint default extract(epoch from now() - interval '179 days')::bigint;
alter table public.etsy_sync_status add column if not exists history_offset int not null default 0;

-- As in 0018, plus where the older orders continue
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
    'history_until', s.history_until, 'history_offset', s.history_offset,
    'listings_state', s.listings_state, 'listings_offset', s.listings_offset);
end $$;

-- Add or update orders. Only for the two functions below.
create or replace function public.etsy_put_orders(p_rows jsonb) returns void
language sql security definer set search_path = public as $$
  insert into etsy_orders (receipt_id, status, is_paid, is_shipped, ship_country, currency, grand_total, subtotal, shipping_total, tax_total, discount_total, item_count, items, ordered_at, updated_at, ship_by, synced_at)
  select receipt_id, status, is_paid, is_shipped, ship_country, currency, grand_total, subtotal, shipping_total, tax_total, discount_total, item_count, items, ordered_at, updated_at, ship_by, now()
    from jsonb_populate_recordset(null::etsy_orders, p_rows)
  on conflict (receipt_id) do update set
    status = excluded.status, is_paid = excluded.is_paid, is_shipped = excluded.is_shipped,
    ship_country = excluded.ship_country, currency = excluded.currency, grand_total = excluded.grand_total, subtotal = excluded.subtotal,
    shipping_total = excluded.shipping_total, tax_total = excluded.tax_total, discount_total = excluded.discount_total,
    item_count = excluded.item_count, items = excluded.items, ordered_at = excluded.ordered_at, updated_at = excluded.updated_at,
    ship_by = excluded.ship_by, synced_at = excluded.synced_at;
$$;

-- As in 0018, but orders are kept for 370 days (a year and a few days to spare); older ones stay on Etsy
create or replace function public.etsy_sync_save_orders(p_run uuid, p_rows jsonb, p_since bigint, p_offset int, p_done boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update etsy_sync_status set orders_since = p_since, orders_offset = p_offset,
    orders_checked_at = case when p_done then last_run_at else orders_checked_at end
    where run_id = p_run;
  if not found then return false; end if;
  perform etsy_put_orders(p_rows);
  if p_done then delete from etsy_orders where ordered_at < now() - interval '370 days'; end if;
  return true;
end $$;

-- Save one page of older orders together with the place to continue from (null when there are no more).
create or replace function public.etsy_sync_save_history(p_run uuid, p_rows jsonb, p_until bigint, p_offset int) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update etsy_sync_status set history_until = p_until, history_offset = p_offset where run_id = p_run;
  if not found then return false; end if;
  perform etsy_put_orders(p_rows);
  return true;
end $$;

revoke all on function public.etsy_put_orders(jsonb) from public, anon, authenticated;
revoke all on function public.etsy_sync_begin(bigint) from public, anon, authenticated;
revoke all on function public.etsy_sync_save_orders(uuid, jsonb, bigint, int, boolean) from public, anon, authenticated;
revoke all on function public.etsy_sync_save_history(uuid, jsonb, bigint, int) from public, anon, authenticated;
grant execute on function public.etsy_sync_begin(bigint) to service_role;
grant execute on function public.etsy_sync_save_orders(uuid, jsonb, bigint, int, boolean) to service_role;
grant execute on function public.etsy_sync_save_history(uuid, jsonb, bigint, int) to service_role;
