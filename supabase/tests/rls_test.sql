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

-- Etsy sync: the server writes, only the admin reads, and nobody sees rows older than Etsy's terms allow
reset role;
delete from public.etsy_connection;
set role service_role;
do $$ begin if public.etsy_sync_begin(77) is not null then raise exception 'FAIL: etsy sync started without a connection'; end if; end $$;
reset role;
insert into public.etsy_connection (user_id, shop_id, access_token, access_expires_at, refresh_token, refresh_expires_at) values (5, 77, 'a', now(), 'r', now());
set role service_role;
do $$ declare s jsonb; run uuid; begin
  s := public.etsy_sync_begin(77); run := (s->>'run')::uuid;
  if run is null then raise exception 'FAIL: etsy sync did not start'; end if;
  if public.etsy_sync_begin(77) is not null then raise exception 'FAIL: two etsy syncs at once'; end if;
  if not public.etsy_sync_save_orders(run, '[{"receipt_id":1,"status":"paid","is_paid":true,"is_shipped":false,"currency":"USD","grand_total":1234,"subtotal":1000,"shipping_total":234,"tax_total":0,"discount_total":0,"item_count":1,"items":[],"ordered_at":"2099-01-01T00:00:00Z","updated_at":"2099-01-01T00:00:00Z"}]', 5, 0, true) then raise exception 'FAIL: etsy orders not saved'; end if;
  if not public.etsy_sync_save_listings(run, '[{"listing_id":9,"title":"Mug","state":"active","quantity":1,"price":1000,"currency":"USD","skus":["A"],"views":0,"favorites":0}]', 'sold_out', 0, false) then raise exception 'FAIL: etsy listings not saved'; end if;
  perform public.etsy_sync_finish(run, null);
  if public.etsy_sync_save_orders(run, '[]', 0, 0, true) then raise exception 'FAIL: finished etsy run can still write'; end if;
  s := public.etsy_sync_begin(77);
  if (s->>'orders_since')::bigint <> 5 or s->>'listings_state' <> 'sold_out' then raise exception 'FAIL: etsy sync lost its place'; end if;
  -- Older orders (0021): start 179 days back, keep their own place, and a year is kept
  run := (s->>'run')::uuid;
  if (s->>'history_until')::bigint not between extract(epoch from now()) - 180 * 86400 and extract(epoch from now()) - 178 * 86400 then raise exception 'FAIL: older etsy orders start at the wrong time'; end if;
  if not public.etsy_sync_save_history(run, jsonb_build_array(
    jsonb_build_object('receipt_id', 2, 'status', 'completed', 'is_paid', true, 'is_shipped', true, 'currency', 'USD', 'grand_total', 1, 'subtotal', 1, 'shipping_total', 0, 'tax_total', 0, 'discount_total', 0, 'item_count', 1, 'items', '[]'::jsonb, 'ordered_at', now() - interval '360 days', 'updated_at', now() - interval '360 days'),
    jsonb_build_object('receipt_id', 3, 'status', 'completed', 'is_paid', true, 'is_shipped', true, 'currency', 'USD', 'grand_total', 1, 'subtotal', 1, 'shipping_total', 0, 'tax_total', 0, 'discount_total', 0, 'item_count', 1, 'items', '[]'::jsonb, 'ordered_at', now() - interval '371 days', 'updated_at', now() - interval '371 days')), null, 0) then raise exception 'FAIL: older etsy orders not saved'; end if;
  if not public.etsy_sync_save_orders(run, '[]', 5, 0, true) then raise exception 'FAIL: etsy orders not saved after the older ones'; end if;
  perform public.etsy_sync_finish(run, null);
  if public.etsy_sync_save_history(run, '[]', 1, 0) then raise exception 'FAIL: finished etsy run can still write older orders'; end if;
  s := public.etsy_sync_begin(77);
  if s->>'history_until' is not null then raise exception 'FAIL: older etsy orders start over'; end if;
end $$;
reset role;
do $$ begin
  if (select array_agg(receipt_id order by receipt_id) from public.etsy_orders) is distinct from array[1, 2]::bigint[] then raise exception 'FAIL: etsy orders are not kept for a year'; end if;
end $$;
reset role;
set role anon;
do $$ begin
  if exists (select 1 from public.etsy_orders) or exists (select 1 from public.etsy_listings) then raise exception 'FAIL: anon can read etsy data'; end if;
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  if exists (select 1 from public.etsy_orders) or exists (select 1 from public.etsy_listings) or exists (select 1 from public.etsy_sync_status) then raise exception 'FAIL: non-admin can read etsy data'; end if;
  begin perform public.etsy_clear_synced(); raise exception 'FAIL: non-admin can clear etsy data';
  exception when insufficient_privilege then null; end;
  begin perform public.etsy_put_orders('[]'); raise exception 'FAIL: non-admin can write etsy orders';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin
  if (select grand_total from public.etsy_orders where receipt_id = 1) is distinct from 1234 then raise exception 'FAIL: admin cannot read etsy orders'; end if;
  if (select skus from public.etsy_listings where listing_id = 9) is distinct from array['A'] then raise exception 'FAIL: admin cannot read etsy listings'; end if;
  update public.etsy_orders set status = 'x';
  if exists (select 1 from public.etsy_orders where status = 'x') then raise exception 'FAIL: etsy orders can be changed outside the sync'; end if;
end $$;
reset role;
update public.etsy_orders set synced_at = now() - interval '2 days';
update public.etsy_listings set synced_at = now() - interval '7 hours';
set role authenticated;
do $$ begin
  if not exists (select 1 from public.etsy_orders) then raise exception 'FAIL: unchanged etsy orders hidden although just checked'; end if;
  if exists (select 1 from public.etsy_listings) then raise exception 'FAIL: etsy listing older than 6 hours shown'; end if;
