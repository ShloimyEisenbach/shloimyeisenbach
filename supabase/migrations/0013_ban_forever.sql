-- Permanent bans for hacking bots on rented cloud servers (home and mobile connections keep 24 hours / 7 days).
alter table public.blocked_ips add column if not exists permanent boolean not null default false;
alter table public.blocked_ips add column if not exists network text;

drop function if exists public.security_block(text, text, text, text, text);
create or replace function public.security_block(p_hash text, p_mask text, p_country text, p_reason text, p_path text, p_forever boolean default false, p_network text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into blocked_ips (ip_hash, ip_mask, country, reason, path, network, permanent, blocked_until)
  values (p_hash, left(p_mask, 64), left(p_country, 2), left(p_reason, 120), left(p_path, 200), left(p_network, 80), p_forever,
          case when p_forever then now() + interval '100 years' else now() + interval '24 hours' end)
  on conflict (ip_hash) do update set
    strikes = blocked_ips.strikes + 1, reason = excluded.reason, path = excluded.path, country = excluded.country,
    ip_mask = excluded.ip_mask, network = coalesce(excluded.network, blocked_ips.network), last_at = now(),
    permanent = blocked_ips.permanent or p_forever,
    blocked_until = greatest(blocked_ips.blocked_until, case when p_forever then now() + interval '100 years' else now() + interval '7 days' end);
  if random() < 0.05 then delete from blocked_ips where blocked_until < now() - interval '90 days'; end if;
end $$;
revoke all on function public.security_block(text, text, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.security_block(text, text, text, text, text, boolean, text) to service_role;
