-- "For you" on the Jobs page (src/features/jobs/suggestion-profile.ts and suggested-jobs-panel.tsx):
-- the person signed in can read every column the tab reads, as the app asks for it, and nobody
-- else's. Run after the migrations. Raises an exception if a rule is broken.
\set ON_ERROR_STOP 1

insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('ab000000-0000-0000-0000-000000000001', 'priya@example.com', now(), '{"providers":["google"]}', '{"full_name":"Priya"}'),
  ('ab000000-0000-0000-0000-000000000002', 'ravi@example.com', now(), '{"providers":["google"]}', '{"full_name":"Ravi"}');

-- Priya: goal and a liked role from the catalog, a role she typed, under a year, Pune, won't move, likes remote.
insert into public.onboarding_profiles
  (user_id, target_role_id, interested_role_ids, custom_roles, education_level, experience_level, experience_months, preferred_city, open_to_relocate, remote_preferred)
select 'ab000000-0000-0000-0000-000000000001', r.id, array[r.id], '{MIS Executive}', 3, 'lt_1', 8, 'Pune', false, true
from (select id from public.roles order by id limit 1) r
on conflict (user_id) do update set target_role_id = excluded.target_role_id, interested_role_ids = excluded.interested_role_ids,
  custom_roles = excluded.custom_roles, education_level = excluded.education_level, experience_level = excluded.experience_level,
  experience_months = excluded.experience_months, preferred_city = excluded.preferred_city,
  open_to_relocate = excluded.open_to_relocate, remote_preferred = excluded.remote_preferred;
insert into public.onboarding_profiles (user_id, preferred_city) values ('ab000000-0000-0000-0000-000000000002', 'Delhi')
on conflict (user_id) do update set preferred_city = excluded.preferred_city;

insert into public.user_skills (user_id, skill_id)
select 'ab000000-0000-0000-0000-000000000001'::uuid, id from public.skills where slug = 'sql'
union all
select 'ab000000-0000-0000-0000-000000000002'::uuid, id from public.skills where slug = 'javascript';

insert into public.resumes (user_id, title, content, is_primary) values
  ('ab000000-0000-0000-0000-000000000001', 'Priya', '{"headline":"Data Analyst"}', true),
  ('ab000000-0000-0000-0000-000000000002', 'Ravi', '{"headline":"Frontend Developer"}', true);

-- One employer: a live job, a closed one and one not public. Ravi has the live one on his list.
insert into public.organizations (id, name, website_domain, verified_at, verification_method) values
  ('ab000000-0000-0000-0000-0000000000a1', 'Kiran Retail', 'kiranretail.example', now(), 'email_otp');
insert into public.jobs (id, source, status, is_public, organization_id, title, company_name, location, required_skills, apply_url) values
  ('ab000000-0000-0000-0000-0000000000b1', 'employer_posted', 'active', true, 'ab000000-0000-0000-0000-0000000000a1', 'Data Analyst', 'Kiran Retail', 'Pune', '{SQL,Excel}', 'https://kiranretail.example/jobs/1'),
  ('ab000000-0000-0000-0000-0000000000b2', 'employer_posted', 'closed', true, 'ab000000-0000-0000-0000-0000000000a1', 'MIS Executive', 'Kiran Retail', 'Pune', '{Excel}', 'https://kiranretail.example/jobs/2'),
  ('ab000000-0000-0000-0000-0000000000b3', 'employer_posted', 'active', false, 'ab000000-0000-0000-0000-0000000000a1', 'Store Analyst', 'Kiran Retail', 'Pune', '{SQL}', 'https://kiranretail.example/jobs/3');
insert into public.user_jobs (user_id, job_id, tracker_status) values
  ('ab000000-0000-0000-0000-000000000002', 'ab000000-0000-0000-0000-0000000000b1', 'applied');

set role authenticated;
select set_config('request.jwt.claim.sub', 'ab000000-0000-0000-0000-000000000001', false);
do $$
declare
  a record;