end $$;
reset role;
update public.etsy_sync_status set orders_checked_at = now() - interval '25 hours';
set role authenticated;
do $$ begin if exists (select 1 from public.etsy_orders) then raise exception 'FAIL: etsy orders older than 24 hours shown'; end if; end $$;
reset role;
-- A listing not seen for two whole passes is removed; disconnecting removes everything
update public.etsy_sync_status set listings_prev_pass_at = now() - interval '1 hour', run_id = '00000000-0000-0000-0000-0000000000aa';
set role service_role;
do $$ begin perform public.etsy_sync_save_listings('00000000-0000-0000-0000-0000000000aa', '[]', 'active', 0, true); end $$;
reset role;
do $$ begin if exists (select 1 from public.etsy_listings) then raise exception 'FAIL: removed etsy listing kept'; end if; end $$;
set role service_role;
do $$ begin
  perform public.etsy_clear_synced();
  if public.etsy_sync_save_orders('00000000-0000-0000-0000-0000000000aa', '[]', 0, 0, true) then raise exception 'FAIL: a run can write after disconnect'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.etsy_orders) or exists (select 1 from public.etsy_sync_status) then raise exception 'FAIL: etsy data left after disconnect'; end if;
  raise notice 'etsy sync checks passed';
end $$;

-- Etsy managers: they read the Etsy tables and nothing else, and only the server can add or change them
insert into auth.users(id, email, email_confirmed_at) values ('00000000-0000-0000-0000-000000000004', 'manager@example.com', now()), ('00000000-0000-0000-0000-000000000005', 'other-manager@example.com', null);
insert into public.etsy_managers (user_id, email) values ('00000000-0000-0000-0000-000000000004', 'manager@example.com'), ('00000000-0000-0000-0000-000000000005', 'other-manager@example.com');
insert into public.etsy_sync_status (shop_id, orders_checked_at) values (77, now());
insert into public.etsy_orders (receipt_id, ordered_at, updated_at) values (1, now(), now());
insert into public.etsy_listings (listing_id, state) values (9, 'active');
insert into public.contact_messages (name, email, message, ip_hash) values ('Private', 'p@example.com', 'A private message', 'x');
create or replace function pg_temp.etsy_sees() returns int language sql as $$
  select ((select count(*) from public.etsy_orders) + (select count(*) from public.etsy_listings) + (select count(*) from public.etsy_sync_status))::int $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
do $$ begin
  if public.etsy_role() is distinct from 'viewer' then raise exception 'FAIL: manager role is %', public.etsy_role(); end if;
  if public.is_admin() then raise exception 'FAIL: manager counts as admin'; end if;
  if pg_temp.etsy_sees() <> 3 then raise exception 'FAIL: manager cannot read the etsy tables'; end if;
  if exists (select 1 from public.etsy_managers) then raise exception 'FAIL: manager can list managers'; end if;
  if exists (select 1 from public.etsy_connection) then raise exception 'FAIL: manager can read etsy tokens'; end if;
  if exists (select 1 from public.contact_messages) or exists (select 1 from public.visits) or exists (select 1 from public.activity_log) or exists (select 1 from public.content_items where status = 'draft') then raise exception 'FAIL: manager can read the rest of the admin'; end if;
  begin perform public.admin_stats(); raise exception 'FAIL: manager can read admin stats';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.etsy_invite_lookup('owner@example.com'); raise exception 'FAIL: manager can look up accounts';
  exception when insufficient_privilege then null; end;
  begin insert into public.etsy_managers (user_id, email) values ('00000000-0000-0000-0000-000000000002', 'x'); raise exception 'FAIL: manager can add managers';
  exception when insufficient_privilege then null; end;
  begin update public.etsy_managers set can_edit = true; exception when insufficient_privilege then null; end;
  begin update public.etsy_listings set title = 'pwned'; exception when insufficient_privilege then null; end;
  update public.content_items set title = 'pwned';
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.etsy_managers where can_edit) then raise exception 'FAIL: manager gave themselves edit rights'; end if;
  if exists (select 1 from public.etsy_listings where title = 'pwned') or exists (select 1 from public.content_items where title = 'pwned') then raise exception 'FAIL: manager changed data directly'; end if;
end $$;
-- Edit rights, a pause, a login code and removal all take effect at once
update public.etsy_managers set can_edit = true where email = 'manager@example.com';
set role authenticated;
do $$ begin if public.etsy_role() is distinct from 'editor' then raise exception 'FAIL: editor role missing'; end if; end $$;
reset role;
update auth.users set banned_until = now() + interval '1 day' where email = 'manager@example.com';
set role authenticated;
do $$ begin if public.etsy_role() is not null or pg_temp.etsy_sees() <> 0 then raise exception 'FAIL: paused manager still has access'; end if; end $$;
reset role;
update auth.users set banned_until = null where email = 'manager@example.com';
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-000000000004', 'verified');
set role authenticated;
do $$ begin if public.etsy_role() is not null then raise exception 'FAIL: login code skipped'; end if; end $$;
set request.jwt.claims = '{"aal":"aal2"}';
do $$ begin if public.etsy_role() is distinct from 'editor' then raise exception 'FAIL: manager locked out after login code'; end if; end $$;
reset request.jwt.claims;
reset role;
delete from auth.mfa_factors where user_id = '00000000-0000-0000-0000-000000000004';
delete from public.etsy_managers where email = 'manager@example.com';
set role authenticated;
do $$ begin if public.etsy_role() is not null or pg_temp.etsy_sees() <> 0 then raise exception 'FAIL: removed manager still has access'; end if; end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin
  if public.etsy_role() is distinct from 'owner' or pg_temp.etsy_sees() <> 3 or (select count(*) from public.etsy_managers) <> 1 then raise exception 'FAIL: owner lost access'; end if;
end $$;
reset role;
do $$ begin
  if (public.etsy_invite_lookup('Owner@example.com')->>'admin')::boolean is not true or (public.etsy_invite_lookup('other-manager@example.com')->>'confirmed')::boolean then raise exception 'FAIL: invite lookup is wrong'; end if;
  raise notice 'etsy manager checks passed';
end $$;

