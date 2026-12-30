-- Guest replies (RSVP): a signed-in host makes an event, guests with the link reply without an account.
-- Only the host can see the replies. Safe to run more than once.
create table if not exists public.rsvp_events (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  details jsonb not null check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 12000),
  closed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rsvp_events_owner on public.rsvp_events (owner, created_at);

create table if not exists public.rsvp_replies (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.rsvp_events(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  status text not null check (status in ('yes', 'maybe', 'no')),
  men smallint not null default 0 check (men between 0 and 50),
  women smallint not null default 0 check (women between 0 and 50),
  children smallint not null default 0 check (children between 0 and 50),
  phone text not null default '' check (length(phone) <= 40),
  note text not null default '' check (length(note) <= 500),
  by_host boolean not null default true,
  edit_key text check (edit_key is null or length(edit_key) = 64),
  ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rsvp_replies_event on public.rsvp_replies (event_id, created_at);
create index if not exists rsvp_replies_ip on public.rsvp_replies (ip_hash, updated_at) where ip_hash is not null;
create unique index if not exists rsvp_replies_edit on public.rsvp_replies (event_id, edit_key) where edit_key is not null;

alter table public.rsvp_events enable row level security;
alter table public.rsvp_replies enable row level security;

drop policy if exists "host manages own events" on public.rsvp_events;
create policy "host manages own events" on public.rsvp_events for all to authenticated
  using (owner = auth.uid() and public.is_active_user()) with check (owner = auth.uid() and public.is_active_user());
drop policy if exists "host manages replies" on public.rsvp_replies;
create policy "host manages replies" on public.rsvp_replies for all to authenticated
  using (public.is_active_user() and exists (select 1 from public.rsvp_events e where e.id = event_id and e.owner = auth.uid()))
  with check (public.is_active_user() and exists (select 1 from public.rsvp_events e where e.id = event_id and e.owner = auth.uid()));

-- The host never sees a guest's change key or connection fingerprint, and can't move a reply to another event.
revoke all on public.rsvp_events, public.rsvp_replies from anon, authenticated;
grant select, delete on public.rsvp_events to authenticated;
grant insert (title, details, closed) on public.rsvp_events to authenticated;
grant update (title, details, closed) on public.rsvp_events to authenticated;
grant select (id, event_id, name, status, men, women, children, phone, note, by_host, created_at, updated_at) on public.rsvp_replies to authenticated;
grant insert (event_id, name, status, men, women, children, phone, note) on public.rsvp_replies to authenticated;
grant update (name, status, men, women, children, phone, note) on public.rsvp_replies to authenticated;
grant delete on public.rsvp_replies to authenticated;
grant all on public.rsvp_events, public.rsvp_replies to service_role;

create or replace function public.rsvp_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if tg_table_name = 'rsvp_events' then
      if (select count(*) from rsvp_events where owner = new.owner and created_at > now() - interval '1 day') >= 20 then
        raise exception 'Too many new events in one day. Try again tomorrow.';
      end if;
    else
      -- One at a time per event, so the limit holds when many replies arrive together
      perform 1 from rsvp_events where id = new.event_id for no key update;
      -- A guest changing an earlier reply is not a new one
      if not exists (select 1 from rsvp_replies where event_id = new.event_id and edit_key = new.edit_key)
         and (select count(*) from rsvp_replies where event_id = new.event_id) >= 3000 then
        raise exception 'This event has reached its limit of replies.';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.rsvp_guard() from public, anon, authenticated;
drop trigger if exists rsvp_events_guard on public.rsvp_events;
create trigger rsvp_events_guard before insert or update on public.rsvp_events for each row execute function public.rsvp_guard();
drop trigger if exists rsvp_replies_guard on public.rsvp_replies;
create trigger rsvp_replies_guard before insert or update on public.rsvp_replies for each row execute function public.rsvp_guard();

-- What a guest with the link sees: the invitation, never who made it or who replied.
create or replace function public.get_rsvp_event(p_id uuid)
returns table (id uuid, title text, details jsonb, closed boolean)
language sql stable security definer set search_path = public as $$
  select e.id, e.title, e.details, e.closed from rsvp_events e where e.id = p_id;
$$;
revoke all on function public.get_rsvp_event(uuid) from public;
grant execute on function public.get_rsvp_event(uuid) to anon, authenticated, service_role;

-- A guest's reply. Only the site's own server calls this, after its checks. The same key changes the same reply.
create or replace function public.submit_rsvp(p_event uuid, p_key text, p_name text, p_status text, p_men int, p_women int, p_children int, p_phone text, p_note text, p_ip_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_closed boolean; v_until text;
begin
  select closed, details->>'until' into v_closed, v_until from rsvp_events where id = p_event;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  -- The last day to reply is over once it has ended everywhere; the guest's page goes by the guest's own clock
  if v_closed or (v_until ~ '^\d{4}-\d{2}-\d{2}$' and to_char(now() at time zone 'Etc/GMT+12', 'YYYY-MM-DD') > v_until) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if (select count(*) from rsvp_replies where ip_hash = p_ip_hash and updated_at > now() - interval '1 hour') >= 40 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  insert into rsvp_replies (event_id, edit_key, name, status, men, women, children, phone, note, by_host, ip_hash)
  values (p_event, p_key, p_name, p_status, p_men, p_women, p_children, p_phone, p_note, false, p_ip_hash)
  on conflict (event_id, edit_key) where edit_key is not null
  do update set name = excluded.name, status = excluded.status, men = excluded.men, women = excluded.women, children = excluded.children, phone = excluded.phone, note = excluded.note, ip_hash = excluded.ip_hash;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.submit_rsvp(uuid, text, text, text, int, int, int, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_rsvp(uuid, text, text, text, int, int, int, text, text, text) to service_role;

-- Short links (with a picture in WhatsApp previews) may now also point to an RSVP page.
alter table public.short_links drop constraint if exists short_links_target_check;
alter table public.short_links add constraint short_links_target_check
  check ((target like '/tools/%' or target ~ '^/(simcha/v|rsvp)/[0-9a-f-]{36}$') and length(target) <= 8000);
