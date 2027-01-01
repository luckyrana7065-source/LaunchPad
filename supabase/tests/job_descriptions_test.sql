-- Job descriptions put right (20270120000001_job_descriptions.sql). On 2027-01-01 a job found on
-- InMobi's board showed "placeholder" as its description: the reading model had skipped copying the
-- long post. A found job takes its post from the board text its link was read from; any other job
-- whose description only stands in for one has none; every other description stays as it is. Run after
-- the migrations, inside a transaction that is rolled back.
\set ON_ERROR_STOP 1
begin;

create temp table post as select
  'InMobi (Corporate)' || E'\n' || 'InMobi Group is a global technology company shaping the future of agentic commerce and advertising.'
  || E'\n' || 'What you will do' || E'\n' || '• Own the roadmap for the ad supply platform and work with engineering on APIs and integrations.' as body;

do $$
declare
  ns uuid := (select id from public.organizations where finds_jobs);
  inmobi uuid := (select id from public.job_sources where board = 'greenhouse' and board_token = 'inmobi');
  body text := (select body from post);
  head text := 'Job title: Product Manager- Ad Supply Platform' || E'\n' || 'Company: InMobi' || E'\n' || 'Location: Bengaluru';
begin
  assert ns is not null and inmobi is not null, 'the house account or InMobi''s board is missing';
  insert into public.jobs (id, source, status, is_public, organization_id, title, company_name, found_by_naukriswitch, description_text) values
    -- Found on a board, saved with the model's stand-in (the bug), and one saved before with a summary.
    ('0d000000-0000-4000-8000-0000000000a1', 'employer_posted', 'active', true, ns, 'Product Manager- Ad Supply Platform', 'InMobi', true, 'placeholder'),
    ('0d000000-0000-4000-8000-0000000000a2', 'employer_posted', 'closed', true, ns, 'Supply Manager', 'InMobi', true, 'A supply role.'),
    -- Found, but its link was added by hand (no board text): left as it is.
    ('0d000000-0000-4000-8000-0000000000a3', 'employer_posted', 'active', true, ns, 'Data Analyst', 'Epam', true, 'Analyse data for clients across India, using SQL and Power BI every day.'),
    -- An employer's own job with a real description: left as it is.
    ('0d000000-0000-4000-8000-0000000000a4', 'employer_posted', 'active', true, ns, 'QA Engineer', 'Aspirole', false, 'Test the app on phones. Write test plans.'),
    -- Read from screenshots: nothing to take instead, so stand-ins go and real text stays.
    ('0d000000-0000-4000-8000-0000000000a5', 'user_screenshot', 'active', false, null, 'Sales Executive', 'Acme', false, '  [Job description]  '),
    ('0d000000-0000-4000-8000-0000000000a6', 'user_screenshot', 'active', false, null, 'Sales Executive', 'Acme', false, 'N/A'),
    ('0d000000-0000-4000-8000-0000000000a7', 'user_screenshot', 'active', false, null, 'Sales Executive', 'Acme', false, '…'),
    ('0d000000-0000-4000-8000-0000000000a8', 'user_screenshot', 'active', false, null, 'Sales Executive', 'Acme', false, 'Lorem ipsum dolor sit amet'),
    ('0d000000-0000-4000-8000-0000000000a9', 'user_screenshot', 'active', false, null, 'Sales Executive', 'Acme', false, 'Sell our placeholder-free plans to shops in Pune. No description of targets yet.'),
    ('0d000000-0000-4000-8000-0000000000b1', 'user_screenshot', 'active', false, null, 'Sales Executive', 'Acme', false, null);
  insert into public.employer_job_links (org_id, url, pasted_text, source_id, company_name, status, job_id) values
    (ns, 'https://job-boards.greenhouse.io/inmobi/jobs/8410724', head || E'\n\n' || body, inmobi, 'InMobi', 'done', '0d000000-0000-4000-8000-0000000000a1'),
    (ns, 'https://job-boards.greenhouse.io/inmobi/jobs/8393233', head || E'\n\n' || body || E'\n' || 'Based in Tokyo.', inmobi, 'InMobi', 'done', '0d000000-0000-4000-8000-0000000000a2'),
    (ns, 'https://careers.epam.example/job/1', 'Pasted by hand.', null, null, 'done', '0d000000-0000-4000-8000-0000000000a3');
end $$;

\ir ../migrations/20270120000001_job_descriptions.sql

do $$
declare
  body text := (select body from post);
  d text;
begin
  select description_text into d from public.jobs where id = '0d000000-0000-4000-8000-0000000000a1';
  assert d = body, format('BROKEN: the InMobi job still shows %L', left(d, 40));
  assert (select description_text from public.jobs where id = '0d000000-0000-4000-8000-0000000000a2') = body || E'\n' || 'Based in Tokyo.', 'BROKEN: a found job kept the model''s copy';
  assert (select description_text from public.jobs where id = '0d000000-0000-4000-8000-0000000000a3') like 'Analyse data%', 'BROKEN: a job with no board text changed';
  assert (select description_text from public.jobs where id = '0d000000-0000-4000-8000-0000000000a4') = 'Test the app on phones. Write test plans.', 'BROKEN: an employer''s own description changed';
  assert (select count(*) from public.jobs where id in ('0d000000-0000-4000-8000-0000000000a5', '0d000000-0000-4000-8000-0000000000a6', '0d000000-0000-4000-8000-0000000000a7', '0d000000-0000-4000-8000-0000000000a8') and description_text is null) = 4,
    'BROKEN: a stand-in description was kept';
  assert (select description_text from public.jobs where id = '0d000000-0000-4000-8000-0000000000a9') like 'Sell our placeholder-free plans%', 'BROKEN: a real description that says "placeholder" was dropped';
  assert (select description_text from public.jobs where id = '0d000000-0000-4000-8000-0000000000b1') is null, 'BROKEN: a job with no description got one';
  -- The board's text is read the way the app reads it: the post, without the reader's labelled lines.
  assert d not like 'Job title:%' and d like 'InMobi (Corporate)%', 'BROKEN: the labelled lines were kept';
  -- Nothing anyone can see still says "placeholder".
  assert not exists (select 1 from public.public_jobs(500, true) where description_text ~* '^\W*placeholder\W*$'), 'BROKEN: a public job still shows placeholder';
end $$;

-- Running it again changes nothing.
-- (An update writes a new row version, with a new ctid, even inside this transaction.)
create temp table after_first as select id, ctid as row_at from public.jobs where id::text like '0d000000-%';
\ir ../migrations/20270120000001_job_descriptions.sql
do $$ begin
  assert not exists (
    select 1 from public.jobs j join after_first a using (id)
     where j.ctid <> a.row_at), 'BROKEN: a second run changed a job';
end $$;

rollback;