-- The edit log: only the owner reads it, and only the server writes it
insert into public.etsy_managers (user_id, email, can_edit) values ('00000000-0000-0000-0000-000000000004', 'manager@example.com', true);
insert into public.etsy_edits (at, listing_id) values (now() - interval '2 years', 1);
insert into public.etsy_edits (listing_id, email, price_from, price_to) values (9, 'manager@example.com', 100, 110);
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-000000000004', 'verified'), ('00000000-0000-0000-0000-000000000005', 'unverified');
do $$ begin
  if (select array_agg(c) from public.etsy_manager_codes() c) is distinct from array['00000000-0000-0000-0000-000000000004'::uuid] then raise exception 'FAIL: wrong managers have a login code'; end if;
end $$;
delete from auth.mfa_factors where user_id in ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000005');
create or replace function pg_temp.edit_log_closed() returns void language plpgsql as $$ begin
  if exists (select 1 from public.etsy_edits) then raise exception 'FAIL: % can read the edit log', current_user; end if;
  begin insert into public.etsy_edits (listing_id) values (1); raise exception 'FAIL: % can add to the edit log', current_user;
  exception when insufficient_privilege then null; end;
  begin delete from public.etsy_edits; exception when insufficient_privilege then null; end;
  begin perform public.etsy_manager_codes(); raise exception 'FAIL: % can see who has a login code', current_user;
  exception when insufficient_privilege then null; end;
end $$;
set role anon;
select pg_temp.edit_log_closed();
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
do $$ begin if public.etsy_role() is distinct from 'editor' then raise exception 'FAIL: editor role missing'; end if; end $$;
select pg_temp.edit_log_closed();
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin
  if (select count(*) from public.etsy_edits) <> 1 then raise exception 'FAIL: owner should see one edit, and none older than a year'; end if;
  begin update public.etsy_edits set email = 'x'; exception when insufficient_privilege then null; end;
  begin delete from public.etsy_edits; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if (select email from public.etsy_edits) is distinct from 'manager@example.com' then raise exception 'FAIL: the edit log was changed from outside the server'; end if;
  raise notice 'etsy edit log checks passed';
end $$;

-- Etsy ad costs: the server saves them, the Etsy team reads them, and disconnecting removes them
reset role;
select public.etsy_clear_synced();
delete from public.etsy_connection;
insert into public.etsy_connection (user_id, shop_id, access_token, access_expires_at, refresh_token, refresh_expires_at) values (5, 77, 'a', now(), 'r', now());
set role service_role;
do $$ declare run uuid := (public.etsy_sync_begin(77)->>'run')::uuid; begin
  if public.etsy_sync_save_ads(gen_random_uuid(), '[]', 5, 0, true) then raise exception 'FAIL: ad costs saved without a run'; end if;
  if not public.etsy_sync_save_ads(run, jsonb_build_array(jsonb_build_object('entry_id', 1, 'kind', 'etsy_ads', 'cost', 100, 'currency', 'USD', 'charged_at', now()),
    jsonb_build_object('entry_id', 2, 'kind', 'offsite_ads', 'cost', 100, 'currency', 'USD', 'charged_at', now() - interval '200 days')), 5, 100, false) then raise exception 'FAIL: ad costs not saved'; end if;
  if (select checked_at from public.etsy_ads_sync) is not null then raise exception 'FAIL: unfinished ad costs count as complete'; end if;
  perform public.etsy_sync_save_ads(run, jsonb_build_array(jsonb_build_object('entry_id', 1, 'kind', 'etsy_ads', 'cost', 250, 'currency', 'USD', 'charged_at', now())), 9, 0, true);
  if (select since from public.etsy_ads_sync) <> 9 or (select checked_at from public.etsy_ads_sync) is null then raise exception 'FAIL: ads lost their place'; end if;
end $$;
reset role;
do $$ begin if (select sum(cost) from public.etsy_ad_charges) <> 250 then raise exception 'FAIL: ad cost doubled, or older than 180 days kept'; end if; end $$;
set role anon;
do $$ begin
  begin if exists (select 1 from public.etsy_ad_charges) then raise exception 'FAIL: anon can read ad costs'; end if; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  if exists (select 1 from public.etsy_ad_charges) or exists (select 1 from public.etsy_ads_sync) then raise exception 'FAIL: non-admin can read ad costs'; end if;
  begin perform public.etsy_sync_save_ads(gen_random_uuid(), '[]', 0, 0, true); raise exception 'FAIL: non-admin can save ad costs'; exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin
  if not exists (select 1 from public.etsy_ad_charges) then raise exception 'FAIL: admin cannot read ad costs'; end if;
  begin delete from public.etsy_ad_charges; if not exists (select 1 from public.etsy_ad_charges) then raise exception 'FAIL: ad costs can be removed outside the sync'; end if; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.etsy_ad_charges set synced_at = now() - interval '25 hours';
update public.etsy_ads_sync set checked_at = now() - interval '25 hours';
set role authenticated;
do $$ begin if exists (select 1 from public.etsy_ad_charges) then raise exception 'FAIL: ad costs older than 24 hours shown'; end if; end $$;
reset role;
set role service_role;
select public.etsy_clear_synced();
reset role;
do $$ begin
  if exists (select 1 from public.etsy_ad_charges) or exists (select 1 from public.etsy_ads_sync) then raise exception 'FAIL: ad costs left after disconnect'; end if;
  raise notice 'etsy ads checks passed';
end $$;

