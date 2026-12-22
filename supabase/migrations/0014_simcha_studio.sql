-- Simcha Studio: invitation templates, simcha categories and uploaded fonts.
-- Run once in the Supabase SQL editor.

create table if not exists public.simcha_categories (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  name_he text not null default '' check (char_length(name_he) <= 80),
  sort int not null default 0,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.simcha_templates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  title text not null default '' check (char_length(title) <= 120),
  category text not null references public.simcha_categories(id) on update cascade on delete restrict,
  lang text not null default 'he' check (lang in ('he', 'yi', 'en')),
  width int not null default 1500 check (width between 200 and 8000),
  height int not null default 2100 check (height between 200 and 8000),
  background text not null default '' check (char_length(background) <= 1000),
  layers jsonb not null default '[]'::jsonb check (jsonb_typeof(layers) = 'array'),
  preview text check (char_length(preview) <= 1000),
  published boolean not null default false,
  sort int not null default 1000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists simcha_templates_category on public.simcha_templates (category, sort);
drop trigger if exists simcha_templates_updated on public.simcha_templates;
create trigger simcha_templates_updated before update on public.simcha_templates for each row execute function set_updated_at();

create table if not exists public.simcha_fonts (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 80),
  script text not null default 'he' check (script in ('he', 'en')),
  url text not null check (url ~ '^https://'),
  path text not null default '',
  licensed boolean not null default false,
  license_note text not null default '' check (char_length(license_note) <= 500),
  enabled boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.simcha_categories enable row level security;
alter table public.simcha_templates enable row level security;
alter table public.simcha_fonts enable row level security;

drop policy if exists "public read simcha categories" on public.simcha_categories;
create policy "public read simcha categories" on public.simcha_categories for select using (enabled or public.is_admin());
drop policy if exists "admin all simcha categories" on public.simcha_categories;
create policy "admin all simcha categories" on public.simcha_categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read simcha templates" on public.simcha_templates;
create policy "public read simcha templates" on public.simcha_templates for select using (published or public.is_admin());
drop policy if exists "admin all simcha templates" on public.simcha_templates;
create policy "admin all simcha templates" on public.simcha_templates for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Only fonts marked as licensed for web use are visible to visitors.
drop policy if exists "public read simcha fonts" on public.simcha_fonts;
create policy "public read simcha fonts" on public.simcha_fonts for select using ((enabled and licensed) or public.is_admin());
drop policy if exists "admin all simcha fonts" on public.simcha_fonts;
create policy "admin all simcha fonts" on public.simcha_fonts for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.simcha_categories (id, name, name_he, sort) values
  ('wedding', 'Wedding', 'חתונה', 0),
  ('vort', 'Vort & Engagement', 'ווארט · אירוסין', 1),
  ('lchaim', 'L’chaim', 'לחיים', 2),
  ('tenoyim', 'Tenoyim', 'תנאים', 3),
  ('sheva-brachos', 'Sheva Brachos', 'שבע ברכות', 4),
  ('vach-nacht', 'Vach Nacht', 'וואך נאכט', 5),
  ('bris', 'Bris', 'ברית מילה', 6),
  ('shalom-zachor', 'Shalom Zachor', 'שלום זכר', 7),
  ('kiddush', 'Kiddush', 'קידוש', 8),
  ('baby-boy', 'Baby Boy', 'נולד בן', 9),
  ('baby-girl', 'Baby Girl', 'נולדה בת', 10),
  ('pidyon-haben', 'Pidyon Haben', 'פדיון הבן', 11),
  ('upsherin', 'Upsherin', 'חלאקה', 12),
  ('bar-mitzvah', 'Bar Mitzvah', 'בר מצוה', 13),
  ('bas-mitzvah', 'Bas Mitzvah', 'בת מצוה', 14),
  ('siyum', 'Siyum', 'סיום מסכת', 15),
  ('sefer-torah', 'Hachnosas Sefer Torah', 'הכנסת ספר תורה', 16),
  ('chanukas-habayis', 'Chanukas Habayis', 'חנוכת הבית', 17),
  ('seudas-hodaah', 'Seudas Hodaah', 'סעודת הודאה', 18),
  ('melave-malka', 'Melave Malka', 'מלוה מלכה', 19),
  ('vach-bris', 'Vach Nacht & Bris', 'וואך נאכט וברית', 20),
  ('bas-nacht', 'Bas Nacht', 'בת נאכט', 21),
  ('bavarfen', 'Bavarfen', 'באווארפן', 22),
  ('birthday', 'Birthday', 'יום הולדת', 23),
  ('anniversary', 'Anniversary', 'יום נישואין', 24)
on conflict (id) do nothing;

-- Storage for template backgrounds and fonts (fonts aren't allowed in the media bucket).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('simcha', 'simcha', true, 20971520, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'font/ttf', 'font/otf', 'font/woff', 'font/woff2'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public read simcha files" on storage.objects;
create policy "public read simcha files" on storage.objects for select using (bucket_id = 'simcha');
drop policy if exists "admin upload simcha files" on storage.objects;
create policy "admin upload simcha files" on storage.objects for insert to authenticated with check (bucket_id = 'simcha' and public.is_admin());
drop policy if exists "admin update simcha files" on storage.objects;
create policy "admin update simcha files" on storage.objects for update to authenticated using (bucket_id = 'simcha' and public.is_admin());
drop policy if exists "admin delete simcha files" on storage.objects;
create policy "admin delete simcha files" on storage.objects for delete to authenticated using (bucket_id = 'simcha' and public.is_admin());