begin
  -- The career goal, with its role's name (career/api.ts: target_role_id, daily_minutes, roles(title)).
  assert (select r.title is not null from public.onboarding_profiles op join public.roles r on r.id = op.target_role_id
          where op.user_id = 'ab000000-0000-0000-0000-000000000001'), 'BROKEN: the goal can''t be read';

  -- Every quiz column the tab reads, by name: one renamed, dropped or not granted fails here.
  select interested_role_ids, education_level, experience_level, preferred_city, open_to_relocate, remote_preferred, custom_roles, experience_months
    into strict a from public.onboarding_profiles where user_id = 'ab000000-0000-0000-0000-000000000001';
  assert cardinality(a.interested_role_ids) = 1 and a.custom_roles = '{MIS Executive}' and a.experience_level = 'lt_1'
     and a.experience_months = 8 and a.preferred_city = 'Pune' and a.open_to_relocate = false and a.remote_preferred = true,
    'BROKEN: quiz answers read back wrong';
  assert (select count(*) from public.onboarding_profiles) = 1, 'BROKEN: sees another person''s quiz answers';

  -- The liked roles' names (the role catalog is readable).
  assert exists (select 1 from public.roles r where r.id = any (a.interested_role_ids)), 'BROKEN: the role catalog can''t be read';

  -- Their skills by name (user_skills -> skills(name)), and only theirs.
  assert (select array_agg(s.name) from public.user_skills us join public.skills s on s.id = us.skill_id) = '{SQL}',
    'BROKEN: skills read wrong, or another person''s show';

  -- Their main résumé's headline (resumes list), and only theirs.
  assert (select count(*) from public.resumes) = 1, 'BROKEN: sees another person''s résumé';
  assert (select content->>'headline' from public.resumes where is_primary) = 'Data Analyst', 'BROKEN: main résumé can''t be read';

  -- Open jobs, as the app asks for them (open-jobs.ts, JOB_COLUMNS): only the live public one.
  perform id, title, company_name, found_by_naukriswitch, location, work_mode, employment_type, required_skills, preferred_skills,
          experience_min, experience_max, education, salary_min, salary_max, salary_currency, salary_period, description_text,
          apply_url, deadline, created_at
    from public.jobs where source = 'employer_posted' and status = 'active' and is_public;
  assert (select array_agg(id) from public.jobs
          where organization_id = 'ab000000-0000-0000-0000-0000000000a1' and source = 'employer_posted' and status = 'active' and is_public)
         = '{ab000000-0000-0000-0000-0000000000b1}', 'BROKEN: open jobs include a closed or private one';

  -- Their list (to leave out jobs applied to): Ravi's application isn't on it.
  assert (select count(*) from public.user_jobs) = 0, 'BROKEN: sees another person''s applications';

  -- Checks left this month, for the pill.
  select * into strict a from public.my_fit_checks();
  assert a.used = 0 and a.monthly_limit > 0, 'BROKEN: checks left can''t be read';
end $$;

-- Ravi sees none of Priya's answers, skills or résumé.
select set_config('request.jwt.claim.sub', 'ab000000-0000-0000-0000-000000000002', false);
do $$ begin
  assert (select count(*) from public.onboarding_profiles where user_id = 'ab000000-0000-0000-0000-000000000001') = 0, 'BROKEN: Ravi sees Priya''s quiz answers';
  assert (select count(*) from public.user_skills where user_id = 'ab000000-0000-0000-0000-000000000001') = 0, 'BROKEN: Ravi sees Priya''s skills';
  assert (select count(*) from public.resumes where user_id = 'ab000000-0000-0000-0000-000000000001') = 0, 'BROKEN: Ravi sees Priya''s résumé';
  assert (select count(*) from public.user_jobs) = 1, 'BROKEN: Ravi can''t see his own application';
end $$;

-- Signed out: no quiz answers or skills at all.
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.onboarding_profiles;
    raise exception 'BROKEN: anyone can read quiz answers';
  exception when insufficient_privilege then null;
  end;
  begin
    if exists (select 1 from public.user_skills) then raise exception 'BROKEN: anyone can read skills'; end if;
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
delete from public.jobs where organization_id = 'ab000000-0000-0000-0000-0000000000a1';
delete from public.organizations where id = 'ab000000-0000-0000-0000-0000000000a1';
delete from auth.users where id in ('ab000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000002');
select 'ALL_SUGGESTIONS_TESTS_PASSED';
