-- Jobs found by NaukriSwitch: shown under the company's own name, marked found, with no company
-- domain (naukriswitch.com isn't the company's site). Run after the migrations.
\set ON_ERROR_STOP 1

insert into public.organizations (id, name, website_domain, verified_at, verification_method, finds_jobs) values
  ('f0000000-0000-0000-0000-0000000000a1', 'Naukri Switch', 'naukriswitch.example', now(), 'email_otp', true),
  ('f0000000-0000-0000-0000-0000000000a2', 'Initech', 'initech.example', now(), 'email_otp', false);
insert into public.jobs (id, source, status, is_public, organization_id, title, company_name, apply_url, found_by_naukriswitch) values
  ('f0000000-0000-0000-0000-0000000000b1', 'employer_posted', 'active', true, 'f0000000-0000-0000-0000-0000000000a1', 'Data Analyst', 'Epam', 'https://careers.epam.com/job/1', true),
  ('f0000000-0000-0000-0000-0000000000b2', 'employer_posted', 'active', true, 'f0000000-0000-0000-0000-0000000000a2', 'QA Engineer', 'Initech', 'https://initech.example/jobs/2', false);

set role anon;
do $$ begin
  assert (select found_by_naukriswitch from public.public_job('f0000000-0000-0000-0000-0000000000b1')), 'a found job not marked found';
  assert (select company_domain from public.public_job('f0000000-0000-0000-0000-0000000000b1')) is null, 'a found job shows NaukriSwitch as its company site';
  assert (select company_name from public.public_jobs(200) where id = 'f0000000-0000-0000-0000-0000000000b1') = 'Epam', 'a found job lost its company';
  assert (select not found_by_naukriswitch from public.public_jobs(200) where id = 'f0000000-0000-0000-0000-0000000000b2'), 'a posted job marked found';
  assert (select company_domain from public.public_jobs(200) where id = 'f0000000-0000-0000-0000-0000000000b2') = 'initech.example', 'a posted job lost its company domain';
end $$;
reset role;

delete from public.jobs where id in ('f0000000-0000-0000-0000-0000000000b1', 'f0000000-0000-0000-0000-0000000000b2');
delete from public.organizations where id in ('f0000000-0000-0000-0000-0000000000a1', 'f0000000-0000-0000-0000-0000000000a2');
