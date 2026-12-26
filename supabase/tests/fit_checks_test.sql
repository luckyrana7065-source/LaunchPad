-- Job Fit checks: one unit of the daily scan quota per job, never twice, only by the server.
-- Run after the migrations. Each block raises an exception if a rule is broken.
\set ON_ERROR_STOP 1

insert into auth.users (id, email, email_confirmed_at) values
  ('fc000000-0000-0000-0000-0000000000c1', 'fit1@example.com', now()),
  ('fc000000-0000-0000-0000-0000000000c2', 'fit2@example.com', now());
insert into public.organizations (id, name, website_domain, verified_at, verification_method) values
  ('fc000000-0000-0000-0000-0000000000aa', 'Fitco', 'fitco.example', now(), 'email_otp');
insert into public.jobs (id, source, status, is_public, organization_id, title) values
  ('fc000000-0000-0000-0000-000000000001', 'employer_posted', 'active', true, 'fc000000-0000-0000-0000-0000000000aa', 'Open job 1'),
  ('fc000000-0000-0000-0000-000000000002', 'employer_posted', 'active', true, 'fc000000-0000-0000-0000-0000000000aa', 'Open job 2'),
  ('fc000000-0000-0000-0000-000000000003', 'employer_posted', 'active', true, 'fc000000-0000-0000-0000-0000000000aa', 'Open job 3'),
  ('fc000000-0000-0000-0000-000000000004', 'employer_posted', 'active', true, 'fc000000-0000-0000-0000-0000000000aa', 'Open job 4'),
  ('fc000000-0000-0000-0000-000000000005', 'employer_posted', 'closed', true, 'fc000000-0000-0000-0000-0000000000aa', 'Closed job');

-- Clients can neither unlock nor set the unlock time themselves.
set role authenticated;
select set_config('request.jwt.claim.sub', 'fc000000-0000-0000-0000-0000000000c1', false);
do $$ begin
  begin perform public.unlock_job_fit('fc000000-0000-0000-0000-0000000000c1', 'fc000000-0000-0000-0000-000000000001', true);
    raise exception 'BROKEN: a client unlocked a fit';
  exception when insufficient_privilege then null; end;
  perform public.save_public_job('fc000000-0000-0000-0000-000000000001');
  begin update public.user_jobs set fit_unlocked_at = now() where job_id = 'fc000000-0000-0000-0000-000000000001';
    raise exception 'BROKEN: a client set fit_unlocked_at';
  exception when insufficient_privilege then null; end;
  assert (select used from public.my_fit_checks()) = 0, 'checks used before any';
  assert (select monthly_limit from public.my_fit_checks()) = 3, 'free plan is not 3 checks a month';
end $$;
reset role;

-- The server takes one check per job; the same job again is free; the 4th job of the month is refused.
set role service_role;
do $$
declare me uuid := 'fc000000-0000-0000-0000-0000000000c1';
begin
  -- A saved job (save_public_job above) isn't unlocked by saving.
  assert (select fit_unlocked_at from public.user_jobs where user_id = me and job_id = 'fc000000-0000-0000-0000-000000000001') is null, 'saving unlocked the fit';
  assert public.unlock_job_fit(me, 'fc000000-0000-0000-0000-000000000001') = 'unlocked', 'first check';
  assert public.unlock_job_fit(me, 'fc000000-0000-0000-0000-000000000001') = 'already', 'the same job charged twice';
  assert public.unlock_job_fit(me, 'fc000000-0000-0000-0000-000000000002') = 'not_found', 'a job not on the list, without link_open';
  assert public.unlock_job_fit(me, 'fc000000-0000-0000-0000-000000000002', true) = 'unlocked', 'an open job put on the list';
  assert exists (select 1 from public.user_jobs where user_id = me and job_id = 'fc000000-0000-0000-0000-000000000002' and tracker_status = 'saved'), 'not on the list';
  assert public.unlock_job_fit(me, 'fc000000-0000-0000-0000-000000000005', true) = 'not_found', 'a closed job unlocked';
  -- One scan this month: the third check is the last.
  perform public.consume_ai_quota(me, 'job_screenshot');
  assert public.unlock_job_fit(me, 'fc000000-0000-0000-0000-000000000003', true) = 'quota', 'a 4th check this month (scans count)';
  assert not exists (select 1 from public.user_jobs where user_id = me and job_id = 'fc000000-0000-0000-0000-000000000003'), 'refused job put on the list';
  -- Someone else has their own 3.
  assert public.unlock_job_fit('fc000000-0000-0000-0000-0000000000c2', 'fc000000-0000-0000-0000-000000000003', true) = 'unlocked', 'quota shared between people';
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', 'fc000000-0000-0000-0000-0000000000c1', false);
do $$ begin
  assert (select used from public.my_fit_checks()) = 3, 'checks used this month not 3';
end $$;
reset role;

-- Clean up.
delete from public.ai_usage where user_id in ('fc000000-0000-0000-0000-0000000000c1', 'fc000000-0000-0000-0000-0000000000c2');
delete from public.jobs where id::text like 'fc000000-%';
delete from public.organizations where id = 'fc000000-0000-0000-0000-0000000000aa';
delete from auth.users where id in ('fc000000-0000-0000-0000-0000000000c1', 'fc000000-0000-0000-0000-0000000000c2');
\echo ALL_FIT_CHECK_TESTS_PASSED
