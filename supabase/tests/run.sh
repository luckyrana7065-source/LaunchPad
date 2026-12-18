#!/usr/bin/env bash
# Applies all migrations to throwaway local Postgres DBs and runs the tests.
#  1. Security tests (rls_test.sql) run on a DB with every migration EXCEPT the
#     *_seed_*.sql data seeds, because they insert their own fixture skills.
#  2. Seed data tests (seed_test.sql) run on a second DB with every migration.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${DB:-lp_test}
SEED_DB="${DB}_seed"

dropdb --if-exists "$DB" && createdb "$DB"
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/auth_stub.sql
for f in migrations/*.sql; do
  case "$(basename "$f")" in *_seed_*) continue ;; esac
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"
done
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/rls_test.sql

dropdb --if-exists "$SEED_DB" && createdb "$SEED_DB"
psql -v ON_ERROR_STOP=1 -q -d "$SEED_DB" -f tests/auth_stub.sql
for f in migrations/*.sql; do psql -v ON_ERROR_STOP=1 -q -d "$SEED_DB" -f "$f"; done
# Seeds must be safe to re-run.
for f in migrations/*_seed_*.sql; do psql -v ON_ERROR_STOP=1 -q -d "$SEED_DB" -f "$f"; done
psql -v ON_ERROR_STOP=1 -q -d "$SEED_DB" -f tests/seed_test.sql
