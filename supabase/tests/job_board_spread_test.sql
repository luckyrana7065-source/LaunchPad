-- Job boards are read spread over the hour (migration 20270114000001): a 10-minute run reads at most
-- a fifth of the list, and every company is still read about once an hour. Run on the seeded list.
-- Changes nothing: everything happens in a transaction that is rolled back.
begin;

-- How many discover calls a run sends (one per 10 companies due).
do $$ begin
  assert public.found_jobs_discover_calls(0, 308) = 0, 'a run read boards with none due';
  assert public.found_jobs_discover_calls(5, 308) = 1, 'a few due: not one call';
  assert public.found_jobs_discover_calls(40, 308) = 4, 'one call per 10 due';
  assert public.found_jobs_discover_calls(308, 308) = 7, 'everything due: more than a fifth of the list at once';
  assert public.found_jobs_discover_calls(3, 3) = 1, 'a short list is not read';
  assert public.found_jobs_discover_calls(5000, 5000) = 16, 'a long list: more than 16 calls at once';
  assert public.found_jobs_discover_calls(-1, -1) = 0, 'nonsense in: calls out';
end $$;

-- Two hours of the schedule, from the first day, when every company is due at once: each run takes
-- the companies its calls claim (10 a call), then 10 minutes pass.
create temp table claims (run int, source_id uuid) on commit drop;
do $$
declare
  listed int := (select count(*) from public.job_sources where enabled);
  calls int;
begin
  assert listed >= 300, 'the seeded list is not here';
  update public.job_sources set tried_at = null;
  for run in 1..12 loop
    calls := public.found_jobs_discover_calls(public.job_sources_due(), listed);
    for c in 1..calls loop
      insert into claims select run, id from public.claim_job_sources(10);
    end loop;
    update public.job_sources set tried_at = tried_at - interval '10 minutes' where tried_at is not null;
  end loop;
end $$;

do $$
declare
  listed int := (select count(*) from public.job_sources where enabled);
  busiest int := (select max(n) from (select count(*) n from claims group by run) r);
begin
  assert busiest <= 70, format('a run read %s boards at once (the first round read them all within minutes)', busiest);
  assert (select count(distinct source_id) from claims where run <= 6) = listed, 'not every company was read in the first hour';
  assert (select count(*) from claims where run <= 6) = listed, 'a company was read twice in the first hour';
  assert (select count(distinct source_id) from claims where run > 6) = listed, 'not every company was read in the second hour';
  assert (select count(*) from claims where run > 6) = listed, 'a company was read twice in the second hour';
  -- The second hour starts like the first ended: spread, not every company due in the same run.
  assert (select count(*) from claims where run = 7) <= 70, 'the whole list came due together again';
end $$;

-- The schedule uses this count (the rest of it is tested in job_boards_test.sql).
do $$ begin
  assert (select prosrc from pg_proc where oid = 'public.run_found_jobs()'::regprocedure) like '%found_jobs_discover_calls(due,%',
    'the schedule does not use found_jobs_discover_calls';
  assert not has_function_privilege('anon', 'public.found_jobs_discover_calls(int, int)', 'execute'), 'anyone can call found_jobs_discover_calls';
end $$;

rollback;
select 'ALL_JOB_BOARD_SPREAD_TESTS_PASSED';
