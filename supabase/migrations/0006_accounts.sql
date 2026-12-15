-- Visitor accounts ("Continue with Google"): people can save what they make in the tools.
-- Each person can only ever see, change or delete their own saved items. Not even the admin can read them.

create table if not exists public.saved_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tool text not null check (tool ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  data jsonb not null check (octet_length(data::text) <= 400000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists saved_items_user_idx on public.saved_items (user_id, updated_at desc);

alter table public.saved_items enable row level security;
revoke all on public.saved_items from anon;
grant select, insert, update, delete on public.saved_items to authenticated;
drop policy if exists "own items" on public.saved_items;
create policy "own items" on public.saved_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- At most 100 saved items per person; owner and creation time can't be changed.
create or replace function public.saved_items_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.created_at := now();
    if (select count(*) from saved_items where user_id = new.user_id) >= 100 then
      raise exception 'You can save up to 100 items. Delete some to save more.';
    end if;
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists saved_items_guard on public.saved_items;
create trigger saved_items_guard before insert or update on public.saved_items
  for each row execute function public.saved_items_guard();

-- Lets a visitor permanently delete their own account and everything they saved.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if public.is_admin() then raise exception 'The site owner account can''t be deleted from here.'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