-- To-dos and workflows: everyone sees only their own, the owner sees all, and each order or listing counts once
delete from public.etsy_orders; delete from public.etsy_listings;
insert into public.etsy_managers (user_id, email) values ('00000000-0000-0000-0000-000000000004', 'manager@example.com') on conflict do nothing;
insert into public.etsy_sync_status (shop_id) values (77) on conflict do nothing; -- the checks above disconnected the shop
update public.etsy_sync_status set listings_checked_at = now();
insert into public.etsy_listings (listing_id, state, quantity) values (20, 'active', 1), (21, 'active', 9);
create or replace function pg_temp.todos_closed() returns void language plpgsql as $$ begin
  if exists (select 1 from public.etsy_todos) or exists (select 1 from public.etsy_workflows) or exists (select 1 from public.etsy_workflow_hits) or exists (select 1 from public.etsy_reminders) then raise exception 'FAIL: % can read to-dos', current_user; end if;
  begin insert into public.etsy_todos (title) values ('x'); raise exception 'FAIL: % can add to-dos', current_user;
  exception when insufficient_privilege or check_violation then null; end;
  begin perform public.etsy_run_workflows(); raise exception 'FAIL: % can run workflows', current_user;
  exception when insufficient_privilege then null; end;
end $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into public.etsy_workflows (kind, steps, amount, due_days, assigned_to, tz) values
  ('new_order', array['Make it', 'Pack it'], null, 2, '00000000-0000-0000-0000-000000000004', 'America/New_York'),
  ('low_stock', array['Restock'], 3, null, null, 'Nowhere/Wrong'),
  ('ship_soon', array['Ship it'], 1, null, null, 'UTC');
insert into public.etsy_workflows (kind, steps, days) values ('weekly', array['Weekly check'], array[1,2,3,4,5,6,7]);
insert into public.etsy_todos (title) values ('Owner to-do');
do $$ begin
  begin insert into public.etsy_todos (title, assigned_to) values ('x', '00000000-0000-0000-0000-000000000002'); raise exception 'FAIL: assigned to a stranger';
  exception when check_violation then null; end;
  begin insert into public.etsy_workflows (kind, steps) values ('low_stock', array['x']); raise exception 'FAIL: low stock without a number';
  exception when check_violation then null; end;
end $$;
reset role;
reset request.jwt.claim.sub; -- the server isn't a person
insert into public.etsy_orders (receipt_id, status, is_paid, ordered_at, updated_at, ship_by) values
  (100, 'paid', true, now() - interval '3 days', now(), now() + interval '9 days'), -- before the workflow existed
  (101, 'paid', true, now() + interval '1 second', now(), now() + interval '9 days'),
  (102, 'open', false, now() + interval '1 second', now(), null),
  (103, 'canceled', true, now() + interval '1 second', now(), now()),
  (104, 'paid', true, now() - interval '9 days', now(), now() - interval '1 day'),
  (105, 'paid', true, now() - interval '200 days', now(), now() - interval '190 days'); -- never marked as shipped
insert into public.etsy_listings (listing_id, state, quantity) values (22, 'sold_out', 0);
set role service_role;
do $$ begin
  if public.etsy_run_workflows() <> 5 then raise exception 'FAIL: wrong to-dos: %', (select string_agg(title || ' ' || coalesce(receipt_id, listing_id, 0), ', ') from public.etsy_todos); end if;
  if public.etsy_run_workflows() <> 0 then raise exception 'FAIL: to-dos made twice'; end if;
end $$;
reset role;
do $$ begin
  if (select array_agg(title || coalesce(receipt_id, listing_id, 0) order by id) from public.etsy_todos where workflow_id is not null) <> array['Make it101', 'Pack it101', 'Restock22', 'Ship it104', 'Weekly check0'] then raise exception 'FAIL: wrong to-dos'; end if;
  if (select due_on from public.etsy_todos where title = 'Pack it') <> (now() at time zone 'America/New_York')::date + 2 then raise exception 'FAIL: wrong due date'; end if;
end $$;
-- A deleted to-do stays gone, shipping ticks off the rest, and stock that comes back and drops again counts again
delete from public.etsy_todos where title = 'Make it';
update public.etsy_orders set is_shipped = true where receipt_id = 101;
update public.etsy_orders set is_paid = true where receipt_id = 102;
update public.etsy_listings set quantity = 9, state = 'active' where listing_id in (20, 22);
do $$ begin
  if public.etsy_run_workflows() <> 2 then raise exception 'FAIL: an order paid later should count once'; end if;
  if (select count(*) from public.etsy_todos where done_at is not null and done_by is null) <> 2 then raise exception 'FAIL: not ticked off by itself'; end if;
  update public.etsy_listings set quantity = 2 where listing_id in (20, 22);
  if public.etsy_run_workflows() <> 2 then raise exception 'FAIL: low again should count again'; end if;
