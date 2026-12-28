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
