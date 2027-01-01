-- Jobs found on companies' own job boards (docs/job-boards.md): who can see the list, which boards
-- are due, recording a read, closing jobs that left a feed, India's share and the day's number.
-- Run after the migrations. Each block raises an exception if a rule is broken. Aspirole's own account
-- is at aspirole.com since 20270119000001_aspirole_domain.sql (aspirole_domain_test.sql).
\set ON_ERROR_STOP 1

-- The companies the seed migration lists (job_sources_seed_test.sql) are set aside while these tests
-- claim and count boards, and put back at the end: the tests below need only their own.
create temp table seeded_job_sources as select * from public.job_sources;
delete from public.job_sources;

insert into auth.users (id, email, email_confirmed_at) values
  ('0b000000-0000-4000-8000-0000000000e1', 'owner@naukriswitch.example', now()),  -- admin
  ('0b000000-0000-4000-8000-0000000000e2', 'cand@example.com', now()),            -- candidate
  ('0b000000-0000-4000-8000-0000000000e3', 'team@naukriswitch.example', now());   -- Aspirole's own portal member
insert into public.admins (user_id) values ('0b000000-0000-4000-8000-0000000000e1');
insert into public.org_members (org_id, user_id, role, work_email)
  select id, '0b000000-0000-4000-8000-0000000000e3', 'owner', 'team@aspirole.com' from public.organizations where website_domain = 'aspirole.com';

insert into public.job_sources (id, company_name, board, board_token, list_name, rank, tried_at, enabled) values
  ('0b000000-0000-4000-8000-000000000001', 'Stripe', 'greenhouse', 'stripe', 'top_global', 1, null, true),
  ('0b000000-0000-4000-8000-000000000002', 'CRED', 'lever', 'cred', 'top_india', 3, null, true),
  ('0b000000-0000-4000-8000-000000000003', 'Notion', 'ashby', 'notion', 'top_global', 2, now() - interval '10 minutes', true),
  ('0b000000-0000-4000-8000-000000000004', 'Old Co', 'lever', 'old-co', 'top_global', 9, null, false);

do $$ begin
  assert (select finds_jobs and verified_at is not null from public.organizations where website_domain = 'aspirole.com'), 'Aspirole''s own account is missing';
  assert public.found_jobs_per_day() = 300 and public.found_jobs_india_share() = 0.75, 'the owner''s numbers changed';
end $$;

-- A job in a feed, as the function sends it.
create function pg_temp.item(id text, india boolean, remote boolean, days_ago int, text_ text default null)
returns jsonb language sql as $$
  select jsonb_build_object('external_id', id, 'url', 'https://jobs.example/' || id, 'title', 'Job ' || id,
    'location', case when india then 'Bengaluru, India' else 'London' end, 'in_india', india, 'remote', remote,
    'posted_at', now() - make_interval(days => days_ago), 'posting_text', coalesce(text_, 'Job title: Job ' || id || E'\n\nThe post.'))
$$;
create function pg_temp.items(prefix text, n int, india boolean, remote boolean) returns jsonb language sql as $$
  select jsonb_agg(pg_temp.item(prefix || g, india, remote, 1)) from generate_series(1, n) g
$$;

-- ---- Who can see it -----------------------------------------------------------------------------
set role anon;
do $$ begin
  begin perform 1 from public.job_sources; raise exception 'BROKEN: anon read the company list';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.found_job_items; raise exception 'BROKEN: anon read found jobs';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', '0b000000-0000-4000-8000-0000000000e2', false);
do $$ begin
  assert (select count(*) from public.job_sources) = 0, 'a candidate read the company list';
  begin perform public.claim_job_sources(5); raise exception 'BROKEN: a candidate claimed boards';
  exception when insufficient_privilege then null; end;
  begin perform public.queue_found_jobs(); raise exception 'BROKEN: a candidate queued found jobs';
  exception when insufficient_privilege then null; end;
  begin perform public.record_job_feed('0b000000-0000-4000-8000-000000000001', '{}', '[]', true, 0, 0); raise exception 'BROKEN: a candidate recorded a feed';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '0b000000-0000-4000-8000-0000000000e1', false);
