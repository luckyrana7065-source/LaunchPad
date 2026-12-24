#!/usr/bin/env bash
# How the database copes with many people (docs/scaling.md): fills a throwaway local database with
# made-up people, then opens Home over and over, before and after 20270105000001_scale.sql.
#
#   USERS=20000 bash supabase/bench/run.sh       about a minute
#   USERS=1000000 bash supabase/bench/run.sh     about ten minutes, 35 GB of disk
#
# Needs PostgreSQL 16 or newer with pgbench, on this computer. SECONDS_EACH (10) and CLIENTS (8) can be set too.
set -euo pipefail
cd "$(dirname "$0")/.."
USERS=${USERS:-20000} CLIENTS=${CLIENTS:-8} EACH=${SECONDS_EACH:-10} DB=lp_bench SCALE=migrations/20270105000001_scale.sql
case "${PGHOST:-localhost}" in localhost | 127.0.0.1 | ::1 | /*) ;; *) echo "Only for a database on this computer, not $PGHOST."; exit 1 ;; esac
export PGOPTIONS='-c client_min_messages=warning'
run() { psql -XAtq -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
opens() { # opens <script>: how many times a second, and how long each takes
  pgbench -n -M prepared -c "$CLIENTS" -j 4 -T "$EACH" -D people="$USERS" -f "bench/$1" "$DB" 2>/dev/null |
    awk '/^latency average/ {ms=$4} /^tps/ {printf "%8.0f opens a second, %7.1f ms each\n", $3, ms}'
}
deletion() { # an account in the middle, rolled back
  run -c "explain (analyze, costs off, timing off, summary on) delete from auth.users where id = bench.person($USERS / 2)" -c rollback --single-transaction 2>/dev/null | awk '/Execution Time/ {printf "%8.0f ms\n", $3}'
}
same_answers() {
  run -c "select format('%s of %s people', count(*) filter (where a is not distinct from b), count(*)) from (
    select (select jsonb_agg(to_jsonb(x)) from bench.skill_gaps_before(bench.person(n)) x) a, (select jsonb_agg(to_jsonb(x)) from public.skill_gaps(bench.person(n)) x) b
      from generate_series(1, $USERS, greatest($USERS / 50, 1)) n) t"
}

dropdb --if-exists "$DB"; createdb "$DB"
run -f tests/auth_stub.sql
for f in migrations/*.sql; do [ "$f" = "$SCALE" ] && break; run -f "$f"; done
run -f bench/prepare.sql
# The function as it was, to compare answers with.
sed -n '/^create or replace function public.skill_gaps(uid uuid)/,/^\$\$;/p' migrations/20261230000001_skill_sprints.sql | sed 's/public.skill_gaps(uid/bench.skill_gaps_before(uid/' | run -f -
echo "Adding $USERS people..."
part=$(((USERS + 3) / 4))
for i in 0 1 2 3; do run -v from=$((i * part + 1)) -v to=$(((i + 1) * part < USERS ? (i + 1) * part : USERS)) -f bench/seed.sql & parts[i]=$!; done
for p in "${parts[@]}"; do wait "$p"; done
run -c 'vacuum (analyze)'
echo "Database: $(run -c "select pg_size_pretty(pg_database_size('$DB'))")"
echo "Before          $(opens open_today.sql)"
echo "  account deletion $(deletion)"
start=$(date +%s); run --single-transaction -f "$SCALE" >/dev/null; echo "Migration applied in $(($(date +%s) - start)) s"
run -c 'vacuum analyze public.jobs, public.skills, public.user_jobs'
echo "After, old app  $(opens open_today.sql)"
echo "After, new app  $(opens open_new.sql)"
echo "  account deletion $(deletion)"
echo "Same skill gaps as before: $(same_answers)"
[ -n "${KEEP:-}" ] || dropdb "$DB"
