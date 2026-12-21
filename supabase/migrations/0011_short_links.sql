-- Short share links: shloimyeisenbach.com/s/abc123 opens a tool creation (countdown, invitation…)
-- and shows its own picture in WhatsApp and other link previews.
-- Only the site's server (secret key) reads and writes this table. Visitors never touch it directly.
create table if not exists public.short_links (
  code text primary key check (code ~ '^[A-Za-z0-9]{6,12}$'),
  target text not null check (target like '/tools/%' and length(target) <= 8000),
  title text not null default '' check (length(title) <= 120),
  description text not null default '' check (length(description) <= 200),
  image text check (image is null or length(image) <= 300),
  ip_hash text,
  hits int not null default 0,
  created_at timestamptz not null default now(),
  last_opened timestamptz
);
create index if not exists short_links_created on public.short_links (created_at);
create index if not exists short_links_ip on public.short_links (ip_hash, created_at);
alter table public.short_links enable row level security;
-- No policies on purpose: the anon and signed-in roles can't read or write it.

-- Opening a link: return it and count the visit in one call.
create or replace function public.open_short_link(p_code text) returns public.short_links
language sql security definer set search_path = public as $$
  update short_links set hits = hits + 1, last_opened = now() where code = p_code returning *;
$$;
revoke all on function public.open_short_link(text) from public, anon, authenticated;
grant execute on function public.open_short_link(text) to service_role;
