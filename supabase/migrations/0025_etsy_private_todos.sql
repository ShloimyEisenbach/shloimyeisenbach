-- To-dos and workflows become private, and everyone on the team can get reminder emails. Needs 0024.
-- A manager sees and changes only the to-dos assigned to them and the workflows they made. The owner sees everything,
-- and is the only one who can give work to somebody else. A to-do that nobody has been given is for the owner alone.
-- Safe to run again. If 0024 is ever run again, run this again right after it: 0024 alone opens the shared list again.

-- ===== Who made it =====
alter table public.etsy_todos add column if not exists by_workflow boolean not null default false; -- created_by is then whose workflow
alter table public.etsy_workflows add column if not exists made_by uuid references auth.users(id) on delete cascade; -- null: made by the owner, before this file

-- The names to choose from: everyone for the owner, only yourself for a manager
create or replace function public.etsy_team() returns table (user_id uuid, name text)
language sql stable security definer set search_path = public as $$
  select t.user_id, t.name from (
    select a.user_id, 'Owner' as name, 0 as place from admin_profiles a
    union all
    select m.user_id, split_part(m.email, '@', 1), 1 from etsy_managers m where not exists (select 1 from admin_profiles a where a.user_id = m.user_id)
  ) t where public.etsy_role() = 'owner' or (public.etsy_role() is not null and t.user_id = auth.uid()) order by t.place, t.name
$$;
revoke all on function public.etsy_team() from public, anon;
grant execute on function public.etsy_team() to authenticated;

create or replace function public.etsy_todo_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); boss boolean := me is not null and is_admin();
begin
  if me is not null then
    if tg_op = 'INSERT' then
      new.created_by := me; new.created_at := now(); new.workflow_id := null; new.by_workflow := false; new.auto_done := false; new.done_at := null; new.done_by := null;
      if not boss then new.assigned_to := me; end if;
    else
      new.created_by := old.created_by; new.created_at := old.created_at; new.auto_done := old.auto_done; new.by_workflow := old.by_workflow;
      if new.workflow_id is not null then new.workflow_id := old.workflow_id; end if; -- null: its workflow was deleted
      if new.done_at is null then new.done_by := null;
      elsif old.done_at is null then new.done_at := now(); new.done_by := me;
      else new.done_at := old.done_at; new.done_by := old.done_by; end if;
      if not boss then new.assigned_to := old.assigned_to;
      elsif new.assigned_to is distinct from old.assigned_to then
        -- Handed over by the owner: the next person doesn't learn who had it before
        new.created_by := me;
        if new.done_by is not null then new.done_by := me; end if;
      end if;
    end if;
  elsif tg_op = 'INSERT' and new.workflow_id is not null then
    new.by_workflow := true;
    select made_by into new.created_by from etsy_workflows where id = new.workflow_id;
  end if;
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and not etsy_on_team(new.assigned_to) then
    raise exception 'That person isn’t on the team.' using errcode = 'check_violation';
  end if;
  return new;
end $$;

create or replace function public.etsy_workflow_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid();
begin
  if me is not null then
    if tg_op = 'INSERT' then
      if (select count(*) from etsy_workflows where made_by = me) >= 30 then raise exception 'You can have up to 30 workflows. Delete one first.' using errcode = 'check_violation'; end if;
      new.made_by := me;
    else new.made_by := old.made_by; end if;
    -- A manager's workflow makes to-dos for that manager only, also when the owner edits it
    if new.made_by is not null and not exists (select 1 from admin_profiles where user_id = new.made_by) then new.assigned_to := new.made_by; end if;
  end if;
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

-- To-dos from before this file: forget which other manager wrote or finished them
update public.etsy_todos set by_workflow = true where workflow_id is not null and not by_workflow;
update public.etsy_todos t set created_by = null
  where created_by is distinct from assigned_to and exists (select 1 from public.etsy_managers m where m.user_id = t.created_by) and not by_workflow;
update public.etsy_todos t set done_by = (select user_id from public.admin_profiles order by created_at limit 1)
  where done_by is distinct from assigned_to and exists (select 1 from public.etsy_managers m where m.user_id = t.done_by);

