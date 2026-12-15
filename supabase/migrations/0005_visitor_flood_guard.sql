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
