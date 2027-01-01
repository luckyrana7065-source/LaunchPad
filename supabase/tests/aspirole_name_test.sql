-- The product's name in the database (20270118000001_aspirole_name.sql): "Download my data" says
-- Aspirole, and so does the house account that adds the found jobs. The account was renamed at
-- naukriswitch.com; 20270121000001_aspirole_domain.sql then moved it to aspirole.com, so after every
-- migration it is found there (its own test: aspirole_domain_test.sql).
-- Run after the migrations. Each block raises an exception if a rule is broken.
\set ON_ERROR_STOP 1

insert into auth.users (id, email, email_confirmed_at) values
  ('a5000000-0000-0000-0000-0000000000a1', 'name1@example.com', now());

do $$ begin
  assert (select count(*) from public.organizations where finds_jobs) = 1, 'the house account is missing, or there are two';
  assert (select name from public.organizations where website_domain = 'aspirole.com' and finds_jobs) = 'Aspirole', 'the house account still has the old name';
  assert (select verified_at is not null from public.organizations where website_domain = 'aspirole.com'), 'BROKEN: renaming unverified the house account';
  assert not exists (select 1 from public.organizations where name in ('NaukriSwitch', 'Naukri Switch') and finds_jobs), 'the old name is still on a house account';
end $$;

-- Only the house account is renamed: a company that happens to share the old name keeps its own.
insert into public.organizations (name, website_domain, verified_at, verification_method, jobs_need_review, finds_jobs)
values ('NaukriSwitch Fans', 'nsfans.example', now(), 'manual', true, false);
do $$ begin
  -- Running the rename again changes nothing (the migration is safe to re-run).
  update public.organizations set name = 'Aspirole'
   where website_domain = 'naukriswitch.com' and finds_jobs and name is distinct from 'Aspirole';
  assert (select name from public.organizations where website_domain = 'nsfans.example') = 'NaukriSwitch Fans', 'BROKEN: another company was renamed';
  assert (select count(*) from public.organizations where name = 'Aspirole') = 1, 'BROKEN: more than one account is called Aspirole';
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'a5000000-0000-0000-0000-0000000000a1', false);
do $$
declare d jsonb := public.export_my_data();
begin
  assert d ->> 'format' = 'Aspirole data export v1', 'the data download still has the old name: ' || coalesce(d ->> 'format', 'none');
  assert d::text not like '%LaunchPad%' and d::text not like '%NaukriSwitch%', 'an old name is in the data download';
  -- Everything the download had before is still there.
  assert d ? 'profile' and d ? 'free_uses_carried' and d ? 'usage_stats' and d ? 'mock_interviews', 'BROKEN: a part of the data download went missing';
  assert d -> 'profile' ->> 'id' = 'a5000000-0000-0000-0000-0000000000a1', 'BROKEN: the download is not the signed-in person''s';
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', false);
