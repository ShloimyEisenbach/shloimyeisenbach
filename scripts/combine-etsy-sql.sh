#!/usr/bin/env bash
# Writes supabase/setup_etsy.sql: the Etsy migrations 0019 to 0026 as one script to paste into the Supabase SQL Editor.
# Run it after changing one of them. tests/setup-etsy.test.ts fails when the two differ.
set -euo pipefail
cd "$(dirname "$0")/../supabase"
{
  cat <<'SQL'
-- The Etsy dashboard's database: everything after 0018, in one go (migrations 0019 to 0026).
-- Paste all of it into Supabase → SQL Editor → New query, then press Run. If Supabase warns about "destructive operations", that is
-- expected: some rules are replaced by their new version. Your orders, listings, managers and Etsy connection stay as they are.
-- All or nothing: if anything fails, nothing is changed. Safe to run more than once, and whether or not 0019 was already run.
-- Made by scripts/combine-etsy-sql.sh from supabase/migrations. Don't edit it here.
begin;
set local lock_timeout = '15s'; -- if a sync is busy right now, stop instead of waiting. Then just run it again.
do $$ begin
  if to_regclass('public.etsy_connection') is null then raise exception 'Nothing was changed. Run 0017_etsy_connection.sql first, then 0018_etsy_sync.sql, then this again.'; end if;
  if to_regclass('public.etsy_sync_status') is null or to_regprocedure('public.etsy_sync_begin(bigint)') is null then raise exception 'Nothing was changed. Run 0018_etsy_sync.sql first, then this again.'; end if;
end $$;
SQL
  for f in migrations/0019_*.sql migrations/002[0-6]_*.sql; do
    printf '\n-- ===== %s =====\n' "$(basename "$f" .sql)"
    cat "$f"; echo
  done
  cat <<'SQL'

commit;

-- The result to look for: one row that says "Everything is in place"
select case when to_regprocedure('public.etsy_role()') is not null and to_regclass('public.etsy_edits') is not null
    and to_regprocedure('public.etsy_sync_save_history(uuid, jsonb, bigint, int)') is not null and to_regclass('public.etsy_ad_charges') is not null
    and to_regclass('public.etsy_printer_emails') is not null and to_regclass('public.etsy_todos') is not null and to_regclass('public.etsy_reminders') is not null
    and to_regclass('public.etsy_todo_comments') is not null
  then 'Everything is in place' else 'Something is missing: send Claude a screenshot' end as result;
SQL
} > setup_etsy.sql
