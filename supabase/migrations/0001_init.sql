-- ShloimyEisenbach.com — initial schema
-- Run in Supabase: SQL Editor → paste → Run (or `supabase db push`).
-- Public visitors can only read published content. Only rows listed in admin_profiles can write.

create extension if not exists pgcrypto;

-- ───────────────────────── helpers ─────────────────────────
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ───────────────────────── admins ─────────────────────────
create table if not exists public.admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Admin',
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_profiles where user_id = auth.uid())
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Promote an existing auth user to admin. Only callable from the SQL editor (postgres role).
create or replace function public.make_admin(p_email text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(p_email);
  if uid is null then raise exception 'No user with email %. Create it first under Authentication → Users.', p_email; end if;
  insert into public.admin_profiles(user_id, display_name) values (uid, split_part(p_email, '@', 1)) on conflict do nothing;
  return 'Admin access granted to ' || p_email;
end $$;
revoke all on function public.make_admin(text) from public, anon, authenticated;

-- ───────────────────────── site settings ─────────────────────────
create table if not exists public.site_settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create trigger site_settings_updated before update on public.site_settings for each row execute function set_updated_at();

-- ───────────────────────── taxonomy ─────────────────────────
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('article','creative','lab','project','tool')),
  name text not null check (char_length(name) between 1 and 60),
  slug text not null,
  sort_order int not null default 0,
  unique (scope, slug)
);
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);

-- ───────────────────────── content ─────────────────────────
create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('article','creative','lab','now')),
  slug text not null check (slug ~ '^[a-z0-9֐-׿]+(-[a-z0-9֐-׿]+)*$' and char_length(slug) <= 90),
  title text not null check (char_length(title) between 1 and 200),
  excerpt text not null default '' check (char_length(excerpt) <= 600),
  body_html text not null default '' check (char_length(body_html) <= 400000),
  cover_url text,
  category text,
  tags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','scheduled','published')),
  visibility text not null default 'public' check (visibility in ('public','unlisted','private')),
  featured boolean not null default false,
  published_at timestamptz,
  sort_order int not null default 0,
  seo_title text check (char_length(seo_title) <= 120),
  seo_description text check (char_length(seo_description) <= 300),
  subtype text,
  media_url text,
  embed_url text,
  story text check (char_length(story) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (type, slug)
);
create index if not exists content_items_public_idx on public.content_items (type, status, visibility, published_at desc);
create trigger content_items_updated before update on public.content_items for each row execute function set_updated_at();

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9\u0590-\u05ff]+(-[a-z0-9\u0590-\u05ff]+)*$' and char_length(slug) <= 90),
  title text not null check (char_length(title) between 1 and 200),
  summary text not null default '' check (char_length(summary) <= 600),
  description_html text not null default '' check (char_length(description_html) <= 400000),
  cover_url text,
  gallery text[] not null default '{}',
  video_url text,
  status_label text not null default 'in-progress' check (status_label in ('idea','in-progress','live','paused','archived')),
  kind text not null default 'app' check (kind in ('app','website','business','experiment','technology')),
  technologies text[] not null default '{}',
  launch_date date,
  external_url text,
  story text check (char_length(story) <= 5000),
  featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft','scheduled','published')),
  visibility text not null default 'public' check (visibility in ('public','unlisted','private')),
  published_at timestamptz,
  sort_order int not null default 0,
  seo_title text, seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_public_idx on public.projects (status, visibility, published_at desc);
create trigger projects_updated before update on public.projects for each row execute function set_updated_at();

