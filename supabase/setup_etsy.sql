-- The Etsy dashboard's database: everything after 0018, in one go (migrations 0019 to 0026).
-- Paste all of it into Supabase → SQL Editor → New query, then press Run. If Supabase warns about "destructive operations", that is
-- expected: some rules are replaced by their new version. Your orders, listings, managers and Etsy connection stay as they are.
-- All or nothing: if anything fails, nothing is changed. Safe to run more than once, and whether or not 0019 was already run.
-- Made by scripts/combine-etsy-sql.sh from supabase/migrations. Don't edit it here.
begin;
set local lock_timeout = '15s'; -- if a sync is busy right now, stop instead of waiting. Then just run it again.
do $$ begin
  if to_regclass('public.etsy_connection') is null then raise exception 'Nothing was changed. Run 0017_etsy_connection.sql first, then 0018_etsy_sync.sql, then this again.'; end if;
  if to_regclass('public.etsy_sync_status') is null or to_regprocedure('public.etsy_sync_begin(bigint)') is null then raise exception 'Nothing was changed. Run 0018_etsy_sync.sql first, then this again.'; end if;
end $$;

-- ===== 0019_etsy_managers =====
-- People who may use the Etsy dashboard without being the site's admin. Needs 0017 and 0018.
-- A manager is NOT an admin: is_admin() stays false for them, so every other admin rule keeps them out.
-- Only the site's server writes this table, after checking that the caller is the admin (functions/api/admin-etsy-managers.ts).
create table if not exists public.etsy_managers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  can_edit boolean not null default false, -- false: look only. true: may also change listings
  added_at timestamptz not null default now()
);
alter table public.etsy_managers enable row level security;
revoke all on public.etsy_managers from public, anon, authenticated;
grant select on public.etsy_managers to authenticated;
grant select, insert, update, delete on public.etsy_managers to service_role;
drop policy if exists "admin reads etsy managers" on public.etsy_managers;
create policy "admin reads etsy managers" on public.etsy_managers for select to authenticated using (public.is_admin());

