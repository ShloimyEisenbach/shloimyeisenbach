-- Links visits to a visitor's account when they're signed in, so the owner can see each
-- account's activity and approximate location. Anonymous visitors stay anonymous.

alter table public.visits add column if not exists user_id uuid references auth.users(id) on delete cascade;
create index if not exists visits_user_idx on public.visits (user_id, last_seen desc) where user_id is not null;

alter table public.visit_events drop constraint if exists visit_events_kind_check;
alter table public.visit_events add constraint visit_events_kind_check
  check (kind in ('page', 'tool', 'download', 'share', 'play', 'link', 'contact', 'search', 'save'));

create or replace function public.record_visit(p_id uuid, p_meta jsonb, p_events jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := case when p_meta->>'user_id' ~ '^[0-9a-f-]{36}$' then (p_meta->>'user_id')::uuid end; e jsonb; n_pages int := 0; n_actions int := 0;
begin
  -- Flood protection: ignore a visit with an absurd number of events, and new visits during a burst
  if (select pages + actions from visits where id = p_id) >= 500 then return; end if;
  if not exists (select 1 from visits where id = p_id)
     and (select count(*) from visits where started_at > now() - interval '1 minute') >= 300 then return; end if;
  insert into visits (id, user_id, country, region, city, source, referrer, device, browser, os, landing)
  values (p_id, uid, left(p_meta->>'country', 2), left(p_meta->>'region', 80), left(p_meta->>'city', 80), left(p_meta->>'source', 40),
          left(p_meta->>'referrer', 120), nullif(p_meta->>'device', ''), left(p_meta->>'browser', 30), left(p_meta->>'os', 30), left(p_meta->>'landing', 200))
  on conflict (id) do nothing;
  for e in select * from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) limit 25 loop
    insert into visit_events (visit_id, kind, path, label)
    values (p_id, e->>'k', left(e->>'p', 200), left(e->>'l', 160));
    if e->>'k' = 'page' then n_pages := n_pages + 1; else n_actions := n_actions + 1; end if;
  end loop;
  update visits set user_id = coalesce(user_id, uid), last_seen = now(), pages = pages + n_pages, actions = actions + n_actions where id = p_id;
  if random() < 0.02 then delete from visits where last_seen < now() - interval '90 days'; end if;
end $$;

-- Everything the admin report needs in one call
create or replace function public.admin_visitors(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare since timestamptz := now() - make_interval(days => greatest(1, least(p_days, 90)));
begin
  if not is_admin() then raise exception 'Not authorized'; end if;
  return jsonb_build_object(
    'live', (select count(*) from visits where last_seen > now() - interval '5 minutes'),
    'live_pages', coalesce((select jsonb_agg(x) from (select e.path, count(distinct e.visit_id) n from visit_events e join visits v on v.id = e.visit_id
        where v.last_seen > now() - interval '5 minutes' and e.kind = 'page' and e.at = (select max(at) from visit_events where visit_id = v.id and kind = 'page')
        group by e.path order by n desc limit 10) x), '[]'),
    'visits', (select count(*) from visits where started_at >= since),
    'pageviews', (select count(*) from visit_events where at >= since and kind = 'page'),
    'downloads', (select count(*) from visit_events where at >= since and kind = 'download'),
    'avg_pages', (select round(avg(pages)::numeric, 1) from visits where started_at >= since),
    'by_day', coalesce((select jsonb_agg(x order by d) from (select date_trunc('day', started_at)::date d, count(*) n from visits where started_at >= since group by 1) x), '[]'),
    'pages', coalesce((select jsonb_agg(x) from (select path, count(*) n, count(distinct visit_id) visitors from visit_events where at >= since and kind = 'page' group by path order by n desc limit 15) x), '[]'),
    'countries', coalesce((select jsonb_agg(x) from (select country, count(*) n from visits where started_at >= since and country is not null group by country order by n desc limit 20) x), '[]'),
    'cities', coalesce((select jsonb_agg(x) from (select city, region, country, count(*) n from visits where started_at >= since and city is not null group by city, region, country order by n desc limit 20) x), '[]'),
    'sources', coalesce((select jsonb_agg(x) from (select coalesce(source, 'Direct') source, count(*) n from visits where started_at >= since group by 1 order by n desc limit 12) x), '[]'),
    'devices', coalesce((select jsonb_agg(x) from (select coalesce(device, 'unknown') device, count(*) n from visits where started_at >= since group by 1 order by n desc) x), '[]'),
    'actions', coalesce((select jsonb_agg(x) from (select kind, coalesce(label, path) what, count(*) n from visit_events where at >= since and kind <> 'page' group by kind, coalesce(label, path) order by n desc limit 20) x), '[]'),
    'exits', coalesce((select jsonb_agg(x) from (select path, count(*) n from (select distinct on (visit_id) visit_id, path from visit_events where at >= since and kind = 'page' order by visit_id, at desc) l group by path order by n desc limit 10) x), '[]'),
    'recent', coalesce((select jsonb_agg(r order by r->>'last_seen' desc) from (
        select to_jsonb(v) || jsonb_build_object('user_email', (select email from auth.users u where u.id = v.user_id), 'events', coalesce((select jsonb_agg(jsonb_build_object('at', e.at, 'kind', e.kind, 'path', e.path, 'label', e.label) order by e.at) from (select * from visit_events where visit_id = v.id order by at limit 40) e), '[]')) r
        from visits v where v.started_at >= since order by v.last_seen desc limit 60) s), '[]')
  );
end $$;
grant execute on function public.admin_visitors(int) to authenticated;

-- Where each signed-in visitor is right now / was last seen
create or replace function public.admin_user_presence() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(x) from (
    select distinct on (v.user_id) v.user_id, v.last_seen, v.city, v.region, v.country, v.device,
      v.last_seen > now() - interval '5 minutes' as live,
      (select e.path from visit_events e where e.visit_id = v.id and e.kind = 'page' order by e.at desc limit 1) as page
    from visits v where v.user_id is not null order by v.user_id, v.last_seen desc) x), '[]');
end $$;
grant execute on function public.admin_user_presence() to authenticated;

-- One account's activity: totals and recent visits with every step
create or replace function public.admin_user_activity(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not authorized'; end if;
  return jsonb_build_object(
    'visits', (select count(*) from visits where user_id = p_user),
    'pages', (select coalesce(sum(pages), 0) from visits where user_id = p_user),
    'actions', (select coalesce(sum(actions), 0) from visits where user_id = p_user),
    'tools', coalesce((select jsonb_agg(x) from (select coalesce(e.label, e.path) what, count(*) n from visit_events e join visits v on v.id = e.visit_id
        where v.user_id = p_user and e.kind = 'tool' group by 1 order by n desc limit 10) x), '[]'),
    'recent', coalesce((select jsonb_agg(r order by r->>'last_seen' desc) from (
        select to_jsonb(v) || jsonb_build_object('events', coalesce((select jsonb_agg(jsonb_build_object('at', e.at, 'kind', e.kind, 'path', e.path, 'label', e.label) order by e.at)
          from (select * from visit_events where visit_id = v.id order by at limit 60) e), '[]')) r
        from visits v where v.user_id = p_user order by v.last_seen desc limit 30) s), '[]')
  );
end $$;
grant execute on function public.admin_user_activity(uuid) to authenticated;