do $$ begin
  assert (select count(*) from public.job_sources where id::text like '0b000000-%') = 4, 'the admin can''t read the company list';
end $$;
reset role;

-- ---- Which boards are due -----------------------------------------------------------------------
set role service_role;
do $$
declare got text[];
begin
  -- Notion was tried 10 minutes ago; Old Co is switched off.
  assert public.job_sources_due() >= 2, 'boards not due';
  select array_agg(board_token) into got from public.claim_job_sources(1) where id::text like '0b000000-%';
  assert got = '{stripe}', format('the top company first, got %s', got);
  select array_agg(board_token) into got from public.claim_job_sources(100) where id::text like '0b000000-%';
  assert got = '{cred}', format('then the next, and never one tried within the hour or switched off; got %s', got);
  assert not exists (select 1 from public.claim_job_sources(100) where id::text like '0b000000-%'), 'claimed twice in an hour';
end $$;
reset role;

-- ---- Recording a read ---------------------------------------------------------------------------
set role service_role;
do $$
declare r record;
begin
  select * into r from public.record_job_feed('0b000000-0000-4000-8000-000000000001',
    '{a1,o1,o2,old1,bad1,bad2}',
    jsonb_build_array(pg_temp.item('a1', true, false, 2), pg_temp.item('o1', false, true, 1), pg_temp.item('o2', false, false, 3),
      pg_temp.item('bad1', true, false, 1) || '{"url": "http://jobs.example/bad1"}', pg_temp.item('bad2', true, false, 1, '')),
    true, 6, 1);
  assert r.added = 3 and r.closed = 0, format('added %s, closed %s', r.added, r.closed);
  assert (select count(*) from public.found_job_items where source_id = '0b000000-0000-4000-8000-000000000001') = 3, 'a job with a bad link or no text was kept';
  assert (select read_at is not null and jobs_in_feed = 6 and india_jobs_in_feed = 1 and failures = 0 from public.job_sources where id = '0b000000-0000-4000-8000-000000000001'), 'the read was not noted';
  assert (select array_agg(x order by x) from unnest(public.found_job_ids('0b000000-0000-4000-8000-000000000001')) x) = '{a1,o1,o2}', 'recorded ids';
  select * into r from public.record_job_feed('0b000000-0000-4000-8000-000000000001', '{a1}', jsonb_build_array(pg_temp.item('a1', true, false, 2)), true, 1, 1);
  assert r.added = 0, 'a job recorded twice';
end $$;
reset role;

-- ---- India's share and the day's number ---------------------------------------------------------
set role service_role;
do $$
declare n int; other int; india int; r record;
begin
  -- 10 jobs in India (a1 + 9 from CRED) and 10 elsewhere (o1, o2 + 8; three of them remote: o1, r1, r2).
  perform public.record_job_feed('0b000000-0000-4000-8000-000000000002', '{}', pg_temp.items('in', 9, true, false), true, 9, 9);
  perform public.record_job_feed('0b000000-0000-4000-8000-000000000003', '{}', pg_temp.items('r', 2, false, true) || pg_temp.items('x', 6, false, false), true, 8, 0);
  n := public.queue_found_jobs();
  select count(*) filter (where in_india), count(*) filter (where not in_india) into india, other from public.found_job_items where queued_at is not null;
  assert n = 13 and india = 10 and other = 3, format('queued %s: %s in India, %s elsewhere (want 10 and 3)', n, india, other);
  assert (select bool_and(remote) from public.found_job_items where queued_at is not null and not in_india), 'remote jobs outside India go first';
  -- On the queue as a link of Aspirole's account, with the company's name and the post's text.
  select l.* into r from public.employer_job_links l join public.found_job_items i on i.link_id = l.id where i.external_id = 'a1';
  assert r.org_id = (select id from public.organizations where website_domain = 'aspirole.com'), 'queued under another account';
  assert r.status = 'waiting' and r.company_name = 'Stripe' and r.source_id = '0b000000-0000-4000-8000-000000000001' and r.url = 'https://jobs.example/a1', 'the link lost its company or board';
  assert r.pasted_text like 'Job title: Job a1%', 'the link lost the post''s text';

  assert public.queue_found_jobs() = 0, 'more jobs outside India than a quarter of those listed';
  perform public.record_job_feed('0b000000-0000-4000-8000-000000000002', '{}', pg_temp.items('in2-', 3, true, false), true, 3, 3);
  assert public.queue_found_jobs() = 4, 'three new jobs in India make room for one elsewhere';
  select count(*) filter (where not in_india) into other from public.found_job_items where queued_at is not null;
  assert other = 4 and other <= 0.25 * 17, format('%s of 17 outside India', other);