-- What the signed-in person may do with the Etsy shop: 'owner', 'editor', 'viewer', or null for no access.
-- Someone paused or banned gets null right away, and so does someone who turned on a login code and hasn't entered it.
create or replace function public.etsy_role() returns text
language sql stable security definer set search_path = public, auth as $$
  select case when public.is_admin() then 'owner' else (
    select case when m.can_edit then 'editor' else 'viewer' end
    from etsy_managers m join auth.users u on u.id = m.user_id
    where m.user_id = auth.uid() and (u.banned_until is null or u.banned_until < now())
      and (not exists (select 1 from auth.mfa_factors f where f.user_id = m.user_id and f.status = 'verified')
        or coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2')
  ) end
$$;
revoke all on function public.etsy_role() from public, anon;
grant execute on function public.etsy_role() to authenticated;

-- The rules from 0018, now for managers too. How old the shown data may be stays the same.
drop policy if exists "admin reads etsy sync status" on public.etsy_sync_status;
drop policy if exists "etsy team reads sync status" on public.etsy_sync_status;
create policy "etsy team reads sync status" on public.etsy_sync_status for select to authenticated using ((select public.etsy_role()) is not null);
drop policy if exists "admin reads fresh etsy orders" on public.etsy_orders;
drop policy if exists "etsy team reads fresh orders" on public.etsy_orders;
create policy "etsy team reads fresh orders" on public.etsy_orders for select to authenticated using (
  (select public.etsy_role()) is not null and (synced_at > now() - interval '24 hours'
    or exists (select 1 from public.etsy_sync_status s where s.orders_checked_at > now() - interval '24 hours')));
drop policy if exists "admin reads fresh etsy listings" on public.etsy_listings;
drop policy if exists "etsy team reads fresh listings" on public.etsy_listings;
create policy "etsy team reads fresh listings" on public.etsy_listings for select to authenticated using (
  (select public.etsy_role()) is not null and synced_at > now() - interval '6 hours');

-- For the server, before inviting: is there already an account with this email, and is the address confirmed?
create or replace function public.etsy_invite_lookup(p_email text) returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select jsonb_build_object('id', u.id, 'confirmed', u.email_confirmed_at is not null,
    'admin', exists (select 1 from admin_profiles a where a.user_id = u.id))
  from auth.users u where lower(u.email) = lower(p_email) limit 1
$$;
revoke all on function public.etsy_invite_lookup(text) from public, anon, authenticated;
grant execute on function public.etsy_invite_lookup(text) to service_role;


-- ===== 0020_etsy_edit_log =====
-- A record of every listing edit sent to Etsy from this site: who, what and when. Needs 0017, 0018 and 0019.
-- Only the site's server writes it (functions/_etsy-listings.ts), and only the owner can read it. Kept for a year.
-- The server also uses it to limit how far managers can move a price within a day.
create table if not exists public.etsy_edits (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,                     -- not linked to the account, so the record outlives it
  email text not null default '',
  by_owner boolean not null default false,
  listing_id bigint not null,
  listing_title text not null default '',
  title_from text, title_to text,
  price_from bigint, price_to bigint, -- hundredths, like etsy_listings
  quantity_from int, quantity_to int,
  currency text not null default '',
  -- sent: no result recorded. partly: price and stock saved, title not. unclear: Etsy didn't confirm.
  outcome text not null default 'sent' check (outcome in ('sent', 'saved', 'partly', 'failed', 'unclear'))
);
create index if not exists etsy_edits_at on public.etsy_edits (at desc);
create index if not exists etsy_edits_listing on public.etsy_edits (listing_id, at desc);
alter table public.etsy_edits enable row level security;
revoke all on public.etsy_edits from public, anon, authenticated;
grant select on public.etsy_edits to authenticated;
grant select, insert, update, delete on public.etsy_edits to service_role;
drop policy if exists "admin reads etsy edits" on public.etsy_edits;
create policy "admin reads etsy edits" on public.etsy_edits for select to authenticated using (public.is_admin());

create or replace function public.etsy_edits_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from etsy_edits where at < now() - interval '1 year';
  return null;
end $$;
revoke all on function public.etsy_edits_trim() from public, anon, authenticated;
drop trigger if exists etsy_edits_trim on public.etsy_edits;
create trigger etsy_edits_trim after insert on public.etsy_edits for each statement execute function public.etsy_edits_trim();

-- For the server: which managers have a login code (authenticator app) turned on.
create or replace function public.etsy_manager_codes() returns setof uuid
language sql stable security definer set search_path = public, auth as $$
  select m.user_id from etsy_managers m
  where exists (select 1 from auth.mfa_factors f where f.user_id = m.user_id and f.status = 'verified')
$$;
revoke all on function public.etsy_manager_codes() from public, anon, authenticated;
grant execute on function public.etsy_manager_codes() to service_role;


-- ===== 0021_etsy_year =====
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


-- ===== 0022_etsy_ads =====
-- What the shop pays Etsy for ads, copied from its payment account by the sync (functions/_etsy-sync.ts). Needs 0017, 0018 and 0019.
-- Etsy's API has no ad views, clicks or sales, only these charges. Until this file has been run, the sync skips ads.
-- Both tables hang off the one row of etsy_sync_status, so etsy_clear_synced() in 0018 (disconnect, or another shop) empties them too.
create table if not exists public.etsy_ads_sync (
  id boolean primary key default true check (id) references public.etsy_sync_status(id) on delete cascade, -- one row only
  checked_at timestamptz,          -- last time every charge up to that moment had been copied
  since bigint not null default 0, -- where the next run continues
  skip int not null default 0
);
create table if not exists public.etsy_ad_charges (
  entry_id bigint primary key,
  sync_id boolean not null default true references public.etsy_sync_status(id) on delete cascade,
  kind text not null check (kind in ('etsy_ads', 'offsite_ads')),
  cost bigint not null,            -- hundredths; below zero when Etsy gave money back
  currency text not null default '',
  reference_id bigint,             -- Offsite Ads: Etsy's number for what the fee is about, normally the order
  charged_at timestamptz not null,
  synced_at timestamptz not null default now()
);

alter table public.etsy_ads_sync enable row level security;
alter table public.etsy_ad_charges enable row level security;
revoke all on public.etsy_ads_sync, public.etsy_ad_charges from public, anon, authenticated;
grant select on public.etsy_ads_sync, public.etsy_ad_charges to authenticated;
grant select on public.etsy_ads_sync, public.etsy_ad_charges to service_role;

-- The owner and managers, like orders. Etsy's terms: nothing shown may be more than 24 hours behind Etsy.
drop policy if exists "etsy team reads ads sync" on public.etsy_ads_sync;
create policy "etsy team reads ads sync" on public.etsy_ads_sync for select to authenticated using ((select public.etsy_role()) is not null);
drop policy if exists "etsy team reads fresh ad charges" on public.etsy_ad_charges;
create policy "etsy team reads fresh ad charges" on public.etsy_ad_charges for select to authenticated using (
  (select public.etsy_role()) is not null and (synced_at > now() - interval '24 hours'
    or exists (select 1 from public.etsy_ads_sync s where s.checked_at > now() - interval '24 hours')));

-- Save the ad charges found so far together with the place to continue from. Returns false when the run is no longer valid.
create or replace function public.etsy_sync_save_ads(p_run uuid, p_rows jsonb, p_since bigint, p_skip int, p_done boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare started timestamptz;
begin
  -- The lock keeps a disconnect from emptying the tables halfway through this save
  select last_run_at into started from etsy_sync_status where run_id = p_run for update;
  if not found then return false; end if;
  insert into etsy_ads_sync (since, skip, checked_at) values (p_since, p_skip, case when p_done then started end)
  on conflict (id) do update set since = excluded.since, skip = excluded.skip, checked_at = coalesce(excluded.checked_at, etsy_ads_sync.checked_at);
  insert into etsy_ad_charges (entry_id, kind, cost, currency, reference_id, charged_at)
  select entry_id, kind, cost, currency, reference_id, charged_at from jsonb_populate_recordset(null::etsy_ad_charges, p_rows)
  on conflict (entry_id) do update set kind = excluded.kind, cost = excluded.cost, currency = excluded.currency,
    reference_id = excluded.reference_id, charged_at = excluded.charged_at, synced_at = now();
  if p_done then delete from etsy_ad_charges where charged_at < now() - interval '180 days'; end if; -- like orders
  return true;
end $$;
revoke all on function public.etsy_sync_save_ads(uuid, jsonb, bigint, int, boolean) from public, anon, authenticated;
grant execute on function public.etsy_sync_save_ads(uuid, jsonb, bigint, int, boolean) to service_role;


-- ===== 0023_etsy_printer =====
-- Emails to the printing company for personalized Etsy orders. Needs 0017 and 0018.
-- Switched off until the owner turns it on, and only for orders placed after that moment. The owner sends each email by hand,
-- because the shipping label has to be added to it.
-- What the buyer asked to have printed, and the shipping label, are never stored: the server reads the text from Etsy
-- when an email is shown or sent, and passes the label straight on.
-- Only the site's server writes these tables (functions/_etsy-printer.ts), and only the owner can read them.
create table if not exists public.etsy_printer_settings (
  id boolean primary key default true check (id), -- one row only
  enabled boolean not null default false,
  enabled_at timestamptz,                         -- older orders are never listed
  printer_email text not null default '',
  reply_to text not null default '',
  note text not null default ''                   -- added to every email
);
insert into public.etsy_printer_settings (id) values (true) on conflict do nothing;

-- One row per personalized order. The primary key and etsy_printer_claim keep an order from being emailed twice by accident.
create table if not exists public.etsy_printer_emails (
  receipt_id bigint primary key,
  -- waiting: for the owner. unclear: it may or may not have been sent. skipped: canceled, or the owner chose not to send it.
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed', 'unclear', 'skipped')),
  ordered_at timestamptz not null,
  problem text,
  sent_to text,
  sent_at timestamptz,
  with_label boolean,
  times_sent int not null default 0,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
-- True once a try ended without a clear answer. Kept through later tries and skips, so sending again always asks first.
alter table public.etsy_printer_emails add column if not exists maybe_sent boolean not null default false;
create index if not exists etsy_printer_emails_ordered on public.etsy_printer_emails (ordered_at desc);

alter table public.etsy_printer_settings enable row level security;
alter table public.etsy_printer_emails enable row level security;
revoke all on public.etsy_printer_settings, public.etsy_printer_emails from public, anon, authenticated;
grant select on public.etsy_printer_settings, public.etsy_printer_emails to authenticated;
grant select, insert, update, delete on public.etsy_printer_settings, public.etsy_printer_emails to service_role;
drop policy if exists "admin reads etsy printer settings" on public.etsy_printer_settings;
create policy "admin reads etsy printer settings" on public.etsy_printer_settings for select to authenticated using (public.is_admin());
drop policy if exists "admin reads etsy printer emails" on public.etsy_printer_emails;
create policy "admin reads etsy printer emails" on public.etsy_printer_emails for select to authenticated using (public.is_admin());

-- Lists new personalized orders. Runs after every sync and when the owner opens the list.
-- Shipped ones count too: buying a label on Etsy marks an order as shipped before the printing company has it.
create or replace function public.etsy_printer_find() returns void
language plpgsql security definer set search_path = public as $$
begin
  update etsy_printer_emails set status = 'unclear', maybe_sent = true, problem = 'The server stopped before it could confirm this email. Check with the printing company before sending it again.'
    where status = 'sending' and claimed_at < now() - interval '10 minutes';
  delete from etsy_printer_emails where ordered_at < now() - interval '180 days';
  insert into etsy_printer_emails (receipt_id, ordered_at)
    select o.receipt_id, o.ordered_at from etsy_orders o join etsy_printer_settings s on s.enabled
    where o.ordered_at >= s.enabled_at and o.ordered_at > now() - interval '180 days' and o.is_paid
      and o.status not in ('canceled', 'fully refunded') and o.items @> '[{"personalized": true}]'
    on conflict (receipt_id) do nothing;
  -- Canceled before it was sent: nothing left to do
  update etsy_printer_emails e set status = 'skipped', problem = 'This order was canceled or refunded.'
    from etsy_orders o where o.receipt_id = e.receipt_id and e.status in ('waiting', 'failed') and o.status in ('canceled', 'fully refunded');
end $$;

-- The owner pressed Send. p_seen and p_times are what their screen showed: false means that changed meanwhile, or it is being sent right now.
create or replace function public.etsy_printer_claim(p_receipt bigint, p_seen text, p_times int) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update etsy_printer_emails set status = 'sending', claimed_at = now(), problem = null
    where receipt_id = p_receipt and status = p_seen and status <> 'sending' and times_sent = p_times
      and exists (select 1 from etsy_printer_settings where enabled);
  return found;
end $$;

-- Records how it went.
create or replace function public.etsy_printer_done(p_receipt bigint, p_status text, p_problem text, p_to text, p_label boolean) returns void
language sql security definer set search_path = public as $$
  update etsy_printer_emails set status = p_status, problem = left(p_problem, 300),
    sent_to = case when p_status = 'sent' then p_to else sent_to end,
    sent_at = case when p_status = 'sent' then now() else sent_at end,
    with_label = case when p_status = 'sent' then p_label else with_label end,
    maybe_sent = maybe_sent or p_status = 'unclear',
    times_sent = times_sent + (p_status = 'sent')::int
    where receipt_id = p_receipt and status = 'sending';
$$;

revoke all on function public.etsy_printer_find() from public, anon, authenticated;
revoke all on function public.etsy_printer_claim(bigint, text, int) from public, anon, authenticated;
revoke all on function public.etsy_printer_done(bigint, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.etsy_printer_find() to service_role;
grant execute on function public.etsy_printer_claim(bigint, text, int) to service_role;
grant execute on function public.etsy_printer_done(bigint, text, text, text, boolean) to service_role;

-- Disconnecting Etsy switches the emails off and removes the order numbers, like the rest of the copied data.
create or replace function public.etsy_printer_forget() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update etsy_printer_settings set enabled = false, enabled_at = null where true;
  delete from etsy_printer_emails where true;
  return null;
end $$;
revoke all on function public.etsy_printer_forget() from public, anon, authenticated;
drop trigger if exists etsy_printer_forget on public.etsy_connection;
create trigger etsy_printer_forget after delete on public.etsy_connection for each statement execute function public.etsy_printer_forget();


-- ===== 0024_etsy_todos =====
-- To-dos for the Etsy team, and workflows that create to-dos by themselves. Needs 0017, 0018 and 0019.
-- Everyone with access to the Etsy dashboard can add, assign, change and tick off to-dos. Only the owner can change workflows.
-- Workflows only ever create or tick off to-dos: nothing here changes the Etsy shop or messages anyone.
-- To stay small, a to-do holds only the number of its order or listing. The dashboard looks up the rest,
-- which also keeps to Etsy's limits on how old shown data may be. Finished to-dos are removed after 90 days.

-- May this account be given work? (The owner, or a manager.)
create or replace function public.etsy_on_team(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admin_profiles where user_id = p_user) or exists (select 1 from etsy_managers where user_id = p_user)
$$;
revoke all on function public.etsy_on_team(uuid) from public, anon, authenticated;

-- The names to choose from when assigning. Managers see only the part of each other's email before the @, and never the owner's.
create or replace function public.etsy_team() returns table (user_id uuid, name text)
language sql stable security definer set search_path = public as $$
  select t.user_id, t.name from (
    select a.user_id, 'Owner' as name, 0 as place from admin_profiles a
    union all
    select m.user_id, split_part(m.email, '@', 1), 1 from etsy_managers m where not exists (select 1 from admin_profiles a where a.user_id = m.user_id)
  ) t where public.etsy_role() is not null order by t.place, t.name
$$;
revoke all on function public.etsy_team() from public, anon;
grant execute on function public.etsy_team() to authenticated;

create table if not exists public.etsy_workflows (
  id bigint generated always as identity primary key,
  -- new_order: a paid order comes in. ship_soon: an order must ship within `amount` days.
  -- low_stock: a listing drops to `amount` or fewer. weekly: on the chosen `days` (1 = Monday … 7 = Sunday).
  kind text not null check (kind in ('new_order', 'ship_soon', 'low_stock', 'weekly')),
  steps text[] not null check (cardinality(steps) between 1 and 8), -- one to-do each
  amount int check (amount between 0 and 999),
  days int[] not null default '{}' check (days <@ array[1, 2, 3, 4, 5, 6, 7]),
  due_days int check (due_days between 0 and 60), -- null: no due date (ship_soon always uses the ship-by date)
  assigned_to uuid references auth.users(id) on delete set null,
  auto_done boolean not null default true, -- tick off by itself once the order has shipped or the stock is back
  tz text not null default 'UTC',          -- the owner's time zone, so "today" is his today
  enabled boolean not null default true,
  since timestamptz not null default now(), -- when it was last switched on; older orders are left alone
  seeded boolean not null default false,    -- low_stock: what was already low when it was switched on has been skipped
  created_at timestamptz not null default now(),
  check (kind not in ('ship_soon', 'low_stock') or amount is not null),
  check (kind <> 'weekly' or cardinality(days) > 0)
);

create table if not exists public.etsy_todos (
  id bigint generated always as identity primary key,
  title text not null check (length(btrim(title)) between 1 and 200),
  notes text not null default '' check (length(notes) <= 2000),
  assigned_to uuid references auth.users(id) on delete set null,
  due_on date,
  receipt_id bigint, -- about this order
  listing_id bigint, -- about this listing
  workflow_id bigint references public.etsy_workflows(id) on delete set null,
  auto_done boolean not null default false,
  created_by uuid, -- null: a workflow made it
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_by uuid -- null on a finished to-do: ticked off by itself
);
create index if not exists etsy_todos_open on public.etsy_todos (due_on) where done_at is null;
create index if not exists etsy_todos_done on public.etsy_todos (done_at) where done_at is not null;
create index if not exists etsy_todos_workflow on public.etsy_todos (workflow_id);

-- What each workflow has already acted on, so it happens once, also after its to-do is deleted.
-- subject: an order number, a listing number, or a day (20261228).
create table if not exists public.etsy_workflow_hits (
  workflow_id bigint not null references public.etsy_workflows(id) on delete cascade,
  subject bigint not null,
  at timestamptz not null default now(),
  primary key (workflow_id, subject)
);

-- Who did what and when is filled in here, so it can't be made up in the browser
create or replace function public.etsy_todo_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.created_by := auth.uid(); new.created_at := now(); new.workflow_id := null; new.auto_done := false; new.done_at := null; new.done_by := null;
    else
      new.created_by := old.created_by; new.created_at := old.created_at; new.auto_done := old.auto_done;
      if new.workflow_id is not null then new.workflow_id := old.workflow_id; end if; -- null: its workflow was deleted
      if new.done_at is null then new.done_by := null;
      elsif old.done_at is null then new.done_at := now(); new.done_by := auth.uid();
      else new.done_at := old.done_at; new.done_by := old.done_by; end if;
    end if;
  end if;
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and not etsy_on_team(new.assigned_to) then
    raise exception 'That person isn’t on the team.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.etsy_todo_guard() from public, anon, authenticated;
drop trigger if exists etsy_todo_guard on public.etsy_todos;
create trigger etsy_todo_guard before insert or update on public.etsy_todos for each row execute function public.etsy_todo_guard();

create or replace function public.etsy_workflow_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.kind <> old.kind then raise exception 'Make a new workflow instead.' using errcode = 'check_violation'; end if;
  if exists (select 1 from unnest(new.steps) s where s is null or length(btrim(s)) not between 1 and 200) then raise exception 'Each to-do needs 1 to 200 characters.' using errcode = 'check_violation'; end if;
  if not exists (select 1 from pg_timezone_names where name = new.tz) then new.tz := 'UTC'; end if;
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and not etsy_on_team(new.assigned_to) then
    raise exception 'That person isn’t on the team.' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' or (new.enabled and not old.enabled) then new.since := now(); new.seeded := false; end if;
  if tg_op = 'UPDATE' and new.amount is distinct from old.amount then new.seeded := false; end if;
  return new;
end $$;
revoke all on function public.etsy_workflow_guard() from public, anon, authenticated;
drop trigger if exists etsy_workflow_guard on public.etsy_workflows;
create trigger etsy_workflow_guard before insert or update on public.etsy_workflows for each row execute function public.etsy_workflow_guard();

-- Low stock: note what is low already, so that switching a workflow on doesn't create a pile of to-dos.
-- Waits until the listings have been copied completely.
create or replace function public.etsy_workflow_seed(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from etsy_sync_status where listings_checked_at is not null) then return; end if;
  update etsy_workflows set seeded = true where id = p_id and kind = 'low_stock' and enabled and not seeded;
  if not found then return; end if;
  insert into etsy_workflow_hits (workflow_id, subject)
    select w.id, l.listing_id from etsy_workflows w join etsy_listings l on l.state in ('active', 'sold_out') and l.quantity <= w.amount where w.id = p_id
    on conflict do nothing;
end $$;
revoke all on function public.etsy_workflow_seed(bigint) from public, anon, authenticated;
create or replace function public.etsy_workflow_saved() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'low_stock' and new.enabled and not new.seeded then perform etsy_workflow_seed(new.id); end if;
  return null;
end $$;
revoke all on function public.etsy_workflow_saved() from public, anon, authenticated;
drop trigger if exists etsy_workflow_saved on public.etsy_workflows;
create trigger etsy_workflow_saved after insert or update on public.etsy_workflows for each row execute function public.etsy_workflow_saved();

-- Etsy was disconnected or another shop connected: what is low has to be noted again
create or replace function public.etsy_workflows_reseed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update etsy_workflows set seeded = false where kind = 'low_stock' and seeded;
  return null;
end $$;
revoke all on function public.etsy_workflows_reseed() from public, anon, authenticated;
drop trigger if exists etsy_workflows_reseed on public.etsy_sync_status;
create trigger etsy_workflows_reseed after delete on public.etsy_sync_status for each statement execute function public.etsy_workflows_reseed();

-- A manager who is removed no longer has work assigned
create or replace function public.etsy_unassign() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update etsy_todos set assigned_to = null where assigned_to = old.user_id and done_at is null;
  update etsy_workflows set assigned_to = null where assigned_to = old.user_id;
  return null;
end $$;
revoke all on function public.etsy_unassign() from public, anon, authenticated;
drop trigger if exists etsy_unassign on public.etsy_managers;
create trigger etsy_unassign after delete on public.etsy_managers for each row execute function public.etsy_unassign();

-- Run every workflow that is switched on. The server calls this after each sync (functions/_etsy-after-sync.ts).
-- Safe to call at any time and as often as you like. Returns how many to-dos were created.
create or replace function public.etsy_run_workflows() returns int
language plpgsql security definer set search_path = public as $$
declare w etsy_workflows; today date; n int; made int := 0;
begin
  delete from etsy_todos where done_at < now() - interval '90 days';
  -- Orders are copied for a year at most, so after 400 days an old number can't come back
  delete from etsy_workflow_hits h using etsy_workflows f where f.id = h.workflow_id and f.kind <> 'low_stock' and h.at < now() - interval '400 days';

  -- Tick off what has sorted itself out
  update etsy_todos t set done_at = now() from etsy_orders o
    where t.done_at is null and t.auto_done and o.receipt_id = t.receipt_id and (o.is_shipped or o.status in ('canceled', 'fully refunded'));
  update etsy_todos t set done_at = now() from etsy_workflows f, etsy_listings l
    where t.done_at is null and t.auto_done and f.id = t.workflow_id and f.kind = 'low_stock' and l.listing_id = t.listing_id and l.state = 'active' and l.quantity > f.amount;
  -- Back in stock, so the next time it runs low counts again
  delete from etsy_workflow_hits h using etsy_workflows f, etsy_listings l
    where f.id = h.workflow_id and f.kind = 'low_stock' and l.listing_id = h.subject and l.state = 'active' and l.quantity > f.amount;

  for w in select * from etsy_workflows where enabled order by id loop
    if w.kind = 'low_stock' and not w.seeded then perform etsy_workflow_seed(w.id); continue; end if;
    today := (now() at time zone w.tz)::date;
    with found as (
      select o.receipt_id as subject, o.receipt_id, null::bigint as listing_id,
          case when w.kind = 'ship_soon' then (o.ship_by at time zone w.tz)::date else today + w.due_days end as due_on
        from etsy_orders o
        where w.kind in ('new_order', 'ship_soon') and o.is_paid and not o.is_shipped and o.status not in ('canceled', 'fully refunded')
          and case w.kind when 'new_order' then o.ordered_at >= w.since else (o.ship_by at time zone w.tz)::date between today - 30 and today + w.amount end -- longer overdue: probably just never marked as shipped
      union all
      select l.listing_id, null, l.listing_id, today + w.due_days from etsy_listings l
        where w.kind = 'low_stock' and l.state in ('active', 'sold_out') and l.quantity <= w.amount
      union all
      select to_char(today, 'YYYYMMDD')::bigint, null, null, today + w.due_days
        where w.kind = 'weekly' and extract(isodow from today)::int = any (w.days)
    ), claimed as (
      insert into etsy_workflow_hits (workflow_id, subject) select w.id, f.subject from found f on conflict do nothing returning subject
    )
    insert into etsy_todos (title, assigned_to, due_on, receipt_id, listing_id, workflow_id, auto_done)
      select btrim(s.title), w.assigned_to, f.due_on, f.receipt_id, f.listing_id, w.id, w.auto_done and w.kind <> 'weekly'
      from claimed c join found f on f.subject = c.subject cross join unnest(w.steps) with ordinality s(title, place)
      order by f.subject, s.place;
    get diagnostics n = row_count;
    made := made + n;
  end loop;
  return made;
end $$;
revoke all on function public.etsy_run_workflows() from public, anon, authenticated;
grant execute on function public.etsy_run_workflows() to service_role;

alter table public.etsy_todos enable row level security;
alter table public.etsy_workflows enable row level security;
alter table public.etsy_workflow_hits enable row level security;
revoke all on public.etsy_todos, public.etsy_workflows, public.etsy_workflow_hits from public, anon, authenticated;
grant select, insert, update, delete on public.etsy_todos, public.etsy_workflows, public.etsy_workflow_hits to service_role;
grant select, delete, insert (title, notes, assigned_to, due_on, receipt_id, listing_id), update (title, notes, assigned_to, due_on, receipt_id, listing_id, done_at) on public.etsy_todos to authenticated;
grant select, delete, insert (kind, steps, amount, days, due_days, assigned_to, auto_done, tz, enabled), update (steps, amount, days, due_days, assigned_to, auto_done, tz, enabled) on public.etsy_workflows to authenticated;

drop policy if exists "etsy team reads todos" on public.etsy_todos;
create policy "etsy team reads todos" on public.etsy_todos for select to authenticated using ((select public.etsy_role()) is not null);
drop policy if exists "etsy team adds todos" on public.etsy_todos;
create policy "etsy team adds todos" on public.etsy_todos for insert to authenticated with check ((select public.etsy_role()) is not null);
drop policy if exists "etsy team changes todos" on public.etsy_todos;
create policy "etsy team changes todos" on public.etsy_todos for update to authenticated using ((select public.etsy_role()) is not null) with check ((select public.etsy_role()) is not null);
drop policy if exists "owner or author deletes todos" on public.etsy_todos;
create policy "owner or author deletes todos" on public.etsy_todos for delete to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and created_by = (select auth.uid())));
drop policy if exists "etsy team reads workflows" on public.etsy_workflows;
create policy "etsy team reads workflows" on public.etsy_workflows for select to authenticated using ((select public.etsy_role()) is not null);
drop policy if exists "admin adds workflows" on public.etsy_workflows;
create policy "admin adds workflows" on public.etsy_workflows for insert to authenticated with check (public.is_admin());
drop policy if exists "admin changes workflows" on public.etsy_workflows;
create policy "admin changes workflows" on public.etsy_workflows for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin deletes workflows" on public.etsy_workflows;
create policy "admin deletes workflows" on public.etsy_workflows for delete to authenticated using (public.is_admin());


-- ===== 0025_etsy_private_todos =====
-- To-dos and workflows become private, and everyone on the team can get reminder emails. Needs 0024.
-- A manager sees and changes only the to-dos assigned to them and the workflows they made. The owner sees everything,
-- and is the only one who can give work to somebody else. A to-do that nobody has been given is for the owner alone.
-- Safe to run again. If 0024 is ever run again, run this again right after it: 0024 alone opens the shared list again.

-- ===== Who made it =====
alter table public.etsy_todos add column if not exists by_workflow boolean not null default false; -- created_by is then whose workflow
alter table public.etsy_workflows add column if not exists made_by uuid references auth.users(id) on delete cascade; -- null: made by the owner, before this file

-- The names to choose from: everyone for the owner, only yourself for a manager
create or replace function public.etsy_team() returns table (user_id uuid, name text)
language sql stable security definer set search_path = public as $$
  select t.user_id, t.name from (
    select a.user_id, 'Owner' as name, 0 as place from admin_profiles a
    union all
    select m.user_id, split_part(m.email, '@', 1), 1 from etsy_managers m where not exists (select 1 from admin_profiles a where a.user_id = m.user_id)
  ) t where public.etsy_role() = 'owner' or (public.etsy_role() is not null and t.user_id = auth.uid()) order by t.place, t.name
$$;
revoke all on function public.etsy_team() from public, anon;
grant execute on function public.etsy_team() to authenticated;

create or replace function public.etsy_todo_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); boss boolean := me is not null and is_admin();
begin
  if me is not null then
    if tg_op = 'INSERT' then
      new.created_by := me; new.created_at := now(); new.workflow_id := null; new.by_workflow := false; new.auto_done := false; new.done_at := null; new.done_by := null;
      if not boss then new.assigned_to := me; end if;
    else
      new.created_by := old.created_by; new.created_at := old.created_at; new.auto_done := old.auto_done; new.by_workflow := old.by_workflow;
      if new.workflow_id is not null then new.workflow_id := old.workflow_id; end if; -- null: its workflow was deleted
      if new.done_at is null then new.done_by := null;
      elsif old.done_at is null then new.done_at := now(); new.done_by := me;
      else new.done_at := old.done_at; new.done_by := old.done_by; end if;
      if not boss then new.assigned_to := old.assigned_to;
      elsif new.assigned_to is distinct from old.assigned_to then
        -- Handed over by the owner: the next person doesn't learn who had it before
        new.created_by := me;
        if new.done_by is not null then new.done_by := me; end if;
      end if;
    end if;
  elsif tg_op = 'INSERT' and new.workflow_id is not null then
    new.by_workflow := true;
    select made_by into new.created_by from etsy_workflows where id = new.workflow_id;
  end if;
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and not etsy_on_team(new.assigned_to) then
    raise exception 'That person isn’t on the team.' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create or replace function public.etsy_workflow_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid();
begin
  if me is not null then
    if tg_op = 'INSERT' then
      if (select count(*) from etsy_workflows where made_by = me) >= 30 then raise exception 'You can have up to 30 workflows. Delete one first.' using errcode = 'check_violation'; end if;
      new.made_by := me;
    else new.made_by := old.made_by; end if;
    -- A manager's workflow makes to-dos for that manager only, also when the owner edits it
    if new.made_by is not null and not exists (select 1 from admin_profiles where user_id = new.made_by) then new.assigned_to := new.made_by; end if;
  end if;
  if tg_op = 'UPDATE' and new.kind <> old.kind then raise exception 'Make a new workflow instead.' using errcode = 'check_violation'; end if;
  if exists (select 1 from unnest(new.steps) s where s is null or length(btrim(s)) not between 1 and 200) then raise exception 'Each to-do needs 1 to 200 characters.' using errcode = 'check_violation'; end if;
  if not exists (select 1 from pg_timezone_names where name = new.tz) then new.tz := 'UTC'; end if;
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and not etsy_on_team(new.assigned_to) then
    raise exception 'That person isn’t on the team.' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' or (new.enabled and not old.enabled) then new.since := now(); new.seeded := false; end if;
  if tg_op = 'UPDATE' and new.amount is distinct from old.amount then new.seeded := false; end if;
  return new;
end $$;

-- To-dos from before this file: forget which other manager wrote or finished them
update public.etsy_todos set by_workflow = true where workflow_id is not null and not by_workflow;
update public.etsy_todos t set created_by = null
  where created_by is distinct from assigned_to and exists (select 1 from public.etsy_managers m where m.user_id = t.created_by) and not by_workflow;
update public.etsy_todos t set done_by = (select user_id from public.admin_profiles order by created_at limit 1)
  where done_by is distinct from assigned_to and exists (select 1 from public.etsy_managers m where m.user_id = t.done_by);

-- ===== Who may see and change what =====
-- workflow_id is left out: it could be the owner's workflow
revoke select on public.etsy_todos from authenticated;
grant select (id, title, notes, assigned_to, due_on, receipt_id, listing_id, auto_done, created_by, by_workflow, created_at, done_at, done_by) on public.etsy_todos to authenticated;

drop policy if exists "etsy team reads todos" on public.etsy_todos;
drop policy if exists "etsy team adds todos" on public.etsy_todos;
drop policy if exists "etsy team changes todos" on public.etsy_todos;
drop policy if exists "owner or author deletes todos" on public.etsy_todos;
drop policy if exists "own todos: read" on public.etsy_todos;
create policy "own todos: read" on public.etsy_todos for select to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and assigned_to = (select auth.uid())));
drop policy if exists "own todos: add" on public.etsy_todos;
create policy "own todos: add" on public.etsy_todos for insert to authenticated with check (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and assigned_to = (select auth.uid())));
drop policy if exists "own todos: change" on public.etsy_todos;
create policy "own todos: change" on public.etsy_todos for update to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and assigned_to = (select auth.uid()))) with check (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and assigned_to = (select auth.uid())));
-- What the owner gave to a manager, the manager can finish but not delete
drop policy if exists "own todos: delete" on public.etsy_todos;
create policy "own todos: delete" on public.etsy_todos for delete to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and assigned_to = (select auth.uid()) and created_by = (select auth.uid())));