-- ===== Who may see and change what =====
-- workflow_id is left out: it could be the owner's workflow
revoke select on public.etsy_todos from authenticated;
grant select (id, title, notes, assigned_to, due_on, receipt_id, listing_id, auto_done, created_by, by_workflow, created_at, done_at, done_by) on public.etsy_todos to authenticated;

drop policy if exists "etsy team reads todos" on public.etsy_todos;
drop policy if exists "etsy team adds todos" on public.etsy_todos;
drop policy if exists "etsy team changes todos" on public.etsy_todos;
drop policy if exists "owner or author deletes todos" on public.etsy_todos;
drop policy if exists "own todos: read" on public.etsy_todos;
create policy "own todos: read" on public.etsy_todos for select to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and assigned_to = (select auth.uid())));
drop policy if exists "own todos: add" on public.etsy_todos;
create policy "own todos: add" on public.etsy_todos for insert to authenticated with check (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and assigned_to = (select auth.uid())));
drop policy if exists "own todos: change" on public.etsy_todos;
create policy "own todos: change" on public.etsy_todos for update to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and assigned_to = (select auth.uid()))) with check (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and assigned_to = (select auth.uid())));
-- What the owner gave to a manager, the manager can finish but not delete
drop policy if exists "own todos: delete" on public.etsy_todos;
create policy "own todos: delete" on public.etsy_todos for delete to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and assigned_to = (select auth.uid()) and created_by = (select auth.uid())));

drop policy if exists "etsy team reads workflows" on public.etsy_workflows;
drop policy if exists "admin adds workflows" on public.etsy_workflows;
drop policy if exists "admin changes workflows" on public.etsy_workflows;
drop policy if exists "admin deletes workflows" on public.etsy_workflows;
drop policy if exists "own workflows" on public.etsy_workflows;
create policy "own workflows" on public.etsy_workflows for all to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and made_by = (select auth.uid()))) with check (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and made_by = (select auth.uid())));

-- ===== Reminder emails =====
-- One row per person, off until they switch it on. Everyone sees and changes only their own row, the owner included.
create table if not exists public.etsy_reminders (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  include text not null default 'due' check (include in ('due', 'soon', 'all')), -- due today or late; the next 3 days too; everything open
  hour int not null default 8 check (hour between 0 and 23),
  days int[] not null default '{1,2,3,4,5}' check (days <@ array[1, 2, 3, 4, 5, 6, 7] and cardinality(days) between 1 and 7), -- 1 = Monday
  tz text not null default 'UTC',
  last_on date,          -- the last day that was dealt with, set before the email is sent, so nobody gets two
  sent_at timestamptz,   -- the last email that went out
  problem text,          -- why the last one didn't
  tested_at timestamptz
);
alter table public.etsy_reminders enable row level security;
revoke all on public.etsy_reminders from public, anon, authenticated;
grant select, insert, update, delete on public.etsy_reminders to service_role;
grant select, insert (user_id, enabled, include, hour, days, tz), update (user_id, enabled, include, hour, days, tz) on public.etsy_reminders to authenticated;
drop policy if exists "own reminders" on public.etsy_reminders;
create policy "own reminders" on public.etsy_reminders for all to authenticated
  using ((select public.etsy_role()) is not null and user_id = (select auth.uid()))
  with check ((select public.etsy_role()) is not null and user_id = (select auth.uid()));

create or replace function public.etsy_reminder_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if not exists (select 1 from pg_timezone_names where name = new.tz) then new.tz := 'UTC'; end if;
  -- Switched on or moved after today's time has passed: start tomorrow
  if auth.uid() is not null and new.enabled and (tg_op = 'INSERT' or not old.enabled or new.hour <> old.hour or new.tz <> old.tz)
    and extract(hour from now() at time zone new.tz) >= new.hour then new.last_on := (now() at time zone new.tz)::date; end if;
  return new;
end $$;
revoke all on function public.etsy_reminder_guard() from public, anon, authenticated;
drop trigger if exists etsy_reminder_guard on public.etsy_reminders;
create trigger etsy_reminder_guard before insert or update on public.etsy_reminders for each row execute function public.etsy_reminder_guard();

