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
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/scale_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/employer_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/fit_checks_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/daily_check_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/found_jobs_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/open_jobs_pages_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/suggestions_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/job_sources_seed_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/job_boards_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/job_board_spread_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/payments_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/ai_limits_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/free_use_after_delete_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/mobile_number_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/aspirole_name_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/aspirole_domain_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/job_descriptions_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/review_account_test.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/insights_test.sql
DB="$DB" bash tests/concurrency_test.sh
# With every migration applied, check-applied.sql must find them all (add a line for each new one).
found=$(psql -XAt -v ON_ERROR_STOP=1 -d "$DB" -f check-applied.sql)
[ "$(echo "$found" | grep -c '|yes$')" = "$(ls migrations/*.sql | wc -l)" ] || { echo "check-applied.sql is out of step:"; echo "$found"; exit 1; }
echo ALL_MIGRATIONS_FOUND