drop policy if exists "etsy team reads workflows" on public.etsy_workflows;
drop policy if exists "admin adds workflows" on public.etsy_workflows;
drop policy if exists "admin changes workflows" on public.etsy_workflows;
drop policy if exists "admin deletes workflows" on public.etsy_workflows;
drop policy if exists "own workflows" on public.etsy_workflows;
create policy "own workflows" on public.etsy_workflows for all to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and made_by = (select auth.uid()))) with check (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and made_by = (select auth.uid())));

-- ===== Reminder emails =====
-- One row per person, off until they switch it on. Everyone sees and changes only their own row, the owner included.
create table if not exists public.etsy_reminders (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  include text not null default 'due' check (include in ('due', 'soon', 'all')), -- due today or late; the next 3 days too; everything open
  hour int not null default 8 check (hour between 0 and 23),
  days int[] not null default '{1,2,3,4,5}' check (days <@ array[1, 2, 3, 4, 5, 6, 7] and cardinality(days) between 1 and 7), -- 1 = Monday
  tz text not null default 'UTC',
  last_on date,          -- the last day that was dealt with, set before the email is sent, so nobody gets two
  sent_at timestamptz,   -- the last email that went out
  problem text,          -- why the last one didn't
  tested_at timestamptz
);
alter table public.etsy_reminders enable row level security;
revoke all on public.etsy_reminders from public, anon, authenticated;
grant select, insert, update, delete on public.etsy_reminders to service_role;
grant select, insert (user_id, enabled, include, hour, days, tz), update (user_id, enabled, include, hour, days, tz) on public.etsy_reminders to authenticated;
drop policy if exists "own reminders" on public.etsy_reminders;
create policy "own reminders" on public.etsy_reminders for all to authenticated
  using ((select public.etsy_role()) is not null and user_id = (select auth.uid()))
  with check ((select public.etsy_role()) is not null and user_id = (select auth.uid()));

