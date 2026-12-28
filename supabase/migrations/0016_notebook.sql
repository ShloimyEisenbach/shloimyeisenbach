-- Idea notebook (/notebook): the cover text and one row per project page.
-- Run once in the Supabase SQL editor. Safe to run again.

create table if not exists public.notebook_settings (
  id int primary key default 1 check (id = 1),
  cover_title text not null default 'Shloimy Eisenbach' check (char_length(cover_title) between 1 and 60),
  opening_line text not null default 'Most of my projects start with a question I can’t leave alone.' check (char_length(opening_line) <= 200),
  updated_at timestamptz not null default now()
);
insert into public.notebook_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.notebook_pages (
  id uuid primary key default gen_random_uuid(),
  sort int not null default 1000,
  title text not null default '' check (char_length(title) <= 80),
  question text not null default '' check (char_length(question) <= 160),
  description text not null default '' check (char_length(description) <= 400),
  status text not null default 'Exploring' check (char_length(status) <= 40),
  link text check (link is null or (char_length(link) <= 500 and (link ~ '^https://' or link ~ '^/[A-Za-z0-9/_?=&#%.-]*$'))),
  style text not null default 'sketch' check (style in ('sketch', 'checklist', 'countdown')),
  image text check (image is null or (char_length(image) <= 1000 and (image ~ '^https://' or image ~ '^/[A-Za-z0-9/_.-]+$'))),
  tasks jsonb not null default '[]'::jsonb check (jsonb_typeof(tasks) = 'array' and jsonb_array_length(tasks) <= 12),
  event_at text check (event_at is null or event_at ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'),
  timezone text not null default 'America/New_York' check (char_length(timezone) <= 64),
  published boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notebook_pages_sort on public.notebook_pages (sort);

drop trigger if exists notebook_pages_updated on public.notebook_pages;
create trigger notebook_pages_updated before update on public.notebook_pages for each row execute function set_updated_at();
drop trigger if exists notebook_settings_updated on public.notebook_settings;
create trigger notebook_settings_updated before update on public.notebook_settings for each row execute function set_updated_at();

alter table public.notebook_settings enable row level security;
alter table public.notebook_pages enable row level security;

-- Visitors see the cover text and the pages that are published and not hidden. The admin sees and edits everything.
drop policy if exists "public read notebook settings" on public.notebook_settings;
create policy "public read notebook settings" on public.notebook_settings for select using (true);
drop policy if exists "admin edits notebook settings" on public.notebook_settings;
create policy "admin edits notebook settings" on public.notebook_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read notebook pages" on public.notebook_pages;
create policy "public read notebook pages" on public.notebook_pages for select using ((published and not hidden) or public.is_admin());
drop policy if exists "admin edits notebook pages" on public.notebook_pages;
create policy "admin edits notebook pages" on public.notebook_pages for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- The two first pages (only when the notebook is still empty)
insert into public.notebook_pages (sort, title, question, description, status, link, style, image, tasks, published)
select * from (values
  (10, 'Shabbos Reminder', 'What still needs doing before Shabbos?',
   'A short list that follows you through Friday, so nothing is left for the last minute.',
   'Building', '/tools/shabbos', 'checklist', null::text,
   '[{"id":"t1","text":"Set the urn","done":false},{"id":"t2","text":"Turn on the blech","done":false},{"id":"t3","text":"Tear toilet paper","done":true},{"id":"t4","text":"Charge the phone off","done":false},{"id":"t5","text":"Light candles 6:42","done":false}]'::jsonb,
   true),
  (20, 'Brush & Bin', 'Could the toilet brush fit into the footprint of the trash can?',
   'One footprint for two things that always stand side by side: the brush docks into a channel in the back of the can.',
   'Exploring', null::text, 'sketch', '/notebook/brush-bin-sketch.svg', '[]'::jsonb, true)
) as v(sort, title, question, description, status, link, style, image, tasks, published)
where not exists (select 1 from public.notebook_pages);
