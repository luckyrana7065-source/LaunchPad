-- The site's move to aspirole.com (20270121000001_aspirole_domain.sql). The house account that adds
-- the found jobs is at aspirole.com, so an employer who signs in as someone@aspirole.com joins it
-- (employer-verify-email finds a work email's company by this domain). The admin dashboard leaves out
-- the stores' review account at the new address and the old one. Run after the migrations, inside a
-- transaction that is rolled back.
\set ON_ERROR_STOP 1
begin;

do $$ begin
  assert (select count(*) from public.organizations where finds_jobs) = 1, 'there should be one house account';
  assert (select website_domain from public.organizations where finds_jobs) = 'aspirole.com', 'the house account is not at aspirole.com';
  assert (select name from public.organizations where website_domain = 'aspirole.com') = 'Aspirole', 'aspirole.com finds another company';
  assert not exists (select 1 from public.organizations where website_domain = 'naukriswitch.com'), 'a company is still at naukriswitch.com';
  assert obj_description(to_regprocedure('public.admin_insights(integer)'), 'pg_proc') not ilike '%naukri%', 'the dashboard''s description names the old site';
end $$;

-- The move, as it ran on the live database: only the domain changes. The id stays, so the account's
-- members, jobs and job links stay with it, and it stays verified and trusted.
create temp table house_before as select id, name, verified_at, verification_method, jobs_need_review, created_by from public.organizations where finds_jobs;
update public.organizations set website_domain = 'naukriswitch.com' where finds_jobs;
insert into public.organizations (name, website_domain, verified_at, verification_method, jobs_need_review, finds_jobs)
values ('Initech', 'initech.example', now(), 'email_otp', true, false);
\ir ../migrations/20270121000001_aspirole_domain.sql
do $$ begin
  assert exists (
    select 1 from public.organizations o join house_before h using (id)
     where o.website_domain = 'aspirole.com' and o.finds_jobs and o.name = h.name and o.verified_at = h.verified_at
       and o.verification_method = h.verification_method and o.jobs_need_review = h.jobs_need_review
       and o.created_by is not distinct from h.created_by), 'BROKEN: the move changed more than the domain';
  assert (select website_domain from public.organizations where name = 'Initech') = 'initech.example', 'BROKEN: another company moved';
end $$;

-- Running it again changes nothing.
\ir ../migrations/20270121000001_aspirole_domain.sql
do $$ begin
  assert (select count(*) from public.organizations where finds_jobs) = 1, 'BROKEN: a second house account';
  assert (select id from public.organizations where website_domain = 'aspirole.com') = (select id from house_before), 'BROKEN: aspirole.com changed hands';
end $$;

-- If another company had already signed up at aspirole.com, the house account stays where it is and
-- the migration still finishes (with a notice), instead of failing on the unique domain.
update public.organizations set website_domain = 'naukriswitch.com' where finds_jobs;
insert into public.organizations (name, website_domain, verified_at, verification_method, jobs_need_review, finds_jobs)
values ('Aspirole (signed up early)', 'aspirole.com', now(), 'email_otp', true, false);
\ir ../migrations/20270121000001_aspirole_domain.sql
do $$ begin
  assert (select website_domain from public.organizations where finds_jobs) = 'naukriswitch.com', 'BROKEN: the house account moved onto a taken domain';
  assert (select name from public.organizations where website_domain = 'aspirole.com') = 'Aspirole (signed up early)', 'BROKEN: the other company lost its domain';
end $$;

-- The dashboard counts people, never the review account, at either address and in any case.
delete from auth.users;
insert into auth.users (id, email) values
  ('ad000000-0000-0000-0000-000000000001', 'asha@example.com'),
  ('ad000000-0000-0000-0000-000000000002', 'review@aspirole.com'),
  ('ad000000-0000-0000-0000-000000000003', 'Review@NaukriSwitch.com'),
  ('ad000000-0000-0000-0000-000000000004', 'reviewer@aspirole.com'),  -- a person, not the review account
  ('ad000000-0000-0000-0000-000000000005', 'boss@example.com');
insert into public.admins (user_id) values ('ad000000-0000-0000-0000-000000000005');
set role authenticated;
select set_config('request.jwt.claim.sub', 'ad000000-0000-0000-0000-000000000005', true);
do $$ declare d jsonb := public.admin_insights(30); begin
  assert d #>> '{people,total}' = '2', 'the review account counted, or a person didn''t: ' || (d ->> 'people');
  assert d #>> '{people,new}' = '2', 'new: ' || (d ->> 'people');
end $$;
reset role;
rollback;
\echo ALL_ASPIROLE_DOMAIN_TESTS_PASSED
