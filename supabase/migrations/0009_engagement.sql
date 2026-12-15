-- 1) Admin login code: once the admin has turned on an authenticator app, admin access
--    requires a session that passed the code (aal2). Before that, nothing changes.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from public.admin_profiles where user_id = auth.uid())
    and (
      not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
      or coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
    )
$$;

-- Account deletion must never remove an admin, whether or not they passed the code
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from public.admin_profiles where user_id = auth.uid()) then raise exception 'The site owner account can''t be deleted from here.'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- 2) Reactions (👏): counts are public; votes are recorded by the server, one per visitor per item
create table if not exists public.reactions (
  target text primary key check (target ~ '^(article|project|creative|lab|tool):[a-z0-9-]{1,90}$'),
  count int not null default 0
);
create table if not exists public.reaction_votes (
  target text not null, voter text not null, at timestamptz not null default now(),
  primary key (target, voter)
);
create index if not exists reaction_votes_voter_idx on public.reaction_votes (voter, at desc);
alter table public.reactions enable row level security;
alter table public.reaction_votes enable row level security;
drop policy if exists "public read reactions" on public.reactions;
create policy "public read reactions" on public.reactions for select using (true);
grant select on public.reactions to anon, authenticated;

create or replace function public.react(p_target text, p_voter text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_target !~ '^(article|project|creative|lab|tool):[a-z0-9-]{1,90}$' or char_length(p_voter) <> 64 then raise exception 'bad request'; end if;
  if (select count(*) from reaction_votes where voter = p_voter and at > now() - interval '1 hour') >= 60 then
    return (select count from reactions where target = p_target);
  end if;
  insert into reaction_votes (target, voter) values (p_target, p_voter) on conflict do nothing;
  if found then
    insert into reactions (target, count) values (p_target, 1) on conflict (target) do update set count = reactions.count + 1;
  end if;
  return coalesce((select count from reactions where target = p_target), 0);
end $$;
revoke all on function public.react(text, text) from public, anon, authenticated;
grant execute on function public.react(text, text) to service_role;

-- 3) Comments and reviews: signed-in visitors only; reviews (with stars) are for tools, one per person per tool
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  target text not null check (target ~ '^(article|project|creative|lab|tool):[a-z0-9-]{1,90}$'),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author_name text not null default '' check (char_length(author_name) <= 80),
  body text not null check (char_length(body) between 2 and 2000),
  rating int check (rating between 1 and 5),
  status text not null default 'published' check (status in ('published', 'pending', 'hidden')),
  reply text check (char_length(reply) <= 2000),
  replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists comments_target_idx on public.comments (target, created_at desc);
create index if not exists comments_recent_idx on public.comments (created_at desc);
create unique index if not exists one_review_per_person on public.comments (target, user_id) where rating is not null;

alter table public.comments enable row level security;
grant select on public.comments to anon, authenticated;
grant insert, update, delete on public.comments to authenticated;
drop policy if exists "read published comments" on public.comments;
create policy "read published comments" on public.comments for select
  using (status = 'published' or user_id = auth.uid() or public.is_admin());
drop policy if exists "post own comments" on public.comments;
create policy "post own comments" on public.comments for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user());
drop policy if exists "delete own comments" on public.comments;
create policy "delete own comments" on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists "admin moderates comments" on public.comments;
create policy "admin moderates comments" on public.comments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Name comes from the account, status from the owner's setting; limits stop flooding
create or replace function public.comments_guard() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare hold boolean;
begin
  if tg_op = 'INSERT' then
    if exists (select 1 from public.admin_profiles where user_id = auth.uid()) and public.is_admin() then
      new.status := 'published';
    else
      select coalesce((data->>'comments_hold')::boolean, false) into hold from public.site_settings where id = 1;
      new.status := case when hold then 'pending' else 'published' end;
      new.reply := null; new.replied_at := null;
    end if;
    new.user_id := auth.uid();
    new.created_at := now();
    new.author_name := left(coalesce(nullif(trim((select raw_user_meta_data->>'full_name' from auth.users where id = auth.uid())), ''), 'Visitor'), 80);
    if new.target like 'tool:%' then
      if new.rating is null then raise exception 'Choose a star rating.'; end if;
    else
      new.rating := null;
    end if;
    if (select count(*) from comments where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
      raise exception 'You''ve posted a lot in the last hour. Try again later.';
    end if;
  else
    -- only the admin updates (policy); keep the author's text and identity
    new.user_id := old.user_id; new.author_name := old.author_name; new.body := old.body; new.rating := old.rating;
    new.target := old.target; new.created_at := old.created_at;
    if new.reply is distinct from old.reply then new.replied_at := case when new.reply is null then null else now() end; end if;
  end if;
  return new;
end $$;
drop trigger if exists comments_guard on public.comments;
create trigger comments_guard before insert or update on public.comments for each row execute function public.comments_guard();

-- Star averages for tools
create or replace function public.review_summary(p_target text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('count', count(*), 'average', round(avg(rating)::numeric, 1))
  from comments where target = p_target and rating is not null and status = 'published'
$$;
grant execute on function public.review_summary(text) to anon, authenticated;

-- Admin overview: everything waiting or recent, with who wrote it
create or replace function public.admin_comments(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'Not authorized'; end if;
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select c.*, u.email from comments c left join auth.users u on u.id = c.user_id
    where p_status is null or c.status = p_status order by c.created_at desc limit 300) x), '[]');
end $$;
grant execute on function public.admin_comments(text) to authenticated;
