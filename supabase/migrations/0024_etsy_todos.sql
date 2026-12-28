-- To-dos for the Etsy team, and workflows that create to-dos by themselves. Needs 0017, 0018 and 0019.
-- Everyone with access to the Etsy dashboard can add, assign, change and tick off to-dos. Only the owner can change workflows.
-- Workflows only ever create or tick off to-dos: nothing here changes the Etsy shop or messages anyone.
-- To stay small, a to-do holds only the number of its order or listing. The dashboard looks up the rest,
-- which also keeps to Etsy's limits on how old shown data may be. Finished to-dos are removed after 90 days.

-- May this account be given work? (The owner, or a manager.)
create or replace function public.etsy_on_team(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admin_profiles where user_id = p_user) or exists (select 1 from etsy_managers where user_id = p_user)
$$;
revoke all on function public.etsy_on_team(uuid) from public, anon, authenticated;

-- The names to choose from when assigning. Managers see only the part of each other's email before the @, and never the owner's.
create or replace function public.etsy_team() returns table (user_id uuid, name text)
language sql stable security definer set search_path = public as $$
  select t.user_id, t.name from (
    select a.user_id, 'Owner' as name, 0 as place from admin_profiles a
    union all
    select m.user_id, split_part(m.email, '@', 1), 1 from etsy_managers m where not exists (select 1 from admin_profiles a where a.user_id = m.user_id)
  ) t where public.etsy_role() is not null order by t.place, t.name
$$;
revoke all on function public.etsy_team() from public, anon;
grant execute on function public.etsy_team() to authenticated;

create table if not exists public.etsy_workflows (
  id bigint generated always as identity primary key,
  -- new_order: a paid order comes in. ship_soon: an order must ship within `amount` days.
  -- low_stock: a listing drops to `amount` or fewer. weekly: on the chosen `days` (1 = Monday … 7 = Sunday).
  kind text not null check (kind in ('new_order', 'ship_soon', 'low_stock', 'weekly')),
  steps text[] not null check (cardinality(steps) between 1 and 8), -- one to-do each
  amount int check (amount between 0 and 999),
  days int[] not null default '{}' check (days <@ array[1, 2, 3, 4, 5, 6, 7]),
  due_days int check (due_days between 0 and 60), -- null: no due date (ship_soon always uses the ship-by date)
  assigned_to uuid references auth.users(id) on delete set null,
  auto_done boolean not null default true, -- tick off by itself once the order has shipped or the stock is back
  tz text not null default 'UTC',          -- the owner's time zone, so "today" is his today
  enabled boolean not null default true,
  since timestamptz not null default now(), -- when it was last switched on; older orders are left alone
  seeded boolean not null default false,    -- low_stock: what was already low when it was switched on has been skipped
  created_at timestamptz not null default now(),
  check (kind not in ('ship_soon', 'low_stock') or amount is not null),
  check (kind <> 'weekly' or cardinality(days) > 0)
);

create table if not exists public.etsy_todos (
  id bigint generated always as identity primary key,
  title text not null check (length(btrim(title)) between 1 and 200),
  notes text not null default '' check (length(notes) <= 2000),
  assigned_to uuid references auth.users(id) on delete set null,
  due_on date,
  receipt_id bigint, -- about this order
  listing_id bigint, -- about this listing
  workflow_id bigint references public.etsy_workflows(id) on delete set null,
  auto_done boolean not null default false,
  created_by uuid, -- null: a workflow made it
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_by uuid -- null on a finished to-do: ticked off by itself
);
create index if not exists etsy_todos_open on public.etsy_todos (due_on) where done_at is null;
create index if not exists etsy_todos_done on public.etsy_todos (done_at) where done_at is not null;
create index if not exists etsy_todos_workflow on public.etsy_todos (workflow_id);

-- What each workflow has already acted on, so it happens once, also after its to-do is deleted.
-- subject: an order number, a listing number, or a day (20261228).
create table if not exists public.etsy_workflow_hits (
  workflow_id bigint not null references public.etsy_workflows(id) on delete cascade,
  subject bigint not null,
  at timestamptz not null default now(),
  primary key (workflow_id, subject)
);

-- Who did what and when is filled in here, so it can't be made up in the browser
create or replace function public.etsy_todo_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.created_by := auth.uid(); new.created_at := now(); new.workflow_id := null; new.auto_done := false; new.done_at := null; new.done_by := null;
    else
      new.created_by := old.created_by; new.created_at := old.created_at; new.auto_done := old.auto_done;
      if new.workflow_id is not null then new.workflow_id := old.workflow_id; end if; -- null: its workflow was deleted
      if new.done_at is null then new.done_by := null;
      elsif old.done_at is null then new.done_at := now(); new.done_by := auth.uid();
      else new.done_at := old.done_at; new.done_by := old.done_by; end if;
    end if;
  end if;
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and not etsy_on_team(new.assigned_to) then
    raise exception 'That person isn’t on the team.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.etsy_todo_guard() from public, anon, authenticated;