-- What one person's email says: only to-dos assigned to them (for the owner also those nobody has), at most 50.
-- Null when that person has no access or no confirmed address any more. Notes and shop details stay on the dashboard.
create or replace function public.etsy_reminder_mail(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select jsonb_build_object('user_id', r.user_id, 'email', u.email, 'today', d.today, 'include', r.include,
    'total', (select count(*) from etsy_todos t where t.done_at is null and (t.assigned_to = r.user_id or (t.assigned_to is null and d.boss))
      and (r.include = 'all' or t.due_on <= d.today + case r.include when 'soon' then 3 else 0 end)),
    'todos', coalesce((select jsonb_agg(jsonb_build_object('title', x.title, 'due_on', x.due_on, 'receipt_id', x.receipt_id, 'listing_id', x.listing_id) order by x.due_on nulls last, x.id) from (
      select t.id, t.title, t.due_on, t.receipt_id, t.listing_id from etsy_todos t where t.done_at is null and (t.assigned_to = r.user_id or (t.assigned_to is null and d.boss))
        and (r.include = 'all' or t.due_on <= d.today + case r.include when 'soon' then 3 else 0 end)
      order by t.due_on nulls last, t.id limit 50) x), '[]'))
  from etsy_reminders r join auth.users u on u.id = r.user_id
    cross join lateral (select (now() at time zone r.tz)::date as today, exists (select 1 from admin_profiles a where a.user_id = r.user_id) as boss) d
  where r.user_id = p_user and etsy_on_team(r.user_id) and u.email <> '' and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until < now())
$$;
revoke all on function public.etsy_reminder_mail(uuid) from public, anon, authenticated;

-- The emails to send now. Marks them as dealt with first, so an email can be missed but never sent twice.
-- A missed hour is made up for during the 5 hours after it. People with nothing to do are marked too, and get no email.
create or replace function public.etsy_reminders_due(p_max int default 20) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; mail jsonb; mails jsonb := '[]';
begin
  for r in select e.user_id, (now() at time zone e.tz)::date as today from etsy_reminders e
    where e.enabled and extract(isodow from now() at time zone e.tz)::int = any (e.days)
      and extract(hour from now() at time zone e.tz) between e.hour and e.hour + 5
      and e.last_on is distinct from (now() at time zone e.tz)::date
    order by e.user_id for update skip locked
  loop
    exit when jsonb_array_length(mails) >= p_max; -- the rest go with the next run
    update etsy_reminders set last_on = r.today where user_id = r.user_id;
    mail := etsy_reminder_mail(r.user_id);
    if (mail->>'total')::int > 0 then mails := mails || jsonb_build_array(mail); end if;
  end loop;
  return mails;
end $$;
revoke all on function public.etsy_reminders_due(int) from public, anon, authenticated;
grant execute on function public.etsy_reminders_due(int) to service_role;

-- "Send me a test": the same email right now. Null when it was used less than a minute ago, or the person has no access.
create or replace function public.etsy_reminder_test(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  insert into etsy_reminders as r (user_id, tested_at) values (p_user, now())
    on conflict (user_id) do update set tested_at = now() where r.tested_at is null or r.tested_at < now() - interval '1 minute';
  if not found then return null; end if;
  return etsy_reminder_mail(p_user);
end $$;
revoke all on function public.etsy_reminder_test(uuid) from public, anon, authenticated;
grant execute on function public.etsy_reminder_test(uuid) to service_role;

-- What became of the emails: [{ user_id, problem }], problem null when it was sent
create or replace function public.etsy_reminders_done(p_results jsonb) returns void
language sql security definer set search_path = public as $$
  update etsy_reminders r set problem = left(x.problem, 300), sent_at = case when x.problem is null then now() else r.sent_at end
  from jsonb_to_recordset(p_results) as x(user_id uuid, problem text) where r.user_id = x.user_id
$$;
revoke all on function public.etsy_reminders_done(jsonb) from public, anon, authenticated;
grant execute on function public.etsy_reminders_done(jsonb) to service_role;

-- A manager who is removed: their workflows and reminder settings go, and their open to-dos go back to the owner
create or replace function public.etsy_unassign() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from etsy_reminders where user_id = old.user_id;
  if exists (select 1 from admin_profiles where user_id = old.user_id) then return null; end if;
  delete from etsy_workflows where made_by = old.user_id;
  update etsy_todos set assigned_to = null where assigned_to = old.user_id and done_at is null;
  update etsy_workflows set assigned_to = null where assigned_to = old.user_id;
  return null;
end $$;
