-- To-dos, continued: a workflow for personalized orders, and comments on to-dos. Needs 0025. Safe to run again.
-- If 0024 is ever run again, run 0025 and then this again right after it.

-- ===== Workflow for personalized orders =====
alter table public.etsy_workflows drop constraint if exists etsy_workflows_kind_check;
alter table public.etsy_workflows add constraint etsy_workflows_kind_check check (kind in ('new_order', 'personalized_order', 'ship_soon', 'low_stock', 'weekly'));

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
        where w.kind in ('new_order', 'personalized_order', 'ship_soon') and o.is_paid and o.status not in ('canceled', 'fully refunded')
          -- Buying a label on Etsy marks an order as shipped, often before a personalized item is even made. So those still count,
          -- unless the to-do would be ticked off for having shipped anyway.
          and (not o.is_shipped or (w.kind = 'personalized_order' and not w.auto_done))
          and (w.kind <> 'personalized_order' or o.items @> '[{"personalized": true}]') -- the same check as etsy_printer_find in 0023
          and case when w.kind in ('new_order', 'personalized_order') then o.ordered_at >= w.since else (o.ship_by at time zone w.tz)::date between today - 30 and today + w.amount end -- longer overdue: probably just never marked as shipped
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

-- ===== Comments =====
-- Between the owner and the person a to-do belongs to. for_user is who that was when the comment was written: when the owner gives
-- the to-do to somebody else, the next person doesn't see what was said before. Comments go when their to-do goes.
create table if not exists public.etsy_todo_comments (
  id bigint generated always as identity primary key,
  todo_id bigint not null references public.etsy_todos(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 1000),
  created_by uuid not null,
  for_user uuid,
  created_at timestamptz not null default now()
);
create index if not exists etsy_todo_comments_todo on public.etsy_todo_comments (todo_id);

create or replace function public.etsy_comment_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid();
begin
  if me is null then return new; end if;
  new.created_by := me; new.created_at := now(); new.body := btrim(new.body);
  new.for_user := (select assigned_to from etsy_todos where id = new.todo_id);
  -- Counts only what this person can see, so an earlier conversation with somebody else neither shows nor uses up the room.
  -- Only said to someone who may comment here; everybody else is refused by the policy below, whatever the to-do holds
  if (is_admin() or new.for_user = me) and (select count(*) from etsy_todo_comments where todo_id = new.todo_id and for_user is not distinct from new.for_user) >= 200 then
    raise exception 'There can be up to 200 comments here. Delete one first.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.etsy_comment_guard() from public, anon, authenticated;
drop trigger if exists etsy_comment_guard on public.etsy_todo_comments;
create trigger etsy_comment_guard before insert on public.etsy_todo_comments for each row execute function public.etsy_comment_guard();

alter table public.etsy_todo_comments enable row level security;
revoke all on public.etsy_todo_comments from public, anon, authenticated;
grant select, insert, update, delete on public.etsy_todo_comments to service_role;
-- for_user stays unreadable, and comments can't be changed, only deleted
grant select (id, todo_id, body, created_by, created_at), insert (todo_id, body), delete on public.etsy_todo_comments to authenticated;

-- The to-do itself has to be visible too, which its own policy decides
drop policy if exists "own comments: read" on public.etsy_todo_comments;
create policy "own comments: read" on public.etsy_todo_comments for select to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and for_user = (select auth.uid())
    and exists (select 1 from public.etsy_todos t where t.id = todo_id and t.assigned_to = (select auth.uid()))));
drop policy if exists "own comments: add" on public.etsy_todo_comments;
create policy "own comments: add" on public.etsy_todo_comments for insert to authenticated with check (
  created_by = (select auth.uid()) and ((select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and for_user = (select auth.uid()))));
drop policy if exists "own comments: delete" on public.etsy_todo_comments;
create policy "own comments: delete" on public.etsy_todo_comments for delete to authenticated using (
  (select public.etsy_role()) = 'owner' or ((select public.etsy_role()) is not null and for_user = (select auth.uid()) and created_by = (select auth.uid())
    and exists (select 1 from public.etsy_todos t where t.id = todo_id and t.assigned_to = (select auth.uid()))));
