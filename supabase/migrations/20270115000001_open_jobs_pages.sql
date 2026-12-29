-- Open jobs, 50 at a time, and how many are live.
--
-- The app's Open jobs tab showed the newest 100 jobs only (the website's cached feed). Now it shows
-- 50, and "Load more" shows 50 more: the first 100 from the feed, the rest from the database, a
-- page after the last job shown. And it says how many jobs are live, the feed carrying the count
-- (the website asks for it at most every 5 minutes, so the database still isn't asked per person).
--
-- public_jobs: newest first as before, then by id, so jobs posted in the same instant always come
-- in the same order and a page can start exactly after the last job of the one before.
create or replace function public.public_jobs(max_jobs int default 500, with_description boolean default false)
returns table (
  id uuid, title text, company_name text, location text, work_mode public.work_mode, employment_type text,
  required_skills text[], preferred_skills text[], experience_min numeric, experience_max numeric, education text,
  salary_min numeric, salary_max numeric, salary_currency char(3), salary_period text,
  apply_url text, deadline date, created_at timestamptz, company_domain citext, description_text text,
  found_by_naukriswitch boolean
)
language sql stable security definer set search_path = public as $$
  select j.id, j.title, j.company_name, j.location, j.work_mode, j.employment_type,
         j.required_skills, j.preferred_skills, j.experience_min, j.experience_max, j.education,
         j.salary_min, j.salary_max, j.salary_currency, j.salary_period,
         j.apply_url, j.deadline, j.created_at,
         case when j.found_by_naukriswitch then null else o.website_domain end,
         case when with_description then j.description_text end,
         j.found_by_naukriswitch
    from public.jobs j
    join public.organizations o on o.id = j.organization_id
   where j.source = 'employer_posted' and j.status = 'active' and j.is_public
     and public.is_feature_enabled('employer_portal')
   order by j.created_at desc, j.id desc
   limit least(greatest(coalesce(max_jobs, 500), 1), 1000)
$$;
revoke all on function public.public_jobs(int, boolean) from public;
grant execute on function public.public_jobs(int, boolean) to anon, authenticated;

-- The live jobs after one (`after_created`, `after_id`: the last job shown), in public_jobs' order,
-- with their posts (Job Fit reads them). At most 100 a call.
create or replace function public.public_jobs_after(after_created timestamptz, after_id uuid, max_jobs int default 50)
returns table (
  id uuid, title text, company_name text, location text, work_mode public.work_mode, employment_type text,
  required_skills text[], preferred_skills text[], experience_min numeric, experience_max numeric, education text,
  salary_min numeric, salary_max numeric, salary_currency char(3), salary_period text,
  apply_url text, deadline date, created_at timestamptz, company_domain citext, description_text text,
  found_by_naukriswitch boolean
)
language sql stable security definer set search_path = public as $$
  select j.id, j.title, j.company_name, j.location, j.work_mode, j.employment_type,
         j.required_skills, j.preferred_skills, j.experience_min, j.experience_max, j.education,
         j.salary_min, j.salary_max, j.salary_currency, j.salary_period,
         j.apply_url, j.deadline, j.created_at,
         case when j.found_by_naukriswitch then null else o.website_domain end,
         j.description_text,
         j.found_by_naukriswitch
    from public.jobs j
    join public.organizations o on o.id = j.organization_id
   where j.source = 'employer_posted' and j.status = 'active' and j.is_public
     and public.is_feature_enabled('employer_portal')
     and (j.created_at, j.id) < (after_created, after_id)
   order by j.created_at desc, j.id desc
   limit least(greatest(coalesce(max_jobs, 50), 1), 100)
$$;
revoke all on function public.public_jobs_after(timestamptz, uuid, int) from public;
grant execute on function public.public_jobs_after(timestamptz, uuid, int) to anon, authenticated;

-- How many jobs are live: every job public_jobs would list, however many.
create or replace function public.public_jobs_count()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int
    from public.jobs j
    join public.organizations o on o.id = j.organization_id
   where j.source = 'employer_posted' and j.status = 'active' and j.is_public
     and public.is_feature_enabled('employer_portal')
$$;
revoke all on function public.public_jobs_count() from public;
grant execute on function public.public_jobs_count() to anon, authenticated;
