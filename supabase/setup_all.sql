-- ShloimyEisenbach.com: everything added since the first setup, in one go.
-- Safe to run more than once. Paste all of it into Supabase → SQL Editor → New query, then press Run.

-- ===== 0002_media_aspect =====
-- Lets each creative piece, experiment and project choose its video shape (vertical, square, wide).
alter table public.content_items add column if not exists media_aspect text check (media_aspect in ('auto', '9:16', '4:5', '1:1', '16:9'));
alter table public.projects add column if not exists media_aspect text check (media_aspect in ('auto', '9:16', '4:5', '1:1', '16:9'));

-- ===== 0003_visitors =====
-- Visitor report: anonymous visits (no names, no IP addresses), with approximate location from Cloudflare.
-- Kept for 90 days, then deleted automatically.

create table if not exists public.visits (
  id uuid primary key,
  started_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  country text check (char_length(country) <= 2),
  region text check (char_length(region) <= 80),
  city text check (char_length(city) <= 80),
  source text check (char_length(source) <= 40),
  referrer text check (char_length(referrer) <= 120),
  device text check (device in ('mobile', 'tablet', 'desktop')),
  browser text check (char_length(browser) <= 30),
  os text check (char_length(os) <= 30),
  landing text check (char_length(landing) <= 200),
  pages int not null default 0,
  actions int not null default 0
);
create index if not exists visits_last_seen_idx on public.visits (last_seen desc);
create index if not exists visits_started_idx on public.visits (started_at desc);

create table if not exists public.visit_events (
  id bigint generated always as identity primary key,
  visit_id uuid not null references public.visits(id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('page', 'tool', 'download', 'share', 'play', 'link', 'contact', 'search')),
  path text check (char_length(path) <= 200),
  label text check (char_length(label) <= 160)
);
create index if not exists visit_events_visit_idx on public.visit_events (visit_id, at);
create index if not exists visit_events_at_idx on public.visit_events (at desc);

alter table public.visits enable row level security;
alter table public.visit_events enable row level security;
drop policy if exists "admin read visits" on public.visits;
create policy "admin read visits" on public.visits for select to authenticated using (public.is_admin());
drop policy if exists "admin delete visits" on public.visits;
create policy "admin delete visits" on public.visits for delete to authenticated using (public.is_admin());
drop policy if exists "admin read visit events" on public.visit_events;
create policy "admin read visit events" on public.visit_events for select to authenticated using (public.is_admin());

-- Called only by the Cloudflare Worker (service role). Location and device are set once per visit.
create or replace function public.record_visit(p_id uuid, p_meta jsonb, p_events jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb; n_pages int := 0; n_actions int := 0;
begin
  insert into visits (id, country, region, city, source, referrer, device, browser, os, landing)
  values (p_id, left(p_meta->>'country', 2), left(p_meta->>'region', 80), left(p_meta->>'city', 80), left(p_meta->>'source', 40),
          left(p_meta->>'referrer', 120), nullif(p_meta->>'device', ''), left(p_meta->>'browser', 30), left(p_meta->>'os', 30), left(p_meta->>'landing', 200))
  on conflict (id) do nothing;
  for e in select * from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) limit 25 loop
    insert into visit_events (visit_id, kind, path, label)
    values (p_id, e->>'k', left(e->>'p', 200), left(e->>'l', 160));
    if e->>'k' = 'page' then n_pages := n_pages + 1; else n_actions := n_actions + 1; end if;
  end loop;
  update visits set last_seen = now(), pages = pages + n_pages, actions = actions + n_actions where id = p_id;
  if random() < 0.02 then delete from visits where last_seen < now() - interval '90 days'; end if;
