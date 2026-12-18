-- V2: cinematic homepage. Safe to run more than once.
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