create table if not exists public.timeline_entries (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  kind text not null default 'milestone' check (kind in ('milestone','project','achievement','life')),
  link text,
  status text not null default 'published' check (status in ('draft','published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists timeline_date_idx on public.timeline_entries (date);
create trigger timeline_updated before update on public.timeline_entries for each row execute function set_updated_at();

create table if not exists public.homepage_sections (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key in ('hero','intro','projects','creative','tools','now','timeline','articles','contact')),
  title text not null default '',
  subtitle text not null default '',
  enabled boolean not null default true,
  sort_order int not null default 0
);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  path text not null unique,
  url text not null,
  mime text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  width int, height int,
  alt text not null default '' check (char_length(alt) <= 300),
  folder text not null default 'general',
  created_at timestamptz not null default now()
);

create table if not exists public.tool_configs (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  enabled boolean not null default true,
  featured boolean not null default false,
  title text, description text, instructions text,
  category text,
  daily_limit int check (daily_limit is null or daily_limit > 0),
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.tool_templates (
  id uuid primary key default gen_random_uuid(),
  tool_slug text not null,
  name text not null check (char_length(name) between 1 and 80),
  config jsonb not null default '{}'::jsonb check (pg_column_size(config) < 20000),
  enabled boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 200),
  topic text not null default 'general' check (char_length(topic) <= 40),
  message text not null check (char_length(message) between 10 and 5000),
  ip_hash text not null,
  status text not null default 'new' check (status in ('new','read','archived')),
  created_at timestamptz not null default now()
);
create index if not exists contact_rate_idx on public.contact_messages (ip_hash, created_at desc);

-- Anonymous aggregated counts only (no IPs, no IDs)
create table if not exists public.usage_daily (
  day date not null default current_date,
  kind text not null check (kind in ('tool','page')),
  key text not null check (key ~ '^[a-z0-9/_-]{1,80}$'),
  count int not null default 0,
  primary key (day, kind, key)
);

create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  action text not null,
  entity text not null,
  entity_id text,
  title text,
  created_at timestamptz not null default now()
);

-- ───────────────────────── activity triggers ─────────────────────────
create or replace function public.log_activity() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; t text;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  begin t := to_jsonb(r)->>'title'; exception when others then t := null; end;
  insert into public.activity_log(action, entity, entity_id, title) values (lower(tg_op), tg_table_name, to_jsonb(r)->>'id', coalesce(t, to_jsonb(r)->>'slug', to_jsonb(r)->>'path'));
  delete from public.activity_log where id < (select max(id) - 500 from public.activity_log);
  return null;
end $$;
create trigger content_activity after insert or update or delete on public.content_items for each row execute function log_activity();
create trigger project_activity after insert or update or delete on public.projects for each row execute function log_activity();
create trigger media_activity after insert or delete on public.media_assets for each row execute function log_activity();
create trigger timeline_activity after insert or update or delete on public.timeline_entries for each row execute function log_activity();

-- keep tags table in sync with tags used
create or replace function public.sync_tags() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.tags(name) select distinct unnest(new.tags) on conflict do nothing;
  return new;
end $$;
create trigger content_tags_sync after insert or update of tags on public.content_items for each row execute function sync_tags();

-- media quota: refuse uploads beyond the configured limit (default 800 MB of the 1 GB free tier)
create or replace function public.enforce_media_quota() returns trigger language plpgsql security definer set search_path = public as $$
declare used bigint; quota bigint;
begin
  select coalesce(sum(size_bytes), 0) into used from public.media_assets;
  select coalesce((data->>'media_quota_mb')::bigint, 800) * 1048576 into quota from public.site_settings where id = 1;
  if used + new.size_bytes > coalesce(quota, 800 * 1048576) then
    raise exception 'Storage quota reached: % MB used of % MB. Delete unused media first.', used / 1048576, coalesce(quota, 838860800) / 1048576;
  end if;
  return new;
end $$;
create trigger media_quota before insert on public.media_assets for each row execute function enforce_media_quota();

-- ───────────────────────── Row Level Security ─────────────────────────
alter table public.admin_profiles enable row level security;
alter table public.site_settings enable row level security;
alter table public.categories enable row level security;
alter table public.tags enable row level security;
alter table public.content_items enable row level security;
alter table public.projects enable row level security;
alter table public.timeline_entries enable row level security;
alter table public.homepage_sections enable row level security;
alter table public.media_assets enable row level security;
alter table public.tool_configs enable row level security;
alter table public.tool_templates enable row level security;
alter table public.contact_messages enable row level security;
alter table public.usage_daily enable row level security;
alter table public.activity_log enable row level security;

create policy "admins read own profile" on public.admin_profiles for select using (user_id = auth.uid());

