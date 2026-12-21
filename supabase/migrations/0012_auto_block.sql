-- Automatic blocking of internet addresses that try to hack the site.
-- The site's server records strikes and blocks; the admin sees the list on Admin → Security and can unblock.
-- Addresses are stored as a one-way fingerprint (for matching) plus a masked form (e.g. 203.0.113.x) for display.
create table if not exists public.blocked_ips (
  ip_hash text primary key,
  ip_mask text,
  country text,
  reason text not null,
  path text,
  strikes int not null default 1,
  hits int not null default 0,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  blocked_until timestamptz not null
);
create index if not exists blocked_ips_until on public.blocked_ips (blocked_until);
alter table public.blocked_ips enable row level security;
drop policy if exists "admin reads blocks" on public.blocked_ips;
create policy "admin reads blocks" on public.blocked_ips for select to authenticated using (public.is_admin());
drop policy if exists "admin unblocks" on public.blocked_ips;
create policy "admin unblocks" on public.blocked_ips for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin removes blocks" on public.blocked_ips;
create policy "admin removes blocks" on public.blocked_ips for delete to authenticated using (public.is_admin());

create table if not exists public.security_events (
  id bigserial primary key,
  ip_hash text not null,
  kind text not null,
  at timestamptz not null default now()
);
create index if not exists security_events_lookup on public.security_events (ip_hash, kind, at);
alter table public.security_events enable row level security; -- server only

-- Block (or block again, longer): 24 hours the first time, 7 days after that.
create or replace function public.security_block(p_hash text, p_mask text, p_country text, p_reason text, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into blocked_ips (ip_hash, ip_mask, country, reason, path, blocked_until)
  values (p_hash, left(p_mask, 64), left(p_country, 2), left(p_reason, 120), left(p_path, 200), now() + interval '24 hours')
  on conflict (ip_hash) do update set
    strikes = blocked_ips.strikes + 1, reason = excluded.reason, path = excluded.path, country = excluded.country,
    ip_mask = excluded.ip_mask, last_at = now(),
    blocked_until = greatest(blocked_ips.blocked_until, now() + interval '7 days');
  if random() < 0.05 then
    delete from blocked_ips where blocked_until < now() - interval '90 days';
  end if;
end $$;

-- Count a suspicious event; block when there are too many in a short time. Returns true when it blocked.
create or replace function public.security_strike(p_hash text, p_kind text, p_limit int, p_minutes int, p_mask text, p_country text, p_reason text, p_path text) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into security_events (ip_hash, kind) values (p_hash, left(p_kind, 20));
  select count(*) into n from security_events where ip_hash = p_hash and kind = p_kind and at > now() - make_interval(mins => p_minutes);
  if random() < 0.02 then delete from security_events where at < now() - interval '2 days'; end if;
  if n >= p_limit then perform security_block(p_hash, p_mask, p_country, p_reason, p_path); return true; end if;
  return false;
end $$;

revoke all on function public.security_block(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.security_strike(text, text, int, int, text, text, text, text) from public, anon, authenticated;
grant execute on function public.security_block(text, text, text, text, text) to service_role;
grant execute on function public.security_strike(text, text, int, int, text, text, text, text) to service_role;