end $$;
-- Two managers: each sees and changes only their own to-dos and workflows
create or replace function pg_temp.be(p text) returns void language sql as $$ select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || p, false) $$;
set role authenticated;
select pg_temp.be('4');
insert into public.etsy_todos (title, assigned_to) values ('Mine', '00000000-0000-0000-0000-000000000005'); -- becomes their own
insert into public.etsy_workflows (kind, steps, days, assigned_to) values ('weekly', array['Mine every day'], array[1,2,3,4,5,6,7], '00000000-0000-0000-0000-000000000005');
select pg_temp.be('5');
insert into public.etsy_todos (title) values ('Theirs');
insert into public.etsy_workflows (kind, steps, days) values ('weekly', array['Theirs every day'], array[1,2,3,4,5,6,7]);
reset role;
reset request.jwt.claim.sub;
do $$ begin if public.etsy_run_workflows() <> 2 then raise exception 'FAIL: managers workflows did not run'; end if; end $$;
set role authenticated;
select pg_temp.be('4');
do $$ declare n int; begin
  if exists (select 1 from public.etsy_todos where assigned_to is distinct from auth.uid()) then raise exception 'FAIL: manager sees to-dos of others'; end if;
  if not exists (select 1 from public.etsy_todos where title = 'Mine') or not exists (select 1 from public.etsy_todos where title = 'Mine every day' and by_workflow and created_by = auth.uid()) then raise exception 'FAIL: manager misses their own to-dos'; end if;
  if exists (select 1 from public.etsy_todos where title in ('Theirs', 'Owner to-do', 'Restock', 'Weekly check')) then raise exception 'FAIL: manager sees to-dos of others or unassigned ones'; end if;
  if (select array_agg(steps[1]) from public.etsy_workflows) <> array['Mine every day'] then raise exception 'FAIL: manager sees workflows of others'; end if;
  if (select array_agg(user_id) from public.etsy_team()) <> array[auth.uid()] then raise exception 'FAIL: manager sees who else is on the team'; end if;
  update public.etsy_todos set title = 'pwned' where assigned_to is distinct from auth.uid(); get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: manager changes to-dos of others'; end if;
  update public.etsy_todos set done_at = now(); -- all they can reach
  update public.etsy_todos set done_at = null, assigned_to = '00000000-0000-0000-0000-000000000005' where title = 'Mine'; -- can't hand it over
  update public.etsy_workflows set steps = array['pwned'], assigned_to = '00000000-0000-0000-0000-000000000005';
  delete from public.etsy_todos where title in ('Pack it', 'Mine every day'); -- the first is from the owner's workflow, so it stays
  if exists (select 1 from public.etsy_workflow_hits) then raise exception 'FAIL: hits are readable'; end if;
  begin perform public.etsy_run_workflows(); raise exception 'FAIL: manager can run workflows'; exception when insufficient_privilege then null; end;
  begin perform public.etsy_reminder_mail('00000000-0000-0000-0000-000000000005'); raise exception 'FAIL: manager can read emails of others'; exception when insufficient_privilege then null; end;
  begin perform public.etsy_reminders_due(); raise exception 'FAIL: manager can start reminders'; exception when insufficient_privilege then null; end;
  begin perform public.etsy_reminder_test('00000000-0000-0000-0000-000000000005'); raise exception 'FAIL: manager can send tests to others'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.etsy_todos where title in ('Theirs', 'Theirs every day', 'Owner to-do') and done_at is not null) then raise exception 'FAIL: manager ticked off to-dos of others'; end if;
  if not exists (select 1 from public.etsy_todos where title = 'Mine' and assigned_to = '00000000-0000-0000-0000-000000000004') then raise exception 'FAIL: manager handed over a to-do'; end if;
  if (select count(*) from public.etsy_todos where title = 'Pack it') <> 2 or exists (select 1 from public.etsy_todos where title = 'Mine every day') then raise exception 'FAIL: wrong to-dos deleted'; end if;
  if (select count(*) from public.etsy_workflows where steps = array['pwned'] and assigned_to = made_by) <> 1 or (select count(*) from public.etsy_workflows) <> 6 then raise exception 'FAIL: manager changed workflows of others'; end if;
end $$;
-- The owner sees all of it. Handing a to-do over hides who had it before
set role authenticated;
select pg_temp.be('1');
do $$ begin
  if not exists (select 1 from public.etsy_todos where title = 'Theirs') or (select count(*) from public.etsy_workflows) <> 6 or (select count(*) from public.etsy_team()) < 3 then raise exception 'FAIL: owner should see everything'; end if;
  update public.etsy_todos set assigned_to = '00000000-0000-0000-0000-000000000005' where title = 'Mine';
  update public.etsy_todos set assigned_to = '00000000-0000-0000-0000-000000000005', done_at = now() where title = 'Owner to-do';
end $$;
select pg_temp.be('5');
do $$ begin
  if (select array_agg(title order by title) from public.etsy_todos) <> array['Mine', 'Owner to-do', 'Theirs', 'Theirs every day'] then raise exception 'FAIL: wrong list after handing over'; end if;
  if exists (select 1 from public.etsy_todos where '00000000-0000-0000-0000-000000000004' in (created_by, done_by)) then raise exception 'FAIL: shows who had it before'; end if;
end $$;
-- Reminder emails: own settings only, own to-dos only, once a day
insert into public.etsy_reminders (user_id, enabled, include, hour, days) values (auth.uid(), true, 'all', 0, array[1,2,3,4,5,6,7]);
do $$ begin
  begin insert into public.etsy_reminders (user_id, enabled) values ('00000000-0000-0000-0000-000000000004', true); raise exception 'FAIL: set reminders for someone else'; exception when insufficient_privilege then null; end;
  begin update public.etsy_reminders set user_id = '00000000-0000-0000-0000-000000000004'; raise exception 'FAIL: moved reminders to someone else'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.be('4');
do $$ begin if exists (select 1 from public.etsy_reminders) then raise exception 'FAIL: sees reminder settings of others'; end if; end $$;
insert into public.etsy_reminders (user_id, enabled) values (auth.uid(), true);
select pg_temp.be('1');
do $$ begin if exists (select 1 from public.etsy_reminders) then raise exception 'FAIL: sees reminder settings of others'; end if; end $$;
select pg_temp.be('2');
do $$ begin
  begin insert into public.etsy_reminders (user_id, enabled) values (auth.uid(), true); raise exception 'FAIL: stranger can set reminders'; exception when insufficient_privilege then null; end;
end $$;
reset role;
reset request.jwt.claim.sub;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-000000000005';
do $$ declare m jsonb; begin
  if (select last_on from public.etsy_reminders where user_id = '00000000-0000-0000-0000-000000000005') is null then raise exception 'FAIL: switching on late should start tomorrow'; end if;
  if jsonb_array_length(public.etsy_reminders_due()) <> 0 then raise exception 'FAIL: reminder on the wrong day'; end if;
  update public.etsy_reminders set last_on = null, hour = greatest(0, extract(hour from now() at time zone 'UTC')::int - 1), days = array[1,2,3,4,5,6,7];
  update public.etsy_todos set done_at = now() where assigned_to = '00000000-0000-0000-0000-000000000004';
  m := public.etsy_reminders_due();
  if jsonb_array_length(m) <> 1 or m->0->>'email' <> 'other-manager@example.com' or (select array_agg(x->>'title') from jsonb_array_elements(m->0->'todos') x) @> array['Owner to-do'] or (m->0->>'total')::int <> 3 then raise exception 'FAIL: wrong reminder: %', m; end if;
  if jsonb_array_length(public.etsy_reminders_due()) <> 0 then raise exception 'FAIL: reminder sent twice'; end if;
  update auth.users set banned_until = now() + interval '1 day' where id = '00000000-0000-0000-0000-000000000005';
  update public.etsy_reminders set last_on = null;
  if jsonb_array_length(public.etsy_reminders_due()) <> 0 then raise exception 'FAIL: reminder to someone paused'; end if;
  update auth.users set banned_until = null where id = '00000000-0000-0000-0000-000000000005';
  if public.etsy_reminder_test('00000000-0000-0000-0000-000000000005') is null or public.etsy_reminder_test('00000000-0000-0000-0000-000000000005') is not null then raise exception 'FAIL: test emails are not limited'; end if;
  perform public.etsy_reminders_done('[{"user_id":"00000000-0000-0000-0000-000000000005","problem":null},{"user_id":"00000000-0000-0000-0000-000000000004","problem":"No"}]');
  if (select count(*) from public.etsy_reminders where (sent_at is null) <> (problem is null)) <> 2 then raise exception 'FAIL: results not saved'; end if;
