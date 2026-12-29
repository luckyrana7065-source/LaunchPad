-- Employer job links: who can add, read, process and review them, and what candidates see.
-- Run after the migrations. Each block raises an exception if a rule is broken.
\set ON_ERROR_STOP 1

insert into auth.users (id, email, email_confirmed_at) values
  ('e1000000-0000-0000-0000-000000000001', 'hr@acme.example', now()),       -- Acme recruiter
  ('e2000000-0000-0000-0000-000000000002', 'hr@globex.example', now()),     -- Globex recruiter
  ('e3000000-0000-0000-0000-000000000003', 'owner@naukriswitch.example', now()), -- admin
  ('c1000000-0000-0000-0000-0000000000c1', 'cand1@example.com', now()),     -- candidate
  ('c2000000-0000-0000-0000-0000000000c2', 'cand2@example.com', now());     -- candidate
insert into public.organizations (id, name, website_domain, verified_at, verification_method) values
  ('a0000000-0000-0000-0000-00000000000a', 'Acme', 'acme.example', now(), 'email_otp'),
  ('b0000000-0000-0000-0000-00000000000b', 'Globex', 'globex.example', now(), 'email_otp'),
  ('d0000000-0000-0000-0000-00000000000d', 'Unverified', 'unverified.example', null, null);
insert into public.org_members (org_id, user_id, role, work_email) values
  ('a0000000-0000-0000-0000-00000000000a', 'e1000000-0000-0000-0000-000000000001', 'owner', 'hr@acme.example'),
  ('b0000000-0000-0000-0000-00000000000b', 'e2000000-0000-0000-0000-000000000002', 'owner', 'hr@globex.example'),
  ('d0000000-0000-0000-0000-00000000000d', 'e1000000-0000-0000-0000-000000000001', 'owner', 'hr@unverified.example');
insert into public.admins (user_id) values ('e3000000-0000-0000-0000-000000000003');

do $$ begin
  assert public.is_feature_enabled('employer_portal'), 'employer portal not switched on';
end $$;

-- An Acme recruiter adds links: only to Acme, only real https links, never twice.
set role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000001', false);
do $$
declare a uuid; b uuid;
begin
  a := public.add_job_link('a0000000-0000-0000-0000-00000000000a', '  https://acme.example/careers/data-analyst#apply ');
  b := public.add_job_link('a0000000-0000-0000-0000-00000000000a', 'https://acme.example/careers/data-analyst');
  assert a = b, 'the same link (without its #part) was added twice';
  assert (select url from public.employer_job_links where id = a) = 'https://acme.example/careers/data-analyst', 'link not cleaned';
  assert (select submitted_by from public.employer_job_links where id = a) = 'e1000000-0000-0000-0000-000000000001', 'adder not recorded';

  begin perform public.add_job_link('b0000000-0000-0000-0000-00000000000b', 'https://globex.example/jobs/1');
    raise exception 'BROKEN: added a link to another company';
  exception when insufficient_privilege then null; end;
  begin perform public.add_job_link('d0000000-0000-0000-0000-00000000000d', 'https://unverified.example/jobs/1');
    raise exception 'BROKEN: an unverified company added a link';
  exception when insufficient_privilege then null; end;
  begin perform public.add_job_link('a0000000-0000-0000-0000-00000000000a', 'http://acme.example/jobs/2');
    raise exception 'BROKEN: accepted a link that is not https';
  exception when invalid_parameter_value then null; end;
  begin perform public.add_job_link('a0000000-0000-0000-0000-00000000000a', 'https://acme.example/a job');
    raise exception 'BROKEN: accepted a link with a space';
  exception when invalid_parameter_value then null; end;
  begin perform public.add_job_link('a0000000-0000-0000-0000-00000000000a', 'javascript:alert(1)');
    raise exception 'BROKEN: accepted a script link';
  exception when invalid_parameter_value then null; end;

  begin
    insert into public.employer_job_links (org_id, url) values ('a0000000-0000-0000-0000-00000000000a', 'https://acme.example/x');
    raise exception 'BROKEN: app wrote a link directly';
  exception when insufficient_privilege then null; end;
  begin
    update public.employer_job_links set status = 'done';
    raise exception 'BROKEN: app changed a link''s status';
  exception when insufficient_privilege then null; end;
  begin perform public.claim_job_links(null, 10); raise exception 'BROKEN: app claimed links to process';
  exception when insufficient_privilege then null; end;
  begin perform public.review_employer_job(gen_random_uuid(), true); raise exception 'BROKEN: a recruiter reviewed a job';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.admins; raise exception 'BROKEN: app read the admin list';
  exception when insufficient_privilege then null; end;
  assert not public.is_admin(), 'recruiter counted as admin';