create or replace function public.etsy_reminder_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if not exists (select 1 from pg_timezone_names where name = new.tz) then new.tz := 'UTC'; end if;
  -- Switched on or moved after today's time has passed: start tomorrow
  if auth.uid() is not null and new.enabled and (tg_op = 'INSERT' or not old.enabled or new.hour <> old.hour or new.tz <> old.tz)
    and extract(hour from now() at time zone new.tz) >= new.hour then new.last_on := (now() at time zone new.tz)::date; end if;
  return new;
end $$;
revoke all on function public.etsy_reminder_guard() from public, anon, authenticated;
drop trigger if exists etsy_reminder_guard on public.etsy_reminders;
create trigger etsy_reminder_guard before insert or update on public.etsy_reminders for each row execute function public.etsy_reminder_guard();

-- What one person's email says: only to-dos assigned to them (for the owner also those nobody has), at most 50.
-- Null when that person has no access or no confirmed address any more. Notes and shop details stay on the dashboard.
create or replace function public.etsy_reminder_mail(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select jsonb_build_object('user_id', r.user_id, 'email', u.email, 'today', d.today, 'include', r.include,
    'total', (select count(*) from etsy_todos t where t.done_at is null and (t.assigned_to = r.user_id or (t.assigned_to is null and d.boss))
      and (r.include = 'all' or t.due_on <= d.today + case r.include when 'soon' then 3 else 0 end)),
    'todos', coalesce((select jsonb_agg(jsonb_build_object('title', x.title, 'due_on', x.due_on, 'receipt_id', x.receipt_id, 'listing_id', x.listing_id) order by x.due_on nulls last, x.id) from (
      select t.id, t.title, t.due_on, t.receipt_id, t.listing_id from etsy_todos t where t.done_at is null and (t.assigned_to = r.user_id or (t.assigned_to is null and d.boss))
        and (r.include = 'all' or t.due_on <= d.today + case r.include when 'soon' then 3 else 0 end)
      order by t.due_on nulls last, t.id limit 50) x), '[]'))
  from etsy_reminders r join auth.users u on u.id = r.user_id
    cross join lateral (select (now() at time zone r.tz)::date as today, exists (select 1 from admin_profiles a where a.user_id = r.user_id) as boss) d
  where r.user_id = p_user and etsy_on_team(r.user_id) and u.email <> '' and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until < now())
