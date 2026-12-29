-- Target ad results for the admin's Target page: ad spend and the sales Target credits to the ads. Needs 0001. Safe to run again.
-- One row per day and campaign. Rows with an empty campaign are the whole account's total for that day, read by the Chrome extension.
create table if not exists public.target_ads (
  day date not null check (day >= '2015-01-01'),
  campaign text not null default '' check (length(campaign) <= 200),
  spend bigint not null check (spend >= 0),  -- hundredths of a US dollar
  sales bigint not null check (sales >= 0),
  captured_at timestamptz not null default now(),
  primary key (day, campaign)
);
-- The extension's key. Only its SHA-256 is kept, so the key itself can't be read back from here.
create table if not exists public.target_key (
  id boolean primary key default true check (id), -- one row only
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  used_at timestamptz
);

alter table public.target_ads enable row level security;
alter table public.target_key enable row level security;
revoke all on public.target_ads, public.target_key from public, anon, authenticated;
grant select, insert, update, delete on public.target_ads, public.target_key to authenticated;
-- The owner only. Etsy managers can't see any of this.
drop policy if exists "admin manages target ads" on public.target_ads;
create policy "admin manages target ads" on public.target_ads for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "admin manages target key" on public.target_key;
create policy "admin manages target key" on public.target_key for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- For the server (functions/api/target-ingest.ts): saves one day's total when the key is right. Returns false when it isn't.
create or replace function public.target_ingest(p_key_hash text, p_day date, p_spend bigint, p_sales bigint) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update target_key set used_at = now() where key_hash = p_key_hash;
  if not found then return false; end if;
  insert into target_ads (day, campaign, spend, sales) values (p_day, '', p_spend, p_sales)
  on conflict (day, campaign) do update set spend = excluded.spend, sales = excluded.sales, captured_at = now();
  return true;
end $$;
revoke all on function public.target_ingest(text, date, bigint, bigint) from public, anon, authenticated;
grant execute on function public.target_ingest(text, date, bigint, bigint) to service_role;