end $$;

-- 50 links a day per company.
do $$ begin
  for i in 2..50 loop
    perform public.add_job_link('a0000000-0000-0000-0000-00000000000a', 'https://acme.example/jobs/' || i);
  end loop;
  begin perform public.add_job_link('a0000000-0000-0000-0000-00000000000a', 'https://acme.example/jobs/51');
    raise exception 'BROKEN: passed the daily limit';
  exception when program_limit_exceeded then null; end;
  -- An existing link is still answered at the limit.
  perform public.add_job_link('a0000000-0000-0000-0000-00000000000a', 'https://acme.example/jobs/2');
end $$;
reset role;
delete from public.employer_job_links where url like 'https://acme.example/jobs/%';

-- Globex sees only its own links; a candidate sees none.
set role authenticated;
select set_config('request.jwt.claim.sub', 'e2000000-0000-0000-0000-000000000002', false);
do $$ begin
  perform public.add_job_link('b0000000-0000-0000-0000-00000000000b', 'https://globex.example/jobs/1', 'Hiring a Java developer in Pune.');
  assert (select count(*) from public.employer_job_links) = 1, 'BROKEN: a company sees another company''s links';
end $$;
select set_config('request.jwt.claim.sub', 'c1000000-0000-0000-0000-0000000000c1', false);
do $$ begin
  assert (select count(*) from public.employer_job_links) = 0, 'BROKEN: a candidate sees employer links';
  assert (select count(*) from public.organizations) = 0, 'BROKEN: a candidate sees companies';
end $$;
select set_config('request.jwt.claim.sub', 'e3000000-0000-0000-0000-000000000003', false);
do $$ begin
  assert public.is_admin(), 'admin not recognised';
  assert (select count(*) from public.employer_job_links) = 2, 'admin should see every link';
  -- The three above, and NaukriSwitch's own account (made by 20270113000001_job_boards).
  assert (select count(*) from public.organizations) = 4, 'admin should see every company';
end $$;
reset role;

-- The Edge Function (service role) claims links once each, oldest first.
set role service_role;
do $$
declare first_run int; second_run int;
begin
  select count(*) into first_run from public.claim_job_links(null, 1);
  select count(*) into second_run from public.claim_job_links('b0000000-0000-0000-0000-00000000000b', 10);
  assert first_run = 1 and second_run = 1, format('claims: %s then %s', first_run, second_run);
  assert (select count(*) from public.claim_job_links(null, 10)) = 0, 'a link was claimed twice';
  assert (select bool_and(status = 'processing' and attempts = 1) from public.employer_job_links), 'claim did not mark the links';
  -- A run that stopped 10 minutes ago leaves its link to the next run.
  update public.employer_job_links set updated_at = now() - interval '11 minutes' where org_id = 'b0000000-0000-0000-0000-00000000000b';
end $$;
reset role;
-- (updated_at is set by the trigger, so age it without the trigger.)
alter table public.employer_job_links disable trigger employer_job_links_touch;
update public.employer_job_links set updated_at = now() - interval '11 minutes' where org_id = 'b0000000-0000-0000-0000-00000000000b';
alter table public.employer_job_links enable trigger employer_job_links_touch;
set role service_role;
do $$ begin
  assert (select count(*) from public.claim_job_links(null, 10)) = 1, 'a stuck link was not taken again';
end $$;

-- The function makes Acme's job: waiting for review.
insert into public.jobs (id, source, status, is_public, organization_id, title, company_name, apply_url, required_skills, deadline, submitted_by)
values ('f0000000-0000-0000-0000-00000000000f', 'employer_posted', 'pending_review', true, 'a0000000-0000-0000-0000-00000000000a',
        'Data Analyst', 'Acme', 'https://acme.example/careers/data-analyst', '{SQL}', null, 'e1000000-0000-0000-0000-000000000001');