drop trigger if exists etsy_todo_guard on public.etsy_todos;
create trigger etsy_todo_guard before insert or update on public.etsy_todos for each row execute function public.etsy_todo_guard();

create or replace function public.etsy_workflow_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.kind <> old.kind then raise exception 'Make a new workflow instead.' using errcode = 'check_violation'; end if;
  if exists (select 1 from unnest(new.steps) s where s is null or length(btrim(s)) not between 1 and 200) then raise exception 'Each to-do needs 1 to 200 characters.' using errcode = 'check_violation'; end if;
  if not exists (select 1 from pg_timezone_names where name = new.tz) then new.tz := 'UTC'; end if;
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and not etsy_on_team(new.assigned_to) then
    raise exception 'That person isn’t on the team.' using errcode = 'check_violation';
  end if;
  if tg_op = 'INSERT' or (new.enabled and not old.enabled) then new.since := now(); new.seeded := false; end if;
  if tg_op = 'UPDATE' and new.amount is distinct from old.amount then new.seeded := false; end if;
  return new;
end $$;
revoke all on function public.etsy_workflow_guard() from public, anon, authenticated;
drop trigger if exists etsy_workflow_guard on public.etsy_workflows;
create trigger etsy_workflow_guard before insert or update on public.etsy_workflows for each row execute function public.etsy_workflow_guard();

-- Low stock: note what is low already, so that switching a workflow on doesn't create a pile of to-dos.
-- Waits until the listings have been copied completely.
create or replace function public.etsy_workflow_seed(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from etsy_sync_status where listings_checked_at is not null) then return; end if;
  update etsy_workflows set seeded = true where id = p_id and kind = 'low_stock' and enabled and not seeded;
  if not found then return; end if;
  insert into etsy_workflow_hits (workflow_id, subject)
    select w.id, l.listing_id from etsy_workflows w join etsy_listings l on l.state in ('active', 'sold_out') and l.quantity <= w.amount where w.id = p_id
    on conflict do nothing;
end $$;
revoke all on function public.etsy_workflow_seed(bigint) from public, anon, authenticated;
create or replace function public.etsy_workflow_saved() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'low_stock' and new.enabled and not new.seeded then perform etsy_workflow_seed(new.id); end if;
  return null;
end $$;
revoke all on function public.etsy_workflow_saved() from public, anon, authenticated;
drop trigger if exists etsy_workflow_saved on public.etsy_workflows;
create trigger etsy_workflow_saved after insert or update on public.etsy_workflows for each row execute function public.etsy_workflow_saved();

-- Etsy was disconnected or another shop connected: what is low has to be noted again
create or replace function public.etsy_workflows_reseed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update etsy_workflows set seeded = false where kind = 'low_stock' and seeded;
  return null;
end $$;
revoke all on function public.etsy_workflows_reseed() from public, anon, authenticated;
drop trigger if exists etsy_workflows_reseed on public.etsy_sync_status;
create trigger etsy_workflows_reseed after delete on public.etsy_sync_status for each statement execute function public.etsy_workflows_reseed();

-- A manager who is removed no longer has work assigned
create or replace function public.etsy_unassign() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update etsy_todos set assigned_to = null where assigned_to = old.user_id and done_at is null;
  update etsy_workflows set assigned_to = null where assigned_to = old.user_id;
  return null;
end $$;
revoke all on function public.etsy_unassign() from public, anon, authenticated;
drop trigger if exists etsy_unassign on public.etsy_managers;
create trigger etsy_unassign after delete on public.etsy_managers for each row execute function public.etsy_unassign();