-- public read of published, non-private content (scheduled items appear once their time passes)
create policy "public read settings" on public.site_settings for select using (true);
create policy "public read categories" on public.categories for select using (true);
create policy "public read tags" on public.tags for select using (true);
create policy "public read content" on public.content_items for select using (status in ('published','scheduled') and published_at <= now() and visibility <> 'private');
create policy "public read projects" on public.projects for select using (status in ('published','scheduled') and published_at <= now() and visibility <> 'private');
create policy "public read timeline" on public.timeline_entries for select using (status = 'published');
create policy "public read sections" on public.homepage_sections for select using (true);
create policy "public read tool configs" on public.tool_configs for select using (true);
create policy "public read templates" on public.tool_templates for select using (enabled);
create policy "public read media" on public.media_assets for select using (true);

-- admin full access
do $$
declare t text;
begin
  foreach t in array array['site_settings','categories','tags','content_items','projects','timeline_entries','homepage_sections','media_assets','tool_configs','tool_templates','contact_messages','usage_daily','activity_log']
  loop
    execute format('create policy "admin all %1$s" on public.%1$I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;
-- contact messages and usage: no public access at all (written only by server functions with the service role)

-- ───────────────────────── RPCs ─────────────────────────
-- Everything the public site needs in one round trip; cached at the edge by functions/api/content.ts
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
    'generated_at', now()
  )
$$;
grant execute on function public.public_bundle() to anon, authenticated;

-- Contact form: called only by the Cloudflare function with the service role key.
create or replace function public.submit_contact(p_name text, p_email text, p_topic text, p_message text, p_ip_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare recent int; total int;
begin
  select count(*) into recent from contact_messages where ip_hash = p_ip_hash and created_at > now() - interval '1 hour';
  if recent >= 3 then return jsonb_build_object('ok', false, 'error', 'Too many messages from your connection. Try again in an hour.'); end if;
  select count(*) into total from contact_messages where created_at > now() - interval '1 day';
  if total >= 200 then return jsonb_build_object('ok', false, 'error', 'The inbox is full for today. Try again tomorrow.'); end if;
  insert into contact_messages(name, email, topic, message, ip_hash) values (left(p_name,120), left(p_email,200), left(coalesce(p_topic,'general'),40), left(p_message,5000), p_ip_hash);
  delete from contact_messages where status = 'archived' and created_at < now() - interval '1 year';
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.submit_contact(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.submit_contact(text,text,text,text,text) to service_role;

create or replace function public.track_usage(p_kind text, p_key text) returns void
language sql security definer set search_path = public as $$
  insert into usage_daily(day, kind, key, count) values (current_date, p_kind, p_key, 1)
  on conflict (day, kind, key) do update set count = usage_daily.count + 1;
  delete from usage_daily where day < current_date - 400;
$$;
revoke all on function public.track_usage(text,text) from public, anon, authenticated;
grant execute on function public.track_usage(text,text) to service_role;

-- Dashboard numbers (admins only)
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not authorized'; end if;
  return jsonb_build_object(
    'published', (select count(*) from content_items where status <> 'draft') + (select count(*) from projects where status <> 'draft'),
    'drafts', (select count(*) from content_items where status = 'draft') + (select count(*) from projects where status = 'draft'),
    'scheduled', (select count(*) from content_items where status = 'scheduled' and published_at > now()) + (select count(*) from projects where status = 'scheduled' and published_at > now()),
    'messages_new', (select count(*) from contact_messages where status = 'new'),
    'media_bytes', (select coalesce(sum(size_bytes),0) from media_assets),
    'media_count', (select count(*) from media_assets),
    'db_bytes', pg_database_size(current_database()),
    'usage_30d', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'kind', kind, 'count', c) order by c desc) from (select kind, key, sum(count) c from usage_daily where day > current_date - 30 group by kind, key order by c desc limit 20) u), '[]'::jsonb),
    'usage_total_30d', (select coalesce(sum(count),0) from usage_daily where day > current_date - 30),
    'activity', coalesce((select jsonb_agg(a order by a.id desc) from (select * from activity_log order by id desc limit 15) a), '[]'::jsonb)
  );
end $$;
grant execute on function public.admin_stats() to authenticated;

-- ───────────────────────── Storage ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760, array['image/jpeg','image/png','image/webp','image/gif','image/avif','application/pdf','audio/mpeg','audio/mp4','audio/ogg','video/mp4','video/webm'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "public read media files" on storage.objects for select using (bucket_id = 'media');
create policy "admin upload media" on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_admin());
create policy "admin update media" on storage.objects for update to authenticated using (bucket_id = 'media' and public.is_admin());
create policy "admin delete media" on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_admin());
