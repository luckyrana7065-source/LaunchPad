-- The daily job check: which live jobs are due from 05:00 India time, claimed once each.
-- Run after the migrations. Each block raises an exception if a rule is broken.
\set ON_ERROR_STOP 1

do $$ begin
  -- 04:59 IST on 26 Dec is still the round that began at 05:00 IST on 25 Dec (23:30 UTC on the 24th).
  assert public.job_check_round_start('2026-12-25 23:29:00+00') = '2026-12-24 23:30:00+00', 'round before 05:00 IST';
  assert public.job_check_round_start('2026-12-25 23:30:00+00') = '2026-12-25 23:30:00+00', 'round at 05:00 IST';
  assert public.job_check_round_start('2026-12-26 12:00:00+00') = '2026-12-25 23:30:00+00', 'round in the afternoon';
end $$;

insert into public.organizations (id, name, website_domain, verified_at, verification_method) values
  ('dc000000-0000-0000-0000-0000000000aa', 'Checkco', 'checkco.example', now(), 'email_otp');
insert into public.jobs (id, source, status, is_public, organization_id, title) values
  ('dc000000-0000-0000-0000-000000000001', 'employer_posted', 'active', true, 'dc000000-0000-0000-0000-0000000000aa', 'Checked yesterday'),
  ('dc000000-0000-0000-0000-000000000002', 'employer_posted', 'active', true, 'dc000000-0000-0000-0000-0000000000aa', 'Checked this round'),
  ('dc000000-0000-0000-0000-000000000003', 'employer_posted', 'closed', true, 'dc000000-0000-0000-0000-0000000000aa', 'Closed'),
  ('dc000000-0000-0000-0000-000000000004', 'employer_posted', 'active', true, 'dc000000-0000-0000-0000-0000000000aa', 'Pasted text'),
  ('dc000000-0000-0000-0000-000000000005', 'employer_posted', 'active', true, 'dc000000-0000-0000-0000-0000000000aa', 'Never checked');
insert into public.employer_job_links (org_id, url, pasted_text, status, job_id, checked_at) values
  ('dc000000-0000-0000-0000-0000000000aa', 'https://checkco.example/1', null, 'done', 'dc000000-0000-0000-0000-000000000001', public.job_check_round_start() - interval '1 hour'),
  ('dc000000-0000-0000-0000-0000000000aa', 'https://checkco.example/2', null, 'done', 'dc000000-0000-0000-0000-000000000002', public.job_check_round_start() + interval '1 second'),
  ('dc000000-0000-0000-0000-0000000000aa', 'https://checkco.example/3', null, 'done', 'dc000000-0000-0000-0000-000000000003', null),
  ('dc000000-0000-0000-0000-0000000000aa', 'https://www.linkedin.com/jobs/view/4', repeat('Job text. ', 30), 'done', 'dc000000-0000-0000-0000-000000000004', public.job_check_round_start() - interval '1 day'),
  ('dc000000-0000-0000-0000-0000000000aa', 'https://checkco.example/5', null, 'done', 'dc000000-0000-0000-0000-000000000005', null);

set role service_role;
do $$
declare got text[];
begin
  assert public.job_checks_due() = 3, format('%s jobs due, not 3', public.job_checks_due());
  select array_agg(url order by url) into got from public.claim_job_link_checks(2);
  assert array_length(got, 1) = 2, 'claimed more or fewer than asked';
  select got || array_agg(url order by url) into got from public.claim_job_link_checks(40);
  assert array_length(got, 1) = 3, format('claimed %s', got);
  assert 'https://checkco.example/2' <> all(got) and 'https://checkco.example/3' <> all(got), 'checked a job twice in a round, or a closed one';
  assert 'https://www.linkedin.com/jobs/view/4' = any(got), 'a pasted-text job was skipped';
  assert public.job_checks_due() = 0, 'still due after being claimed';
  assert not exists (select 1 from public.claim_job_link_checks(40)), 'claimed again in the same round';
  begin perform public.run_job_checks(); raise exception 'BROKEN: the service role ran the schedule';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- With nothing due, or without Vault (as here), the schedule's call does nothing and doesn't fail.
do $$ begin
  assert public.run_job_checks() = 0, 'called with nothing due';
  update public.employer_job_links set checked_at = null where org_id = 'dc000000-0000-0000-0000-0000000000aa';
  assert public.run_job_checks() = 0, 'called without Vault secrets';
end $$;

set role authenticated;
do $$ begin
  begin perform public.job_checks_due(); raise exception 'BROKEN: a client counted due checks';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

delete from public.jobs where id::text like 'dc000000-%';
delete from public.organizations where id = 'dc000000-0000-0000-0000-0000000000aa';
\echo ALL_DAILY_CHECK_TESTS_PASSED