end $$;
-- Comments: between the owner and the person the to-do belongs to, and not passed on when it is handed over
insert into public.etsy_todos (title, assigned_to) values ('Talk 4', '00000000-0000-0000-0000-000000000004'), ('Talk 5', '00000000-0000-0000-0000-000000000005'), ('Talk nobody', null);
create temp table talk as select title, id from public.etsy_todos where title like 'Talk%';
grant select on talk to authenticated, anon;
-- The top of this file grants everything. First with those rights: the server's own rules must still decide who wrote it and for whom
set role authenticated;
select pg_temp.be('4');
insert into public.etsy_todo_comments (todo_id, body, created_by, for_user) select id, 'x', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005' from talk where title = 'Talk 4';
update public.etsy_todo_comments set body = 'pwned';
do $$ begin if (select string_agg(body || created_by || for_user, ',') from public.etsy_todo_comments) is distinct from 'x00000000-0000-0000-0000-00000000000400000000-0000-0000-0000-000000000004' then raise exception 'FAIL: forged or changed a comment'; end if; end $$;
delete from public.etsy_todo_comments;
reset role;
-- Then with the rights from 0026
revoke all on public.etsy_todo_comments from anon, authenticated;
grant select (id, todo_id, body, created_by, created_at), insert (todo_id, body), delete on public.etsy_todo_comments to authenticated;
set role authenticated;
select pg_temp.be('1');
insert into public.etsy_todo_comments (todo_id, body) select id, 'Owner on ' || title from talk;
select pg_temp.be('4');
insert into public.etsy_todo_comments (todo_id, body) select id, ' From 4 ' from talk where title = 'Talk 4';
do $$ declare t record; n int; begin
  if (select array_agg(body order by id) from public.etsy_todo_comments) <> array['Owner on Talk 4', 'From 4'] then raise exception 'FAIL: wrong comments for a manager'; end if;
  for t in select id from talk where title <> 'Talk 4' union all select -5 loop
    begin insert into public.etsy_todo_comments (todo_id, body) values (t.id, 'pwned'); raise exception 'FAIL: commented on a to-do of others'; exception when insufficient_privilege then null; end;
  end loop;
  begin insert into public.etsy_todo_comments (todo_id, body, for_user) select id, 'x', '00000000-0000-0000-0000-000000000005' from talk; raise exception 'FAIL: chose who a comment is for'; exception when insufficient_privilege then null; end;
  begin insert into public.etsy_todo_comments (todo_id, body, created_by) select id, 'x', '00000000-0000-0000-0000-000000000001' from talk where title = 'Talk 4'; raise exception 'FAIL: forged a comment'; exception when insufficient_privilege then null; end;
  begin update public.etsy_todo_comments set body = 'pwned'; raise exception 'FAIL: changed a comment'; exception when insufficient_privilege then null; end;
  begin perform for_user from public.etsy_todo_comments; raise exception 'FAIL: reads for_user'; exception when insufficient_privilege then null; end;
  delete from public.etsy_todo_comments; get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: manager deleted % comments', n; end if;
end $$;
insert into public.etsy_todo_comments (todo_id, body) select id, 'Secret of 4' from talk where title = 'Talk 4';
select pg_temp.be('1');
do $$ begin if (select count(*) from public.etsy_todo_comments) <> 4 then raise exception 'FAIL: owner should see every comment'; end if; end $$;
update public.etsy_todos set assigned_to = '00000000-0000-0000-0000-000000000005' where title = 'Talk 4';
insert into public.etsy_todo_comments (todo_id, body) select id, 'Now yours' from talk where title = 'Talk 4';
select pg_temp.be('5');
do $$ begin if (select array_agg(body order by id) from public.etsy_todo_comments) <> array['Owner on Talk 5', 'Now yours'] then raise exception 'FAIL: comments passed on with the to-do'; end if; end $$;
-- A full conversation with the person before neither shows nor gets in the way
reset role;
reset request.jwt.claim.sub;
insert into public.etsy_todo_comments (todo_id, body, created_by, for_user) select id, 'Old', '00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004' from talk cross join generate_series(1, 200) where title = 'Talk 4';
set role authenticated;
select pg_temp.be('5');
insert into public.etsy_todo_comments (todo_id, body) select id, 'First from 5' from talk where title = 'Talk 4';
do $$ begin
  begin insert into public.etsy_todo_comments (todo_id, body) select id, 'x' from talk cross join generate_series(1, 200) where title = 'Talk 4'; raise exception 'FAIL: no limit on comments'; exception when check_violation then null; end;
end $$;
select pg_temp.be('4');
do $$ declare n int; begin
  delete from public.etsy_todo_comments; get diagnostics n = row_count;
  if n <> 0 or exists (select 1 from public.etsy_todo_comments) then raise exception 'FAIL: still reaches comments after handing over'; end if;