end $$;
revoke all on function public.record_visit(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.record_visit(uuid, jsonb, jsonb) to service_role;

-- Everything the admin report needs in one call
create or replace function public.admin_visitors(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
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
        select to_jsonb(v) || jsonb_build_object('events', coalesce((select jsonb_agg(jsonb_build_object('at', e.at, 'kind', e.kind, 'path', e.path, 'label', e.label) order by e.at) from (select * from visit_events where visit_id = v.id order by at limit 40) e), '[]')) r
        from visits v where v.started_at >= since order by v.last_seen desc limit 60) s), '[]')
  );
end $$;
grant execute on function public.admin_visitors(int) to authenticated;

-- ===== 0004_visitor_labels_cleanup =====
-- Remove names that earlier versions recorded from shares and downloads in tools
-- (the share title and file name could contain what visitors typed, like the names on a countdown).
update public.visit_events set label = null where kind in ('share', 'download');

-- ===== 0005_visitor_flood_guard =====
-- Stops someone from filling the database by spamming fake visits.
create or replace function public.record_visit(p_id uuid, p_meta jsonb, p_events jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare e jsonb; n_pages int := 0; n_actions int := 0;
begin
  -- Flood protection: ignore a visit with an absurd number of events, and new visits during a burst
  if (select pages + actions from visits where id = p_id) >= 500 then return; end if;
  if not exists (select 1 from visits where id = p_id)
     and (select count(*) from visits where started_at > now() - interval '1 minute') >= 300 then return; end if;
  insert into visits (id, country, region, city, source, referrer, device, browser, os, landing)
  values (p_id, left(p_meta->>'country', 2), left(p_meta->>'region', 80), left(p_meta->>'city', 80), left(p_meta->>'source', 40),
          left(p_meta->>'referrer', 120), nullif(p_meta->>'device', ''), left(p_meta->>'browser', 30), left(p_meta->>'os', 30), left(p_meta->>'landing', 200))
  on conflict (id) do nothing;
  for e in select * from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) limit 25 loop
    insert into visit_events (visit_id, kind, path, label)
    values (p_id, e->>'k', left(e->>'p', 200), left(e->>'l', 160));
    if e->>'k' = 'page' then n_pages := n_pages + 1; else n_actions := n_actions + 1; end if;
  end loop;
  update visits set last_seen = now(), pages = pages + n_pages, actions = actions + n_actions where id = p_id;
  if random() < 0.02 then delete from visits where last_seen < now() - interval '90 days'; end if;
end $$;

-- ===== 0006_accounts =====
-- Visitor accounts ("Continue with Google"): people can save what they make in the tools.
-- Each person can only ever see, change or delete their own saved items. Not even the admin can read them.

create table if not exists public.saved_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tool text not null check (tool ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  data jsonb not null check (octet_length(data::text) <= 400000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists saved_items_user_idx on public.saved_items (user_id, updated_at desc);

alter table public.saved_items enable row level security;
revoke all on public.saved_items from anon;
grant select, insert, update, delete on public.saved_items to authenticated;
drop policy if exists "own items" on public.saved_items;
create policy "own items" on public.saved_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- At most 100 saved items per person; owner and creation time can't be changed.
create or replace function public.saved_items_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.created_at := now();
    if (select count(*) from saved_items where user_id = new.user_id) >= 100 then
      raise exception 'You can save up to 100 items. Delete some to save more.';
    end if;
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists saved_items_guard on public.saved_items;
create trigger saved_items_guard before insert or update on public.saved_items
  for each row execute function public.saved_items_guard();

-- Lets a visitor permanently delete their own account and everything they saved.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if public.is_admin() then raise exception 'The site owner account can''t be deleted from here.'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ===== 0007_user_controls =====
-- Paused or banned visitors lose access to their saved items right away
-- (not only after their current sign-in expires).
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from auth.users where id = auth.uid() and (banned_until is null or banned_until < now()))
$$;
revoke all on function public.is_active_user() from public, anon;
grant execute on function public.is_active_user() to authenticated;

drop policy if exists "own items" on public.saved_items;
create policy "own items" on public.saved_items for all to authenticated
  using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());

