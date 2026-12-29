-- The list of companies whose job boards are read (20270113000002_seed_job_sources.sql, made by
-- npm run job-boards; docs/job-boards.md): within the owner's numbers, numbered in order, every
-- company read from the start, and safe to run again. Run after the migrations (run.sh applies the
-- seed twice). Each block raises an exception if a rule is broken.
\set ON_ERROR_STOP 1

do $$
declare
  worldwide int;
  india int;
begin
  select count(*) filter (where list_name = 'top_global'), count(*) filter (where list_name = 'top_india')
    into worldwide, india from public.job_sources;
  -- The owner's numbers: the top 500 worldwide and the top 300 in India that publish a feed.
  assert worldwide between 1 and 500, format('%s companies worldwide', worldwide);
  assert india between 1 and 300, format('%s companies in India', india);
  -- Numbered 1, 2, 3… in each list, with no gap and no repeat.
  assert not exists (
    select 1 from (select rank, row_number() over (partition by list_name order by rank) as n from public.job_sources) r where r.rank <> r.n
  ), 'a list is not numbered 1, 2, 3…';
  -- Each company once.
  assert not exists (select 1 from public.job_sources group by lower(company_name) having count(*) > 1), 'a company is listed twice';
  -- Every company is read from the first hour: switched on, never tried, nothing failed.
  assert not exists (select 1 from public.job_sources where not enabled or tried_at is not null or read_at is not null or failures <> 0),
    'a company starts switched off or already read';
  assert public.job_sources_due() = worldwide + india, 'not every company is due';
end $$;

-- A few boards checked by hand against the boards on the day the list was made.
do $$ begin
  assert exists (select 1 from public.job_sources where company_name = 'Stripe' and board = 'greenhouse' and board_token = 'stripe' and list_name = 'top_global'), 'Stripe missing';
  assert exists (select 1 from public.job_sources where company_name = 'OpenAI' and board = 'ashby' and board_token = 'openai'), 'OpenAI missing';
  assert exists (select 1 from public.job_sources where company_name = 'CRED' and board = 'lever' and board_token = 'cred' and list_name = 'top_india'), 'CRED missing';
  assert exists (select 1 from public.job_sources where company_name = 'Swiggy' and board = 'smartrecruiters' and list_name = 'top_india'), 'Swiggy missing';
  -- Look-alikes found on the boards and left out: SmartRecruiters' "Apple2", Greenhouse's "Air".
  assert not exists (select 1 from public.job_sources where company_name in ('Apple', 'Air India', 'Pine Labs', 'Titan')), 'a look-alike board is listed';
end $$;

-- Running the seed again keeps what has been read, and puts each company's name and place back as
-- the list has them.
update public.job_sources
   set read_at = now(), tried_at = now(), failures = 2, jobs_in_feed = 9, rank = 9999, company_name = 'Renamed'
 where board = 'greenhouse' and board_token = 'stripe';
\ir ../migrations/20270113000002_seed_job_sources.sql
do $$ begin
  assert (select company_name = 'Stripe' and rank < 9999 and read_at is not null and failures = 2 and jobs_in_feed = 9
            from public.job_sources where board = 'greenhouse' and board_token = 'stripe'),
    'running the seed again lost what was read, or kept the wrong name or place';
  assert (select count(*) from public.job_sources where board = 'greenhouse' and board_token = 'stripe') = 1, 'Stripe listed twice';
end $$;
update public.job_sources set read_at = null, tried_at = null, failures = 0, jobs_in_feed = null
 where board = 'greenhouse' and board_token = 'stripe';

select 'ALL_JOB_SOURCES_SEED_TESTS_PASSED';