end $$;
select pg_temp.be('2');
do $$ begin
  if exists (select 1 from public.etsy_todo_comments) then raise exception 'FAIL: stranger reads comments'; end if;
  begin insert into public.etsy_todo_comments (todo_id, body) select id, 'x' from talk; raise exception 'FAIL: stranger comments'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
do $$ begin begin perform id from public.etsy_todo_comments; raise exception 'FAIL: anon reads comments'; exception when insufficient_privilege then null; end; end $$;
reset role;
reset request.jwt.claim.sub;
delete from public.etsy_todos where title like 'Talk%';
do $$ begin if exists (select 1 from public.etsy_todo_comments) then raise exception 'FAIL: comments stayed behind'; end if; end $$;
-- Personalized orders only. A bought label (shipped) still counts, unless the to-do would tick itself off for that
insert into public.etsy_workflows (kind, steps, auto_done) values ('personalized_order', array['Print A'], false), ('personalized_order', array['Print B'], true);
insert into public.etsy_orders (receipt_id, status, is_paid, is_shipped, items, ordered_at, updated_at)
  select id, st, paid, shipped, case when pers then '[{"title":"a"},{"title":"b","personalized":true}]' else '[{"title":"a"}]' end::jsonb, now() + ago, now()
  from (values (901, 'paid', true, false, true, interval '1 minute'), (902, 'completed', true, true, true, interval '1 minute'), (903, 'paid', true, false, false, interval '1 minute'),
    (904, 'canceled', true, false, true, interval '1 minute'), (905, 'open', false, false, true, interval '1 minute'), (906, 'paid', true, false, true, interval '-1 day')) v(id, st, paid, shipped, pers, ago);
select public.etsy_run_workflows(); select public.etsy_run_workflows();
do $$ begin
  if (select string_agg(title || receipt_id, ',' order by title, receipt_id) from public.etsy_todos where title like 'Print _') is distinct from 'Print A901,Print A902,Print B901' then raise exception 'FAIL: wrong personalized orders'; end if;
end $$;
delete from public.etsy_todos where receipt_id between 901 and 906; delete from public.etsy_workflows where kind = 'personalized_order'; delete from public.etsy_orders where receipt_id between 901 and 906;
-- Strangers and visitors
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.todos_closed();
do $$ begin if exists (select 1 from public.etsy_team()) then raise exception 'FAIL: stranger sees the team'; end if; end $$;
reset role;
reset request.jwt.claim.sub;
set role anon;
do $$ begin
  begin perform 1 from public.etsy_todos; if found then raise exception 'FAIL: anon can read to-dos'; end if; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Removing a manager unassigns open work; deleting a workflow keeps its to-dos
update public.etsy_todos set done_at = null where title = 'Pack it';
delete from public.etsy_managers where email = 'manager@example.com';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
delete from public.etsy_workflows where kind = 'new_order';
reset role;
do $$ begin
  if exists (select 1 from public.etsy_todos where assigned_to = '00000000-0000-0000-0000-000000000004' and done_at is null) or not exists (select 1 from public.etsy_todos where title = 'Pack it' and assigned_to is null) then raise exception 'FAIL: removed manager still has work'; end if;
  if (select count(*) from public.etsy_todos where title = 'Pack it') <> 2 then raise exception 'FAIL: to-dos lost with their workflow'; end if;
  if exists (select 1 from public.etsy_workflows where steps = array['pwned']) or exists (select 1 from public.etsy_reminders where user_id = '00000000-0000-0000-0000-000000000004') then raise exception 'FAIL: removed manager left workflows or reminders'; end if;
  raise notice 'etsy to-do checks passed';
end $$;

-- Emails to the printing company: listed once, sent once, for the owner only
delete from public.etsy_orders;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-000000000006', 'printer-manager@example.com');
insert into public.etsy_managers (user_id, email, can_edit) values ('00000000-0000-0000-0000-000000000006', 'printer-manager@example.com', true);
insert into public.etsy_connection (id, user_id, shop_id, shop_name, scopes, access_token, access_expires_at, refresh_token, refresh_expires_at) values (1, 1, 77, 'x', 'x', 'x', now(), 'x', now()) on conflict do nothing;
insert into public.etsy_orders (receipt_id, status, is_paid, is_shipped, items, ordered_at, updated_at)
  select id, st, paid, id = 102, case when id = 105 then '[{"title":"a"}]' else '[{"title":"a"},{"title":"b","personalized":true}]' end::jsonb, now() - ago, now()
  from (values (101, 'paid', true, interval '1 minute'), (102, 'completed', true, interval '1 minute'), (103, 'paid', true, interval '2 days'), (104, 'canceled', true, interval '1 minute'),
    (105, 'paid', true, interval '1 minute'), (106, 'open', false, interval '1 minute')) v(id, st, paid, ago);
set role service_role;
do $$ begin
  perform public.etsy_printer_find();
  if exists (select 1 from public.etsy_printer_emails) then raise exception 'FAIL: printer orders listed while switched off'; end if;
  update public.etsy_printer_settings set enabled = true, enabled_at = now() - interval '1 hour';
  perform public.etsy_printer_find(); perform public.etsy_printer_find();
  if (select array_agg(receipt_id order by receipt_id) from public.etsy_printer_emails) is distinct from array[101, 102]::bigint[] then raise exception 'FAIL: wrong orders listed for the printer'; end if;
  if not public.etsy_printer_claim(101, 'waiting', 0) or public.etsy_printer_claim(101, 'waiting', 0) or public.etsy_printer_claim(101, 'sending', 0) then raise exception 'FAIL: a printer email can be claimed twice'; end if;
  perform public.etsy_printer_done(101, 'sent', null, 'p@example.com', true);
  perform public.etsy_printer_find();
  if public.etsy_printer_claim(101, 'waiting', 0) or public.etsy_printer_claim(101, 'sent', 0) then raise exception 'FAIL: an old screen can send again'; end if;
  if not public.etsy_printer_claim(101, 'sent', 1) then raise exception 'FAIL: resend refused'; end if;
  update public.etsy_printer_emails set claimed_at = now() - interval '11 minutes' where receipt_id = 101;
