#!/usr/bin/env bash
# Applies all migrations to a throwaway local Postgres DB and runs the security tests.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${DB:-lp_test}
dropdb --if-exists "$DB" && createdb "$DB"
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/auth_stub.sql
for f in migrations/*.sql; do psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"; done
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/rls_test.sql
