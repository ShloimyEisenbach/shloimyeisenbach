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