end $$;
reset role;
update public.etsy_orders set status = 'canceled' where receipt_id = 102;
set role service_role;
do $$ begin
  perform public.etsy_printer_find();
  if (select string_agg(status, ',' order by receipt_id) from public.etsy_printer_emails) is distinct from 'unclear,skipped' then raise exception 'FAIL: stuck or canceled printer emails not updated'; end if;
  perform public.etsy_printer_claim(101, 'unclear', 1); perform public.etsy_printer_done(101, 'failed', 'x', '', false);
  if not (select maybe_sent from public.etsy_printer_emails where receipt_id = 101) then raise exception 'FAIL: forgot that a printer email may have been sent'; end if;
end $$;
reset role;
create or replace function pg_temp.printer_closed() returns void language plpgsql as $$ begin
  if exists (select 1 from public.etsy_printer_emails) or exists (select 1 from public.etsy_printer_settings) then raise exception 'FAIL: % can read the printer emails', current_user; end if;
  begin perform public.etsy_printer_claim(101, 'failed', 1); raise exception 'FAIL: % can claim printer emails', current_user;
  exception when insufficient_privilege then null; end;
end $$;
set role anon;
select pg_temp.printer_closed();
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
select pg_temp.printer_closed();
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin
  if (select count(*) from public.etsy_printer_emails) <> 2 then raise exception 'FAIL: owner cannot read the printer emails'; end if;
  begin update public.etsy_printer_settings set printer_email = 'x'; exception when insufficient_privilege then null; end;
end $$;
reset role;
delete from public.etsy_connection where id = 1;
do $$ begin
  if exists (select 1 from public.etsy_printer_emails) or exists (select 1 from public.etsy_printer_settings where enabled or printer_email = 'x') then raise exception 'FAIL: printer emails left on after disconnect, or changed from outside the server'; end if;
  raise notice 'etsy printer checks passed';
end $$;
delete from public.etsy_orders where receipt_id between 101 and 106;

-- Target ads: the owner only, and the extension's key opens nothing but one day's total
insert into public.target_key (key_hash) values (repeat('a', 64));
set role service_role;
do $$ begin
  if public.target_ingest(repeat('b', 64), '2026-12-01', 1, 1) then raise exception 'FAIL: a wrong Target key was accepted'; end if;
  if not public.target_ingest(repeat('a', 64), '2026-12-01', 100, 300) or not public.target_ingest(repeat('a', 64), '2026-12-01', 200, 500) then raise exception 'FAIL: the right Target key was refused'; end if;
end $$;
reset role;
create or replace function pg_temp.target_closed() returns void language plpgsql as $$ begin
  if exists (select 1 from public.target_ads) or exists (select 1 from public.target_key) then raise exception 'FAIL: % can read Target ads', current_user; end if;
  begin insert into public.target_ads (day, spend, sales) values ('2026-12-02', 1, 1); raise exception 'FAIL: % can add Target ads', current_user;
  exception when insufficient_privilege then null; end;
  begin perform public.target_ingest(repeat('a', 64), '2026-12-01', 1, 1); raise exception 'FAIL: % can call target_ingest', current_user;
  exception when insufficient_privilege then null; end;
end $$;
set role anon;
select pg_temp.target_closed();
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
select pg_temp.target_closed();
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin
  if (select count(*) from public.target_ads) <> 1 or (select sales from public.target_ads) <> 500 then raise exception 'FAIL: the owner can’t read Target ads, or a day was doubled'; end if;
  insert into public.target_ads (day, campaign, spend, sales) values ('2026-12-01', 'Sheets', 1, 2);
  raise notice 'target checks passed';
end $$;
reset role;

-- Nestl on Amazon: the owner only, and the keys not even in the owner's browser
insert into public.amazon_connection (kind, client_id, client_secret) values ('ads', 'id', 'secret');
create or replace function pg_temp.amazon_keys_closed() returns void language plpgsql as $$ begin
  begin if exists (select 1 from public.amazon_connection) or exists (select 1 from public.amazon_sign_ins) then raise exception 'FAIL: % can read the Amazon keys', current_user; end if;
  exception when insufficient_privilege then null; end;
  begin update public.amazon_sync set last_error = 'x'; if found then raise exception 'FAIL: % can change the sync', current_user; end if;
  exception when insufficient_privilege then null; end;
end $$;
set role anon;
select pg_temp.amazon_keys_closed();
do $$ begin
  if exists (select 1 from public.amazon_sync) then raise exception 'FAIL: visitors can read Amazon results'; end if;
  begin perform public.amazon_save('sales', '{}', '[]', 'upload'); raise exception 'FAIL: visitors can call amazon_save'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.amazon_keys_closed();
select public.amazon_set_products('[{"asin":"B0SAMPLE01","name":"Sheets","target_acos":25}]');
select public.amazon_save('sales', '{2026-12-01}', '[{"day":"2026-12-01","asin":"B0SAMPLE01","sales":100}]', 'upload');
select public.amazon_save('sales', '{2026-12-01}', '[{"day":"2026-12-01","asin":"B0SAMPLE01","sales":200}]', 'upload');
do $$ begin
  if (select count(*) from public.amazon_sales where day = '2026-12-01') <> 1 or (select sales from public.amazon_sales where day = '2026-12-01') <> 200 then raise exception 'FAIL: the owner can’t save Amazon sales, or a day was doubled'; end if;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
select pg_temp.amazon_keys_closed();
do $$ begin
  if exists (select 1 from public.amazon_sales) or exists (select 1 from public.amazon_products) or exists (select 1 from public.amazon_sync) then raise exception 'FAIL: someone who isn’t the owner can read Amazon results'; end if;
  begin perform public.amazon_save('sales', '{2026-12-02}', '[]', 'upload'); raise exception 'FAIL: someone who isn’t the owner can save Amazon results'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin raise notice 'amazon checks passed'; end $$;
