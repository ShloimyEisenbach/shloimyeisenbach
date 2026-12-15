-- Paused or banned visitors lose access to their saved items right away
-- (not only after their current sign-in expires).
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from auth.users where id = auth.uid() and (banned_until is null or banned_until < now()))
$$;
revoke all on function public.is_active_user() from public, anon;
grant execute on function public.is_active_user() to authenticated;

drop policy if exists "own items" on public.saved_items;
create policy "own items" on public.saved_items for all to authenticated
  using (user_id = auth.uid() and public.is_active_user())
  with check (user_id = auth.uid() and public.is_active_user());
