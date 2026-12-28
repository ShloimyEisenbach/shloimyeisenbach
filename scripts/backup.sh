#!/usr/bin/env bash
# Backs up the database (schema + data) and every media file to ./backups/<date>/.
# The Etsy sign-in is left out on purpose: after a restore, connect Etsy again.
# The files hold private data (messages, accounts, orders). Never put them in Git.
# Needs: psql/pg_dump (PostgreSQL 15+ client) and curl.
# Usage: SUPABASE_DB_URL="postgresql://postgres.<ref>:<password>@<host>:5432/postgres" SUPABASE_URL="https://<ref>.supabase.co" ./scripts/backup.sh
set -euo pipefail
umask 077 # only you can open the files
: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL (Supabase → Project Settings → Database → Connection string, Session pooler)}"
: "${SUPABASE_URL:?Set SUPABASE_URL}"
OUT="backups/$(date +%Y-%m-%d_%H%M)"; mkdir -p "$OUT/media"
echo "Dumping database…"
pg_dump "$SUPABASE_DB_URL" --schema=public --no-owner --no-privileges --data-only --exclude-table-data=public.etsy_connection --exclude-table-data=public.etsy_sign_ins -f "$OUT/data.sql"
pg_dump "$SUPABASE_DB_URL" --schema=public --no-owner --no-privileges --schema-only -f "$OUT/schema.sql"
echo "Downloading media…"
psql "$SUPABASE_DB_URL" -At -c "select path from public.media_assets" | while read -r path; do
  mkdir -p "$OUT/media/$(dirname "$path")"
  curl -fsS "$SUPABASE_URL/storage/v1/object/public/media/$path" -o "$OUT/media/$path"
done
echo "Backup written to $OUT"