end $$;
reset role;

-- Every queued job counts towards the day's number (owner: 300 a day; 18 here).
create or replace function public.found_jobs_per_day() returns int language sql immutable as $$ select 18 $$;
set role service_role;
do $$ begin
  perform public.record_job_feed('0b000000-0000-4000-8000-000000000002', '{}', pg_temp.items('in3-', 5, true, false), true, 5, 5);
  assert public.queue_found_jobs() = 1, 'queued past the day''s number';
  assert public.queue_found_jobs() = 0, 'queued past the day''s number on a second call';
end $$;
reset role;
create or replace function public.found_jobs_per_day() returns int language sql immutable as $$ select 300 $$;

-- ---- The queue: employers' own links first; board jobs skip the daily page check ----------------
do $$
declare ns uuid := (select id from public.organizations where website_domain = 'aspirole.com');
begin
  insert into public.employer_job_links (org_id, url, pasted_text) values (ns, 'https://careers.epam.example/1', repeat('A job. ', 40));
end $$;
set role service_role;
do $$
declare ns uuid := (select id from public.organizations where website_domain = 'aspirole.com'); got text;
begin
  select url into got from public.claim_job_links(ns, 1);
  assert got = 'https://careers.epam.example/1', format('a board''s job was read before a link added by hand: %s', got);
end $$;
reset role;

-- a1 is read and live; o1 is being read; the rest wait.
do $$
declare ns uuid := (select id from public.organizations where website_domain = 'aspirole.com');
begin
  insert into public.jobs (id, source, status, is_public, organization_id, title, company_name, found_by_naukriswitch)
  values ('0b000000-0000-4000-8000-0000000000b1', 'employer_posted', 'active', true, ns, 'Job a1', 'Stripe', true);
  update public.employer_job_links set status = 'done', job_id = '0b000000-0000-4000-8000-0000000000b1', checked_at = null
   where id = (select link_id from public.found_job_items where external_id = 'a1');
  update public.employer_job_links set status = 'processing', updated_at = now() where id = (select link_id from public.found_job_items where external_id = 'o1');
end $$;
set role service_role;
do $$
declare before int := public.job_checks_due();
begin
  reset role;
  update public.employer_job_links set source_id = null where id = (select link_id from public.found_job_items where external_id = 'a1');
  set role service_role;
  assert public.job_checks_due() = before + 1, 'the daily page check doesn''t skip board jobs';
  reset role;
  update public.employer_job_links set source_id = '0b000000-0000-4000-8000-000000000001' where id = (select link_id from public.found_job_items where external_id = 'a1');
end $$;
reset role;

-- ---- Jobs that leave a feed ---------------------------------------------------------------------
-- Stripe's feed now has only o2. A read cut short closes nothing; one complete read missing a job
-- keeps it (a passing hiccup); the second closes its live job and drops its waiting link. A job
-- being read right now waits for the next read.
set role service_role;
select public.record_job_feed('0b000000-0000-4000-8000-000000000001', '{o2}', '[]', false, 1, 0);
select public.record_job_feed('0b000000-0000-4000-8000-000000000001', '{o2}', '[]', true, 1, 0);
do $$ begin
  assert (select status from public.jobs where id = '0b000000-0000-4000-8000-0000000000b1') = 'active', 'closed after one read missing it';