$$;
revoke all on function public.etsy_reminder_mail(uuid) from public, anon, authenticated;

-- The emails to send now. Marks them as dealt with first, so an email can be missed but never sent twice.
-- A missed hour is made up for during the 5 hours after it. People with nothing to do are marked too, and get no email.
create or replace function public.etsy_reminders_due(p_max int default 20) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; mail jsonb; mails jsonb := '[]';
begin
  for r in select e.user_id, (now() at time zone e.tz)::date as today from etsy_reminders e
    where e.enabled and extract(isodow from now() at time zone e.tz)::int = any (e.days)
      and extract(hour from now() at time zone e.tz) between e.hour and e.hour + 5
      and e.last_on is distinct from (now() at time zone e.tz)::date
    order by e.user_id for update skip locked
  loop
    exit when jsonb_array_length(mails) >= p_max; -- the rest go with the next run
    update etsy_reminders set last_on = r.today where user_id = r.user_id;
    mail := etsy_reminder_mail(r.user_id);
    if (mail->>'total')::int > 0 then mails := mails || jsonb_build_array(mail); end if;
  end loop;
  return mails;
end $$;
revoke all on function public.etsy_reminders_due(int) from public, anon, authenticated;
grant execute on function public.etsy_reminders_due(int) to service_role;

