-- Simcha Studio share links: a signed-in visitor can share a finished design as a link.
-- Anyone with the link can view it (and download it); nobody can list other people's designs.
create table if not exists public.simcha_shares (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  template_slug text not null check (template_slug ~ '^[a-z0-9-]{1,80}$'),
  title text not null default '' check (length(title) <= 120),
  data jsonb not null check (octet_length(data::text) <= 600000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists simcha_shares_owner on public.simcha_shares (owner, created_at);
alter table public.simcha_shares enable row level security;

drop policy if exists "owner adds shares" on public.simcha_shares;
create policy "owner adds shares" on public.simcha_shares for insert to authenticated
  with check (owner = auth.uid() and public.is_active_user());
drop policy if exists "owner updates shares" on public.simcha_shares;
create policy "owner updates shares" on public.simcha_shares for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid() and public.is_active_user());
drop policy if exists "owner reads shares" on public.simcha_shares;
create policy "owner reads shares" on public.simcha_shares for select to authenticated using (owner = auth.uid() or public.is_admin());
drop policy if exists "owner removes shares" on public.simcha_shares;
create policy "owner removes shares" on public.simcha_shares for delete to authenticated using (owner = auth.uid() or public.is_admin());

-- At most 20 new shared designs an hour per person; keep the change time current.
create or replace function public.simcha_shares_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from simcha_shares where owner = new.owner and created_at > now() - interval '1 hour') >= 20 then
      raise exception 'Too many shared designs in a short time. Try again in a little while.';
    end if;
  else
    new.owner := old.owner; new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists simcha_shares_guard on public.simcha_shares;
create trigger simcha_shares_guard before insert or update on public.simcha_shares for each row execute function public.simcha_shares_guard();

-- Opening a shared link: one design by its id, nothing else.
create or replace function public.get_simcha_share(p_id uuid)
returns table (id uuid, template_slug text, title text, data jsonb, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.template_slug, s.title, s.data, s.updated_at from simcha_shares s where s.id = p_id;
$$;
revoke all on function public.get_simcha_share(uuid) from public;
grant execute on function public.get_simcha_share(uuid) to anon, authenticated;

-- Pictures in shared designs. Public to view by their (unguessable) address, but not listable.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('simcha-shares', 'simcha-shares', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "visitors upload own share pictures" on storage.objects;
create policy "visitors upload own share pictures" on storage.objects for insert to authenticated
  with check (bucket_id = 'simcha-shares' and (storage.foldername(name))[1] = auth.uid()::text and public.is_active_user());

-- Short links (with a picture in WhatsApp previews) may now also point to a shared design.
alter table public.short_links drop constraint if exists short_links_target_check;
alter table public.short_links add constraint short_links_target_check
  check ((target like '/tools/%' or target ~ '^/simcha/v/[0-9a-f-]{36}$') and length(target) <= 8000);
