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
