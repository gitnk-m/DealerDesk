#!/usr/bin/env bash
# Runs the database migrations and pgTAP tests against a local PostgreSQL.
# Needs: PostgreSQL 15+ with pgTAP, and pg_prove. Creates a fresh database each run.
#   scripts/db-test-local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${TEST_DB:-dealerdesk_test}"
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -d "$DB")

dropdb --if-exists "$DB" >/dev/null
createdb "$DB"
"${PSQL[@]}" -f supabase/tests/local/supabase_stub.sql
for f in supabase/migrations/*.sql; do
  echo "migrate  $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
"${PSQL[@]}" -c "create extension if not exists pgtap"
pg_prove -d "$DB" supabase/tests/*.test.sql