-- ===== 0008_user_activity =====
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

-- ===== 0009_engagement =====
-- 1) Admin login code: once the admin has turned on an authenticator app, admin access
--    requires a session that passed the code (aal2). Before that, nothing changes.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from public.admin_profiles where user_id = auth.uid())
    and (
      not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
      or coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
    )
$$;

-- Account deletion must never remove an admin, whether or not they passed the code
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from public.admin_profiles where user_id = auth.uid()) then raise exception 'The site owner account can''t be deleted from here.'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- 2) Reactions (👏): counts are public; votes are recorded by the server, one per visitor per item
create table if not exists public.reactions (
  target text primary key check (target ~ '^(article|project|creative|lab|tool):[a-z0-9-]{1,90}$'),
  count int not null default 0
);
create table if not exists public.reaction_votes (
  target text not null, voter text not null, at timestamptz not null default now(),
  primary key (target, voter)
);
create index if not exists reaction_votes_voter_idx on public.reaction_votes (voter, at desc);
alter table public.reactions enable row level security;
alter table public.reaction_votes enable row level security;
drop policy if exists "public read reactions" on public.reactions;
create policy "public read reactions" on public.reactions for select using (true);
grant select on public.reactions to anon, authenticated;

create or replace function public.react(p_target text, p_voter text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_target !~ '^(article|project|creative|lab|tool):[a-z0-9-]{1,90}$' or char_length(p_voter) <> 64 then raise exception 'bad request'; end if;
  if (select count(*) from reaction_votes where voter = p_voter and at > now() - interval '1 hour') >= 60 then
    return (select count from reactions where target = p_target);
  end if;
  insert into reaction_votes (target, voter) values (p_target, p_voter) on conflict do nothing;
  if found then
    insert into reactions (target, count) values (p_target, 1) on conflict (target) do update set count = reactions.count + 1;
  end if;
  return coalesce((select count from reactions where target = p_target), 0);
end $$;
revoke all on function public.react(text, text) from public, anon, authenticated;
grant execute on function public.react(text, text) to service_role;

-- 3) Comments and reviews: signed-in visitors only; reviews (with stars) are for tools, one per person per tool
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  target text not null check (target ~ '^(article|project|creative|lab|tool):[a-z0-9-]{1,90}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null default '' check (char_length(author_name) <= 80),
  body text not null check (char_length(body) between 2 and 2000),
  rating int check (rating between 1 and 5),
  status text not null default 'published' check (status in ('published', 'pending', 'hidden')),
  reply text check (char_length(reply) <= 2000),
  replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists comments_target_idx on public.comments (target, created_at desc);
create index if not exists comments_recent_idx on public.comments (created_at desc);
create unique index if not exists one_review_per_person on public.comments (target, user_id) where rating is not null;

alter table public.comments enable row level security;
grant select on public.comments to anon, authenticated;
grant insert, update, delete on public.comments to authenticated;
drop policy if exists "read published comments" on public.comments;
create policy "read published comments" on public.comments for select
  using (status = 'published' or user_id = auth.uid() or public.is_admin());
drop policy if exists "post own comments" on public.comments;
create policy "post own comments" on public.comments for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user());
drop policy if exists "delete own comments" on public.comments;
create policy "delete own comments" on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists "admin moderates comments" on public.comments;
create policy "admin moderates comments" on public.comments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Name comes from the account, status from the owner's setting; limits stop flooding
create or replace function public.comments_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare hold boolean;
begin
  if tg_op = 'INSERT' then
    if exists (select 1 from public.admin_profiles where user_id = auth.uid()) and public.is_admin() then
      new.status := 'published';
    else
      select coalesce((data->>'comments_hold')::boolean, false) into hold from public.site_settings where id = 1;
      new.status := case when hold then 'pending' else 'published' end;
      new.reply := null; new.replied_at := null;
    end if;
    new.user_id := auth.uid();
    new.created_at := now();
    new.author_name := left(coalesce(nullif(trim((select raw_user_meta_data->>'full_name' from auth.users where id = auth.uid())), ''), 'Visitor'), 80);
    if new.target like 'tool:%' then
      if new.rating is null then raise exception 'Choose a star rating.'; end if;
    else
      new.rating := null;
    end if;
    if (select count(*) from comments where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
      raise exception 'You''ve posted a lot in the last hour. Try again later.';
    end if;
  else
    -- only the admin updates (policy); keep the author's text and identity
    new.user_id := old.user_id; new.author_name := old.author_name; new.body := old.body; new.rating := old.rating;
    new.target := old.target; new.created_at := old.created_at;
    if new.reply is distinct from old.reply then new.replied_at := case when new.reply is null then null else now() end; end if;
  end if;
  return new;
end $$;
drop trigger if exists comments_guard on public.comments;
create trigger comments_guard before insert or update on public.comments for each row execute function public.comments_guard();

-- Star averages for tools
create or replace function public.review_summary(p_target text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('count', count(*), 'average', round(avg(rating)::numeric, 1))
  from comments where target = p_target and rating is not null and status = 'published'
$$;
grant execute on function public.review_summary(text) to anon, authenticated;

-- Admin overview: everything waiting or recent, with who wrote it
create or replace function public.admin_comments(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select c.*, u.email from comments c left join auth.users u on u.id = c.user_id
    where p_status is null or c.status = p_status order by c.created_at desc limit 300) x), '[]');