update public.employer_job_links set status = 'done', job_id = 'f0000000-0000-0000-0000-00000000000f', processed_at = now()
 where url = 'https://acme.example/careers/data-analyst';
reset role;

-- Candidates don't see a job before it is approved, and can't save it.
set role authenticated;
select set_config('request.jwt.claim.sub', 'c1000000-0000-0000-0000-0000000000c1', false);
do $$ begin
  assert (select count(*) from public.jobs where source = 'employer_posted') = 0, 'BROKEN: candidate sees a job waiting for review';
  begin perform public.save_public_job('f0000000-0000-0000-0000-00000000000f'); raise exception 'BROKEN: saved a job waiting for review';
  exception when no_data_found then null; end;
end $$;
-- Acme sees its own job; Globex doesn't.
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000001', false);
do $$ begin
  assert (select count(*) from public.jobs where id = 'f0000000-0000-0000-0000-00000000000f') = 1, 'company can''t see its own job';
end $$;
reset role;
select set_config('test.acme_link', (select id::text from public.employer_job_links where url = 'https://acme.example/careers/data-analyst'), false);
set role authenticated;
select set_config('request.jwt.claim.sub', 'e2000000-0000-0000-0000-000000000002', false);
do $$ begin
  assert (select count(*) from public.jobs where id = 'f0000000-0000-0000-0000-00000000000f') = 0, 'BROKEN: another company sees a job waiting for review';
  begin perform public.close_job_link(current_setting('test.acme_link')::uuid, true); raise exception 'BROKEN: another company removed Acme''s link';
  exception when no_data_found then null; end;
  begin perform public.retry_job_link(current_setting('test.acme_link')::uuid); raise exception 'BROKEN: another company retried Acme''s link';
  exception when no_data_found then null; end;
end $$;
reset role;
do $$ begin
  assert (select status from public.jobs where id = 'f0000000-0000-0000-0000-00000000000f') = 'pending_review', 'BROKEN: another company closed Acme''s job';
end $$;

-- The admin approves it: now every candidate sees it, with no way to change it.
set role authenticated;
select set_config('request.jwt.claim.sub', 'e3000000-0000-0000-0000-000000000003', false);
do $$ begin
  assert (select count(*) from public.jobs where status = 'pending_review' and source = 'employer_posted') = 1, 'admin can''t see the queue';
  perform public.review_employer_job('f0000000-0000-0000-0000-00000000000f', true);
  begin perform public.review_employer_job('f0000000-0000-0000-0000-00000000000f', true); raise exception 'BROKEN: reviewed twice';
  exception when no_data_found then null; end;
end $$;
select set_config('request.jwt.claim.sub', 'c1000000-0000-0000-0000-0000000000c1', false);
do $$ begin
  assert (select count(*) from public.jobs where source = 'employer_posted' and status = 'active') = 1, 'candidate can''t see a live job';
  begin update public.jobs set title = 'Mine' where id = 'f0000000-0000-0000-0000-00000000000f'; raise exception 'BROKEN: candidate changed a job';
  exception when insufficient_privilege then null; end;
  perform public.save_public_job('f0000000-0000-0000-0000-00000000000f');
  perform public.save_public_job('f0000000-0000-0000-0000-00000000000f');  -- twice is fine
  assert (select count(*) from public.user_jobs where job_id = 'f0000000-0000-0000-0000-00000000000f') = 1, 'job not saved to the list';
  assert (select tracker_status = 'saved' and fit_score is null from public.user_jobs where job_id = 'f0000000-0000-0000-0000-00000000000f'), 'saved with the wrong fields';
  update public.user_jobs set tracker_status = 'applied', applied_at = now() where job_id = 'f0000000-0000-0000-0000-00000000000f';
end $$;
reset role;

-- Acme closes it: it leaves everyone's Jobs page, but stays on the list of the person who applied.
set role authenticated;
select set_config('request.jwt.claim.sub', 'e1000000-0000-0000-0000-000000000001', false);
do $$ begin
  perform public.close_job_link((select id from public.employer_job_links where job_id = 'f0000000-0000-0000-0000-00000000000f'));