-- "Send me a test": the same email right now. Null when it was used less than a minute ago, or the person has no access.
create or replace function public.etsy_reminder_test(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  insert into etsy_reminders as r (user_id, tested_at) values (p_user, now())
    on conflict (user_id) do update set tested_at = now() where r.tested_at is null or r.tested_at < now() - interval '1 minute';
  if not found then return null; end if;
  return etsy_reminder_mail(p_user);
end $$;
revoke all on function public.etsy_reminder_test(uuid) from public, anon, authenticated;
grant execute on function public.etsy_reminder_test(uuid) to service_role;

-- What became of the emails: [{ user_id, problem }], problem null when it was sent
create or replace function public.etsy_reminders_done(p_results jsonb) returns void
language sql security definer set search_path = public as $$
  update etsy_reminders r set problem = left(x.problem, 300), sent_at = case when x.problem is null then now() else r.sent_at end
  from jsonb_to_recordset(p_results) as x(user_id uuid, problem text) where r.user_id = x.user_id
$$;
revoke all on function public.etsy_reminders_done(jsonb) from public, anon, authenticated;
grant execute on function public.etsy_reminders_done(jsonb) to service_role;

-- A manager who is removed: their workflows and reminder settings go, and their open to-dos go back to the owner
create or replace function public.etsy_unassign() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from etsy_reminders where user_id = old.user_id;
  if exists (select 1 from admin_profiles where user_id = old.user_id) then return null; end if;
  delete from etsy_workflows where made_by = old.user_id;
  update etsy_todos set assigned_to = null where assigned_to = old.user_id and done_at is null;
  update etsy_workflows set assigned_to = null where assigned_to = old.user_id;
  return null;
end $$;


-- ===== 0026_etsy_todo_extras =====
-- To-dos, continued: a workflow for personalized orders, and comments on to-dos. Needs 0025. Safe to run again.
-- If 0024 is ever run again, run 0025 and then this again right after it.

-- ===== Workflow for personalized orders =====
alter table public.etsy_workflows drop constraint if exists etsy_workflows_kind_check;
alter table public.etsy_workflows add constraint etsy_workflows_kind_check check (kind in ('new_order', 'personalized_order', 'ship_soon', 'low_stock', 'weekly'));

-- Run every workflow that is switched on. The server calls this after each sync (functions/_etsy-after-sync.ts).
-- Safe to call at any time and as often as you like. Returns how many to-dos were created.
create or replace function public.etsy_run_workflows() returns int
language plpgsql security definer set search_path = public as $$
declare w etsy_workflows; today date; n int; made int := 0;
begin
  delete from etsy_todos where done_at < now() - interval '90 days';
  -- Orders are copied for a year at most, so after 400 days an old number can't come back
  delete from etsy_workflow_hits h using etsy_workflows f where f.id = h.workflow_id and f.kind <> 'low_stock' and h.at < now() - interval '400 days';

  -- Tick off what has sorted itself out
  update etsy_todos t set done_at = now() from etsy_orders o
    where t.done_at is null and t.auto_done and o.receipt_id = t.receipt_id and (o.is_shipped or o.status in ('canceled', 'fully refunded'));
  update etsy_todos t set done_at = now() from etsy_workflows f, etsy_listings l
    where t.done_at is null and t.auto_done and f.id = t.workflow_id and f.kind = 'low_stock' and l.listing_id = t.listing_id and l.state = 'active' and l.quantity > f.amount;
  -- Back in stock, so the next time it runs low counts again
  delete from etsy_workflow_hits h using etsy_workflows f, etsy_listings l
    where f.id = h.workflow_id and f.kind = 'low_stock' and l.listing_id = h.subject and l.state = 'active' and l.quantity > f.amount;

  for w in select * from etsy_workflows where enabled order by id loop
    if w.kind = 'low_stock' and not w.seeded then perform etsy_workflow_seed(w.id); continue; end if;
    today := (now() at time zone w.tz)::date;
    with found as (
      select o.receipt_id as subject, o.receipt_id, null::bigint as listing_id,
          case when w.kind = 'ship_soon' then (o.ship_by at time zone w.tz)::date else today + w.due_days end as due_on
        from etsy_orders o
        where w.kind in ('new_order', 'personalized_order', 'ship_soon') and o.is_paid and o.status not in ('canceled', 'fully refunded')
          -- Buying a label on Etsy marks an order as shipped, often before a personalized item is even made. So those still count,
          -- unless the to-do would be ticked off for having shipped anyway.
          and (not o.is_shipped or (w.kind = 'personalized_order' and not w.auto_done))
          and (w.kind <> 'personalized_order' or o.items @> '[{"personalized": true}]') -- the same check as etsy_printer_find in 0023
          and case when w.kind in ('new_order', 'personalized_order') then o.ordered_at >= w.since else (o.ship_by at time zone w.tz)::date between today - 30 and today + w.amount end -- longer overdue: probably just never marked as shipped
      union all
      select l.listing_id, null, l.listing_id, today + w.due_days from etsy_listings l
        where w.kind = 'low_stock' and l.state in ('active', 'sold_out') and l.quantity <= w.amount
      union all
      select to_char(today, 'YYYYMMDD')::bigint, null, null, today + w.due_days
        where w.kind = 'weekly' and extract(isodow from today)::int = any (w.days)
    ), claimed as (
      insert into etsy_workflow_hits (workflow_id, subject) select w.id, f.subject from found f on conflict do nothing returning subject
    )
    insert into etsy_todos (title, assigned_to, due_on, receipt_id, listing_id, workflow_id, auto_done)
      select btrim(s.title), w.assigned_to, f.due_on, f.receipt_id, f.listing_id, w.id, w.auto_done and w.kind <> 'weekly'
      from claimed c join found f on f.subject = c.subject cross join unnest(w.steps) with ordinality s(title, place)
      order by f.subject, s.place;
    get diagnostics n = row_count;
    made := made + n;
  end loop;
  return made;
end $$;
revoke all on function public.etsy_run_workflows() from public, anon, authenticated;
grant execute on function public.etsy_run_workflows() to service_role;

-- ===== Comments =====
-- Between the owner and the person a to-do belongs to. for_user is who that was when the comment was written: when the owner gives
-- the to-do to somebody else, the next person doesn't see what was said before. Comments go when their to-do goes.
create table if not exists public.etsy_todo_comments (
  id bigint generated always as identity primary key,
  todo_id bigint not null references public.etsy_todos(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 1000),
  created_by uuid not null,
  for_user uuid,
  created_at timestamptz not null default now()
);
create index if not exists etsy_todo_comments_todo on public.etsy_todo_comments (todo_id);

create or replace function public.etsy_comment_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid();
begin
  if me is null then return new; end if;
  new.created_by := me; new.created_at := now(); new.body := btrim(new.body);
  new.for_user := (select assigned_to from etsy_todos where id = new.todo_id);
  -- Counts only what this person can see, so an earlier conversation with somebody else neither shows nor uses up the room.
  -- Only said to someone who may comment here; everybody else is refused by the policy below, whatever the to-do holds
  if (is_admin() or new.for_user = me) and (select count(*) from etsy_todo_comments where todo_id = new.todo_id and for_user is not distinct from new.for_user) >= 200 then
    raise exception 'There can be up to 200 comments here. Delete one first.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.etsy_comment_guard() from public, anon, authenticated;
drop trigger if exists etsy_comment_guard on public.etsy_todo_comments;
create trigger etsy_comment_guard before insert on public.etsy_todo_comments for each row execute function public.etsy_comment_guard();

alter table public.etsy_todo_comments enable row level security;
revoke all on public.etsy_todo_comments from public, anon, authenticated;
grant select, insert, update, delete on public.etsy_todo_comments to service_role;
-- for_user stays unreadable, and comments can't be changed, only deleted
grant select (id, todo_id, body, created_by, created_at), insert (todo_id, body), delete on public.etsy_todo_comments to authenticated;

-- The to-do itself has to be visible too, which its own policy decides
drop policy if exists "own comments: read" on public.etsy_todo_comments;
create policy "own comments: read" on public.etsy_todo_comments for select to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and for_user = (select auth.uid())
    and exists (select 1 from public.etsy_todos t where t.id = todo_id and t.assigned_to = (select auth.uid()))));
drop policy if exists "own comments: add" on public.etsy_todo_comments;
create policy "own comments: add" on public.etsy_todo_comments for insert to authenticated with check (
  created_by = (select auth.uid()) and ((select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and for_user = (select auth.uid()))));
drop policy if exists "own comments: delete" on public.etsy_todo_comments;
create policy "own comments: delete" on public.etsy_todo_comments for delete to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and for_user = (select auth.uid()) and created_by = (select auth.uid())
    and exists (select 1 from public.etsy_todos t where t.id = todo_id and t.assigned_to = (select auth.uid()))));


commit;

-- The result to look for: one row that says "Everything is in place"
select case when to_regprocedure('public.etsy_role()') is not null and to_regclass('public.etsy_edits') is not null
    and to_regprocedure('public.etsy_sync_save_history(uuid, jsonb, bigint, int)') is not null and to_regclass('public.etsy_ad_charges') is not null
    and to_regclass('public.etsy_printer_emails') is not null and to_regclass('public.etsy_todos') is not null and to_regclass('public.etsy_reminders') is not null
    and to_regclass('public.etsy_todo_comments') is not null
  then 'Everything is in place' else 'Something is missing: send Claude a screenshot' end as result;