end $$;
select public.record_job_feed('0b000000-0000-4000-8000-000000000001', '{o2}', '[]', true, 1, 0);
do $$ begin
  assert (select status from public.jobs where id = '0b000000-0000-4000-8000-0000000000b1') = 'closed', 'a job gone from its feed stayed live';
  assert not exists (select 1 from public.found_job_items where external_id = 'a1'), 'a gone job is still recorded';
  assert exists (select 1 from public.found_job_items where external_id = 'o1'), 'a job being read was dropped';
  assert exists (select 1 from public.found_job_items where external_id = 'o2'), 'a job still in the feed was dropped';
end $$;
reset role;

-- Not queued within 30 days of being posted: forgotten.
insert into public.found_job_items (source_id, external_id, url, title, in_india, posted_at, posting_text)
values ('0b000000-0000-4000-8000-000000000002', 'stale', 'https://jobs.example/stale', 'Stale', true, now() - interval '40 days', 'The post.');
set role service_role;
select public.record_job_feed('0b000000-0000-4000-8000-000000000002', '{stale}', '[]', true, 1, 1);
do $$ begin
  assert not exists (select 1 from public.found_job_items where external_id = 'stale'), 'a month-old job never queued is still kept';
end $$;

-- ---- Failed reads -------------------------------------------------------------------------------
do $$ begin
  perform public.record_job_feed_error('0b000000-0000-4000-8000-000000000003', 'unreachable');
  perform public.record_job_feed_error('0b000000-0000-4000-8000-000000000003', 'unreachable');
  perform public.record_job_feed_error('0b000000-0000-4000-8000-000000000003', 'unreachable');
  assert (select enabled and failures = 3 and last_error = 'unreachable' from public.job_sources where id = '0b000000-0000-4000-8000-000000000003'), 'a board that is down was switched off';
  perform public.record_job_feed_error('0b000000-0000-4000-8000-000000000002', 'not_found');
  perform public.record_job_feed_error('0b000000-0000-4000-8000-000000000002', 'not_found');
  assert (select enabled from public.job_sources where id = '0b000000-0000-4000-8000-000000000002'), 'switched off after two "no such company"';
  perform public.record_job_feed_error('0b000000-0000-4000-8000-000000000002', 'not_found');
  assert (select not enabled from public.job_sources where id = '0b000000-0000-4000-8000-000000000002'), 'still read after three "no such company"';
  begin perform public.run_found_jobs(); raise exception 'BROKEN: the service role ran the schedule';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---- An employer's 50 links a day count only links people add ------------------------------------
do $$
declare ns uuid := (select id from public.organizations where website_domain = 'aspirole.com');
begin
  insert into public.employer_job_links (org_id, url, pasted_text, source_id, company_name)
  select ns, 'https://jobs.example/bulk' || g, 'The post.', '0b000000-0000-4000-8000-000000000001', 'Stripe' from generate_series(1, 60) g;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '0b000000-0000-4000-8000-0000000000e3', false);
do $$ begin
  perform public.add_job_link((select id from public.organizations where website_domain = 'aspirole.com'), 'https://careers.epam.example/2');
end $$;
reset role;

-- The schedule, without the Vault secrets (as here): does nothing.
do $$ begin
  assert public.run_found_jobs() = 0, 'the schedule called out without its secrets';
end $$;

-- ---- Clean up -----------------------------------------------------------------------------------
delete from public.employer_job_links where org_id = (select id from public.organizations where website_domain = 'aspirole.com')
  and (source_id::text like '0b000000-%' or url like 'https://careers.epam.example/%' or url like 'https://jobs.example/%');
delete from public.jobs where id = '0b000000-0000-4000-8000-0000000000b1';
delete from public.job_sources where id::text like '0b000000-%';
insert into public.job_sources select * from seeded_job_sources;
do $$ begin
  assert (select count(*) from public.job_sources) = (select count(*) from seeded_job_sources), 'the seeded companies were not put back';
end $$;
delete from public.org_members where user_id = '0b000000-0000-4000-8000-0000000000e3';
delete from public.admins where user_id = '0b000000-0000-4000-8000-0000000000e1';
delete from auth.users where id::text like '0b000000-%';
select 'ALL_JOB_BOARDS_TESTS_PASSED';