end $$;
select set_config('request.jwt.claim.sub', 'c1000000-0000-0000-0000-0000000000c1', false);
do $$ begin
  assert (select status from public.jobs where id = 'f0000000-0000-0000-0000-00000000000f') = 'closed', 'closed job lost from the applicant''s list';
end $$;
select set_config('request.jwt.claim.sub', 'c2000000-0000-0000-0000-0000000000c2', false);
do $$ begin
  assert (select count(*) from public.jobs where source = 'employer_posted') = 0, 'BROKEN: a closed job is still listed';
  begin perform public.save_public_job('f0000000-0000-0000-0000-00000000000f'); raise exception 'BROKEN: saved a closed job';
  exception when no_data_found then null; end;
end $$;
reset role;

-- A job whose last day has passed closes by itself; a trusted company's jobs skip review.
insert into public.jobs (id, source, status, is_public, organization_id, title, deadline)
values ('f1000000-0000-0000-0000-00000000000f', 'employer_posted', 'active', true, 'b0000000-0000-0000-0000-00000000000b', 'Old job', current_date - 2),
       ('f2000000-0000-0000-0000-00000000000f', 'employer_posted', 'pending_review', true, 'b0000000-0000-0000-0000-00000000000b', 'New job', current_date + 30);
set role service_role;
do $$ begin
  assert public.close_expired_employer_jobs() = 1, 'expired job not closed';
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', 'e2000000-0000-0000-0000-000000000002', false);
do $$ begin
  begin perform public.set_company_trusted('b0000000-0000-0000-0000-00000000000b', true); raise exception 'BROKEN: a company trusted itself';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', 'e3000000-0000-0000-0000-000000000003', false);
do $$ begin
  perform public.set_company_trusted('b0000000-0000-0000-0000-00000000000b', true);
end $$;
reset role;
do $$ begin
  assert (select status from public.jobs where id = 'f2000000-0000-0000-0000-00000000000f') = 'active', 'trusting a company left its jobs waiting';
  assert (select not jobs_need_review from public.organizations where id = 'b0000000-0000-0000-0000-00000000000b'), 'company not trusted';
end $$;

-- The website's job board: anyone sees live employer jobs, only the post's own details.
set role anon;
do $$
declare n int;
begin
  select count(*) into n from public.public_jobs(200);
  assert n = 1, format('job board shows %s jobs, not the 1 live one', n);
  assert exists (select 1 from public.public_job('f2000000-0000-0000-0000-00000000000f')), 'a live job missing from its own page';
  assert not exists (select 1 from public.public_jobs(200) where id = 'f1000000-0000-0000-0000-00000000000f'), 'an expired job on the job board';
  assert (select company_domain from public.public_job('f2000000-0000-0000-0000-00000000000f')) is not null, 'no company domain';
  assert (select description_text from public.public_jobs(200)) is null, 'the board list carries descriptions';
  assert (select description_text from public.public_jobs(200, true)) is not distinct from
         (select description_text from public.public_job('f2000000-0000-0000-0000-00000000000f')), 'the app feed lost the description';
  begin perform 1 from public.jobs limit 1; raise exception 'BROKEN: anon read the jobs table';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.feature_flags set enabled = false where key = 'employer_portal';
set role anon;
do $$ begin
  assert not exists (select 1 from public.public_jobs(200)), 'job board open with the employer portal switched off';
end $$;
reset role;
update public.feature_flags set enabled = true where key = 'employer_portal';

-- Clean up, so later test files start from the same place.
delete from public.user_jobs where job_id in (select id from public.jobs where source = 'employer_posted');
delete from public.jobs where source = 'employer_posted';
delete from public.organizations where id in ('a0000000-0000-0000-0000-00000000000a', 'b0000000-0000-0000-0000-00000000000b', 'd0000000-0000-0000-0000-00000000000d');
delete from auth.users where id in ('e1000000-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000003',
                                    'c1000000-0000-0000-0000-0000000000c1', 'c2000000-0000-0000-0000-0000000000c2');
\echo ALL_EMPLOYER_TESTS_PASSED
