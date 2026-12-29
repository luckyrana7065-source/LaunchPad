-- Open jobs, 50 at a time, and how many are live (migration 20270115000001): public_jobs in a fixed
-- order, public_jobs_after (the next page after a job) and public_jobs_count. Run after the
-- migrations; changes nothing (a transaction that is rolled back).
\set ON_ERROR_STOP 1
begin;
update public.feature_flags set enabled = true where key = 'employer_portal';
-- Only this test's jobs are live.
update public.jobs set status = 'closed' where source = 'employer_posted' and status = 'active';

insert into public.organizations (id, name, website_domain, verified_at, verification_method) values
  ('e1000000-0000-4000-8000-0000000000a1', 'Acme Hiring', 'acme-pages.example', now(), 'email_otp');

-- 130 live jobs: one a minute, and 3 posted in the same instant (ties: their ids decide); plus a
-- closed one, a private one and a job that isn't an employer's, none of which count.
insert into public.jobs (id, source, status, is_public, organization_id, title, company_name, apply_url, created_at)
select ('e1000000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid, 'employer_posted', 'active', true,
       'e1000000-0000-4000-8000-0000000000a1', 'Job ' || g, 'Acme', 'https://acme-pages.example/jobs/' || g,
       case when g between 60 and 62 then timestamptz '2027-01-10 12:00' - interval '60 minutes'
            else timestamptz '2027-01-10 12:00' - make_interval(mins => g) end
  from generate_series(1, 130) g;
insert into public.jobs (id, source, status, is_public, organization_id, title, company_name, apply_url, created_at) values
  ('e1000000-0000-4000-8000-0000000f0001', 'employer_posted', 'closed', true, 'e1000000-0000-4000-8000-0000000000a1', 'Closed', 'Acme', 'https://acme-pages.example/c', '2027-01-10 11:30'),
  ('e1000000-0000-4000-8000-0000000f0002', 'employer_posted', 'active', false, 'e1000000-0000-4000-8000-0000000000a1', 'Private', 'Acme', 'https://acme-pages.example/p', '2027-01-10 11:30');

set role anon;
do $$
declare
  all_ids uuid[] := array(select id from public.public_jobs(1000));
  paged uuid[] := '{}';
  page uuid[];
  last record;
  calls int := 0;
begin
  assert public.public_jobs_count() = 130, format('counted %s live jobs, not 130', public.public_jobs_count());
  assert cardinality(all_ids) = 130, 'public_jobs lists a closed or private job, or misses one';
  -- Ties on the date come by id, newest id first, every time.
  assert all_ids[60:62] = array['e1000000-0000-4000-8000-00000000003e', 'e1000000-0000-4000-8000-00000000003d', 'e1000000-0000-4000-8000-00000000003c']::uuid[],
    'jobs posted in the same instant are not in id order';

  -- The app's way: the feed's first 100, then pages of 50 after the last job shown.
  paged := array(select id from public.public_jobs(100));
  loop
    select created_at, id into last from public.public_jobs(1000) where id = paged[cardinality(paged)];
    page := array(select id from public.public_jobs_after(last.created_at, last.id, 50));
    calls := calls + 1;
    exit when cardinality(page) = 0 or calls > 10;
    paged := paged || page;
  end loop;
  assert paged = all_ids, 'paging after the feed missed, repeated or reordered a job';
  assert calls = 2, format('%s pages after the feed for 30 jobs (one of 30, then an empty one)', calls);

  -- A page that ends inside a tie carries on inside it.
  select created_at, id into last from public.public_jobs(1000) where id = all_ids[61];
  assert array(select id from public.public_jobs_after(last.created_at, last.id, 3)) = all_ids[62:64], 'a page after a tied job skipped or repeated one';

  -- Its posts come with it (Job Fit reads them), at most 100 a call.
  assert (select count(*) from public.public_jobs_after('2027-01-11', 'ffffffff-ffff-4fff-8fff-ffffffffffff', 1000)) = 100, 'more than 100 jobs in one page';
  assert (select count(*) from public.public_jobs_after('2027-01-11', 'ffffffff-ffff-4fff-8fff-ffffffffffff', 0)) = 1, 'a page of none or fewer';
end $$;
reset role;

-- With the employer portal switched off, nothing is live.
update public.feature_flags set enabled = false where key = 'employer_portal';
set role authenticated;
do $$ begin
  assert public.public_jobs_count() = 0, 'jobs counted with the employer portal off';
  assert not exists (select 1 from public.public_jobs_after('2027-01-11', 'ffffffff-ffff-4fff-8fff-ffffffffffff', 50)), 'a page with the employer portal off';
end $$;
reset role;

rollback;
select 'ALL_OPEN_JOBS_PAGES_TESTS_PASSED';