-- Run every workflow that is switched on. The server calls this after each sync (functions/_etsy-after-sync.ts).
-- Safe to call at any time and as often as you like. Returns how many to-dos were created.
create or replace function public.etsy_run_workflows() returns int
language plpgsql security definer set search_path = public as $$
declare w etsy_workflows; today date; n int; made int := 0;
begin
  delete from etsy_todos where done_at < now() - interval '90 days';
  -- Orders are copied for a year at most, so after 400 days an old number can't come back
  delete from etsy_workflow_hits h using etsy_workflows f where f.id = h.workflow_id and f.kind <> 'low_stock' and h.at < now() - interval '400 days';

  -- Tick off what has sorted itself out
  update etsy_todos t set done_at = now() from etsy_orders o
    where t.done_at is null and t.auto_done and o.receipt_id = t.receipt_id and (o.is_shipped or o.status in ('canceled', 'fully refunded'));
  update etsy_todos t set done_at = now() from etsy_workflows f, etsy_listings l
    where t.done_at is null and t.auto_done and f.id = t.workflow_id and f.kind = 'low_stock' and l.listing_id = t.listing_id and l.state = 'active' and l.quantity > f.amount;
  -- Back in stock, so the next time it runs low counts again
  delete from etsy_workflow_hits h using etsy_workflows f, etsy_listings l
    where f.id = h.workflow_id and f.kind = 'low_stock' and l.listing_id = h.subject and l.state = 'active' and l.quantity > f.amount;

  for w in select * from etsy_workflows where enabled order by id loop
    if w.kind = 'low_stock' and not w.seeded then perform etsy_workflow_seed(w.id); continue; end if;
    today := (now() at time zone w.tz)::date;
    with found as (
      select o.receipt_id as subject, o.receipt_id, null::bigint as listing_id,
          case when w.kind = 'ship_soon' then (o.ship_by at time zone w.tz)::date else today + w.due_days end as due_on
        from etsy_orders o
        where w.kind in ('new_order', 'ship_soon') and o.is_paid and not o.is_shipped and o.status not in ('canceled', 'fully refunded')
          and case w.kind when 'new_order' then o.ordered_at >= w.since else (o.ship_by at time zone w.tz)::date between today - 30 and today + w.amount end -- longer overdue: probably just never marked as shipped
      union all
      select l.listing_id, null, l.listing_id, today + w.due_days from etsy_listings l
        where w.kind = 'low_stock' and l.state in ('active', 'sold_out') and l.quantity <= w.amount
      union all
      select to_char(today, 'YYYYMMDD')::bigint, null, null, today + w.due_days
        where w.kind = 'weekly' and extract(isodow from today)::int = any (w.days)
    ), claimed as (
      insert into etsy_workflow_hits (workflow_id, subject) select w.id, f.subject from found f on conflict do nothing returning subject
    )
    insert into etsy_todos (title, assigned_to, due_on, receipt_id, listing_id, workflow_id, auto_done)
      select btrim(s.title), w.assigned_to, f.due_on, f.receipt_id, f.listing_id, w.id, w.auto_done and w.kind <> 'weekly'
      from claimed c join found f on f.subject = c.subject cross join unnest(w.steps) with ordinality s(title, place)
      order by f.subject, s.place;
    get diagnostics n = row_count;
    made := made + n;
  end loop;
  return made;
end $$;
revoke all on function public.etsy_run_workflows() from public, anon, authenticated;
grant execute on function public.etsy_run_workflows() to service_role;

alter table public.etsy_todos enable row level security;
alter table public.etsy_workflows enable row level security;
alter table public.etsy_workflow_hits enable row level security;
revoke all on public.etsy_todos, public.etsy_workflows, public.etsy_workflow_hits from public, anon, authenticated;
grant select, insert, update, delete on public.etsy_todos, public.etsy_workflows, public.etsy_workflow_hits to service_role;
grant select, delete, insert (title, notes, assigned_to, due_on, receipt_id, listing_id), update (title, notes, assigned_to, due_on, receipt_id, listing_id, done_at) on public.etsy_todos to authenticated;
grant select, delete, insert (kind, steps, amount, days, due_days, assigned_to, auto_done, tz, enabled), update (steps, amount, days, due_days, assigned_to, auto_done, tz, enabled) on public.etsy_workflows to authenticated;

drop policy if exists "etsy team reads todos" on public.etsy_todos;
create policy "etsy team reads todos" on public.etsy_todos for select to authenticated using ((select public.etsy_role()) is not null);
drop policy if exists "etsy team adds todos" on public.etsy_todos;
create policy "etsy team adds todos" on public.etsy_todos for insert to authenticated with check ((select public.etsy_role()) is not null);
drop policy if exists "etsy team changes todos" on public.etsy_todos;
create policy "etsy team changes todos" on public.etsy_todos for update to authenticated using ((select public.etsy_role()) is not null) with check ((select public.etsy_role()) is not null);
drop policy if exists "owner or author deletes todos" on public.etsy_todos;
create policy "owner or author deletes todos" on public.etsy_todos for delete to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and created_by = (select auth.uid())));
drop policy if exists "etsy team reads workflows" on public.etsy_workflows;
create policy "etsy team reads workflows" on public.etsy_workflows for select to authenticated using ((select public.etsy_role()) is not null);
drop policy if exists "admin adds workflows" on public.etsy_workflows;
create policy "admin adds workflows" on public.etsy_workflows for insert to authenticated with check (public.is_admin());
drop policy if exists "admin changes workflows" on public.etsy_workflows;
create policy "admin changes workflows" on public.etsy_workflows for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin deletes workflows" on public.etsy_workflows;
create policy "admin deletes workflows" on public.etsy_workflows for delete to authenticated using (public.is_admin());
