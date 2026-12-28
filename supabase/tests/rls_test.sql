-- Security checks. Run against a database with 0001_init.sql + seed.sql applied.
-- Every check raises an exception on failure.
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000000001', 'owner@example.com'), ('00000000-0000-0000-0000-000000000002', 'stranger@example.com') on conflict do nothing;
select public.make_admin('owner@example.com');
insert into public.content_items (type, slug, title, status, published_at) values ('article', 'secret-draft', 'Secret draft', 'draft', null);
insert into public.content_items (type, slug, title, status, published_at) values ('article', 'future-post', 'Future', 'scheduled', now() + interval '1 day');

-- anon
set role anon;
do $$ begin
  if exists (select 1 from public.content_items where slug in ('secret-draft','future-post')) then raise exception 'FAIL: anon can see drafts or future scheduled posts'; end if;
  if (select count(*) from public.content_items) = 0 then raise exception 'FAIL: anon cannot see published content'; end if;
  begin insert into public.content_items (type, slug, title) values ('article','hack','hack'); raise exception 'FAIL: anon insert allowed';
  exception when insufficient_privilege then null; when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  if exists (select 1 from public.contact_messages) then raise exception 'FAIL: anon can read messages'; end if;
  begin perform public.submit_contact('a','b@c.d','x','hello there friend','ip'); raise exception 'FAIL: anon can call submit_contact';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_stats(); raise exception 'FAIL: anon can read admin stats';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  if (public.public_bundle()->'content') @? '$[*] ? (@.slug == "secret-draft")' then raise exception 'FAIL: bundle leaks drafts'; end if;
  raise notice 'anon checks passed';
end $$;
reset role;

-- authenticated non-admin
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  update public.content_items set title = 'pwned';
  if exists (select 1 from public.content_items where title = 'pwned') then raise exception 'FAIL: non-admin update allowed'; end if;
  begin insert into public.admin_profiles(user_id) values ('00000000-0000-0000-0000-000000000002'); raise exception 'FAIL: self-promotion allowed';
  exception when insufficient_privilege then null; when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  raise notice 'non-admin checks passed';
end $$;
reset role;

-- admin
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin
  if not exists (select 1 from public.content_items where slug = 'secret-draft') then raise exception 'FAIL: admin cannot see drafts'; end if;
  update public.content_items set title = 'Edited' where slug = 'secret-draft';
  if not exists (select 1 from public.content_items where title = 'Edited') then raise exception 'FAIL: admin cannot edit'; end if;
  perform public.admin_stats();
  raise notice 'admin checks passed';
end $$;
reset role;

-- service role: contact rate limiting
set role service_role;
do $$ declare r jsonb; begin
  perform public.submit_contact('A','a@b.co','general','first message ok','hash1');
  perform public.submit_contact('A','a@b.co','general','second message ok','hash1');
  perform public.submit_contact('A','a@b.co','general','third message ok','hash1');
  r := public.submit_contact('A','a@b.co','general','fourth should fail','hash1');
  if (r->>'ok')::boolean then raise exception 'FAIL: contact rate limit not enforced'; end if;
  perform public.track_usage('tool','countdown');
  raise notice 'service checks passed';
end $$;
reset role;

-- Simcha Studio share links: owners write their own, anyone can open one by id, nobody can list them
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ declare sid uuid; begin
  insert into public.simcha_shares (template_slug, title, data) values ('bris-he', 'Test', '{"layers":[]}') returning id into sid;
  begin insert into public.simcha_shares (owner, template_slug, data) values ('00000000-0000-0000-0000-000000000001', 'bris-he', '{}'); raise exception 'FAIL: share for someone else allowed';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  perform set_config('simcha.sid', sid::text, false);
end $$;
reset role;
set role anon;
do $$ begin
  if exists (select 1 from public.simcha_shares) then raise exception 'FAIL: anon can list shared designs'; end if;
  if (select count(*) from public.get_simcha_share(current_setting('simcha.sid')::uuid)) <> 1 then raise exception 'FAIL: share link does not open'; end if;
  raise notice 'simcha share checks passed';
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$ begin
  if exists (select 1 from public.simcha_shares) then raise exception 'FAIL: another user can list shared designs'; end if;
  update public.simcha_shares set title = 'pwned';
  if exists (select 1 from public.simcha_shares where title = 'pwned') then raise exception 'FAIL: another user changed a share'; end if;
end $$;
reset role;
do $$ begin if exists (select 1 from public.simcha_shares where title = 'pwned') then raise exception 'FAIL: share was changed by a stranger'; end if; end $$;

-- Etsy tokens: only the server can touch them, not visitors and not even a signed-in admin
set role service_role;
insert into public.etsy_connection (user_id, shop_id, access_token, access_expires_at, refresh_token, refresh_expires_at) values (1, 2, 'test', now(), 'test', now());
insert into public.etsy_sign_ins (state_hash, verifier, expires_at) values (repeat('a', 64), 'test', now());
reset role;
-- (this file grants every table to both roles at the top, so this checks the rules hold even if rights are ever given back)
create or replace function pg_temp.etsy_closed() returns void language plpgsql as $$ begin
  if exists (select 1 from public.etsy_connection) or exists (select 1 from public.etsy_sign_ins) then raise exception 'FAIL: % can read Etsy tokens', current_user; end if;
  delete from public.etsy_connection; delete from public.etsy_sign_ins;
  begin insert into public.etsy_sign_ins (state_hash, verifier, expires_at) values (repeat('b', 64), 'x', now()); raise exception 'FAIL: % can add an Etsy sign-in', current_user;
  exception when insufficient_privilege then null; end;
end $$;
set role anon;
select pg_temp.etsy_closed();
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.etsy_closed();
reset role;
do $$ begin
  if (select count(*) from public.etsy_connection) <> 1 or (select count(*) from public.etsy_sign_ins) <> 1 then raise exception 'FAIL: Etsy tokens were deleted from outside the server'; end if;
  raise notice 'etsy token checks passed';
end $$;