end $$;
grant execute on function public.admin_comments(text) to authenticated;

-- ===== 0010_v2_motion =====
-- 1) Two new homepage sections: the 3D laptop showcase and the Universe.
alter table public.homepage_sections drop constraint if exists homepage_sections_key_check;
alter table public.homepage_sections add constraint homepage_sections_key_check
  check (key in ('hero','intro','projects','laptop','creative','tools','universe','now','timeline','articles','contact'));

-- 2) Timeline milestones can show an image or a video.
alter table public.timeline_entries add column if not exists media_url text;

-- 3) Public bundle now includes the order of the most-used tools over the last 30 days
--    (tool slugs ranked by real usage; no counts and nothing about visitors).
create or replace function public.public_bundle() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'settings', coalesce((select data from site_settings where id = 1), '{}'::jsonb),
    'content', coalesce((select jsonb_agg(to_jsonb(c) - 'created_at' order by c.sort_order, c.published_at desc) from content_items c
                where c.status in ('published','scheduled') and c.published_at <= now() and c.visibility <> 'private'), '[]'::jsonb),
    'projects', coalesce((select jsonb_agg(to_jsonb(p) - 'created_at' order by p.sort_order) from projects p
                where p.status in ('published','scheduled') and p.published_at <= now() and p.visibility <> 'private'), '[]'::jsonb),
    'timeline', coalesce((select jsonb_agg(to_jsonb(t) order by t.date) from timeline_entries t where t.status = 'published'), '[]'::jsonb),
    'sections', coalesce((select jsonb_agg(to_jsonb(s) order by s.sort_order) from homepage_sections s), '[]'::jsonb),
    'tools', coalesce((select jsonb_agg(to_jsonb(x) order by x.sort_order) from tool_configs x), '[]'::jsonb),
    'templates', coalesce((select jsonb_agg(to_jsonb(y) order by y.sort_order) from tool_templates y where y.enabled), '[]'::jsonb),
    'popular_tools', coalesce((select jsonb_agg(key order by c desc) from (
                select key, sum(count) c from usage_daily where kind = 'tool' and day > current_date - 30
                group by key having sum(count) >= 3 order by c desc limit 8) u), '[]'::jsonb),
    'generated_at', now()
  )
$$;
grant execute on function public.public_bundle() to anon, authenticated;
