#!/usr/bin/env bash
# Applies all migrations to a throwaway local Postgres DB, re-applies the seed
# migrations to prove they're safe to re-run, then runs the security and data tests.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${DB:-lp_test}
dropdb --if-exists "$DB" && createdb "$DB"
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/auth_stub.sql
for f in migrations/*.sql; do psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"; done
for f in migrations/*_seed_*.sql; do psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"; done
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/rls_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/seed_test.sql
