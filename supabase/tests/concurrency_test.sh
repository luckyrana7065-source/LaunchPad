#!/usr/bin/env bash
# Two requests at the same moment: the first holds its transaction open while the second starts.
# Run by run.sh on the test database (DB=lp_test). Each check fails without the locks in
# 20270105000001_scale.sql.
set -euo pipefail
DB=${DB:-lp_test}
sql() { psql -XAtq -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

sql <<'SQL'
insert into auth.users (id, email) select ('d1000000-0000-0000-0000-00000000000' || n)::uuid, 'c' || n || '@example.com' from generate_series(1, 7) n;
-- Person 7 has 13 of a month's 15 skill tests used (the limits are raised for the test so only the month counts).
update public.ai_quota_limits set daily_limit = 100, monthly_limit = 15 where feature = 'skill_check' and tier = 'free';
insert into public.ai_usage (user_id, feature, used_on, count)
values ('d1000000-0000-0000-0000-000000000007', 'skill_check', date_trunc('month', (now() at time zone 'Asia/Kolkata')::date)::date, 13);
insert into public.resumes (user_id, title, content) select 'd1000000-0000-0000-0000-000000000001', 'Old ' || n, '{}' from generate_series(1, 2) n;
insert into public.jobs (id, source, title) values ('d2000000-0000-0000-0000-000000000001', 'user_screenshot', 'Shared post');
insert into public.user_jobs (user_id, job_id) values ('d1000000-0000-0000-0000-000000000004', 'd2000000-0000-0000-0000-000000000001');
SQL

as() { echo "set role authenticated; select set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-00000000000$1', false) \\g /dev/null"; }
# race <name> <first person> <first statement> <second person> <second statement>
race() {
  { as "$2"; echo "begin; $3; select pg_sleep(0.6) \\g /dev/null"; echo "commit;"; } | sql > "$out/$1.1" 2>&1 & local first=$!
  sleep 0.25
  { as "$4"; echo "$5;"; } | sql > "$out/$1.2" 2>&1 || true
  wait "$first" || { echo "$1: the first request failed"; cat "$out/$1.1"; return 1; }
}
new_resume() { echo "insert into public.resumes (user_id, title, content) values ('d1000000-0000-0000-0000-00000000000$1', '$2', '{}')"; }

race limit 1 "$(new_resume 1 A)" 1 "$(new_resume 1 B)" & p1=$!
race first 2 "$(new_resume 2 A)" 2 "$(new_resume 2 B)" & p2=$!
race skill 3 "select public.add_skill('Kite Building')" 3 "select public.add_skill('kite  building')" & p3=$!
{ echo "begin; insert into public.user_jobs (user_id, job_id) values ('d1000000-0000-0000-0000-000000000005', 'd2000000-0000-0000-0000-000000000001'); select pg_sleep(0.6) \\g /dev/null"; echo "commit;"; } | sql > "$out/save" 2>&1 & p4=$!
{ sleep 0.25; { as 4; echo "delete from public.user_jobs;"; } | sql > "$out/remove" 2>&1; } & p5=$!
for i in $(seq 1 12); do sql -c "select public.claim_ai_lease('lesson:x', gen_random_uuid(), 60)" > "$out/lease.$i" 2>&1 & l[i]=$!; done
for i in $(seq 1 8); do sql -c "select public.consume_ai_quota('d1000000-0000-0000-0000-000000000006', 'job_screenshot')" > "$out/quota.$i" 2>&1 & q[i]=$!; done
for i in $(seq 1 8); do sql -c "select public.consume_ai_quota('d1000000-0000-0000-0000-000000000007', 'skill_check')" > "$out/month.$i" 2>&1 & m[i]=$!; done
for p in $p1 $p2 $p3 $p4 $p5 "${l[@]}" "${q[@]}" "${m[@]}"; do wait "$p"; done

fail() { echo "BROKEN: $1"; tail -n 3 "$out"/*; exit 1; }
grep -q 'resume limit reached' "$out/limit.2" || fail 'a second résumé passed the limit of 3'
[ "$(sql -c "select count(*) from public.resumes where user_id = 'd1000000-0000-0000-0000-000000000001'")" = 3 ] || fail 'résumé limit'
[ "$(sql -c "select count(*) || '/' || count(*) filter (where is_primary) from public.resumes where user_id = 'd1000000-0000-0000-0000-000000000002'")" = 2/1 ] || fail 'two first résumés at once: both saved, one of them the main one'
{ [ "$(cat "$out/skill.1")" = "$(cat "$out/skill.2")" ] && [ "$(sql -c "select count(*) from public.skills where created_by = 'd1000000-0000-0000-0000-000000000003'")" = 1 ]; } || fail 'the same new skill added twice at once: one skill, no error'
[ "$(sql -c "select count(*) from public.user_jobs where job_id = 'd2000000-0000-0000-0000-000000000001'")" = 1 ] || fail 'a job just saved by somebody else was deleted'
[ "$(cat "$out"/lease.* | grep -c '^t$')" = 1 ] || fail 'one lease, one holder'
[ "$(cat "$out"/quota.* | grep -c '^t$')" = 3 ] || fail 'three free scans a month, however many are asked for at once'
[ "$(cat "$out"/month.* | grep -c '^t$')" = 2 ] || fail 'the last 2 skill tests of the month, however many are asked for at once'
sql -c "update public.ai_quota_limits set daily_limit = 1, monthly_limit = 1 where feature = 'skill_check' and tier = 'free'"
sql -c "delete from auth.users where id::text like 'd1000000%'" -c "delete from public.ai_leases"
[ "$(sql -c "select count(*) from public.jobs where id = 'd2000000-0000-0000-0000-000000000001'")" = 0 ] || fail 'left-over job post'
echo ALL_CONCURRENCY_TESTS_PASSED
