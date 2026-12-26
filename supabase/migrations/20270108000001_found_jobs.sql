-- Jobs found by NaukriSwitch (owner, 2026-12-25).
--
-- NaukriSwitch's own account (the verified company at naukriswitch.com) adds openings it found on
-- other companies' careers sites. Those jobs show under the real company's name, marked "Found by
-- NaukriSwitch", and never as posted by a verified company. Apply still opens the company's own page.

-- The company accounts whose jobs are found, not posted by the company itself. Set by hand.
alter table public.organizations add column finds_jobs boolean not null default false;
update public.organizations set finds_jobs = true where website_domain = 'naukriswitch.com';

-- Set by the employer-jobs function from its company's finds_jobs.
alter table public.jobs add column found_by_naukriswitch boolean not null default false;

-- Jobs already added carry the account's own name ("Naukri Switch"). Name the company from the
-- job's link instead (careers.epam.com → Epam, www.google.com → Google, atoz.amazon → Amazon). New
-- jobs take the name the posting itself gives.
create function pg_temp.company_from_url(url text) returns text language plpgsql immutable as $$
declare
  labels text[] := string_to_array(lower(substring(url from '^https://([^/:?#]+)')), '.');
  n int := coalesce(array_length(labels, 1), 0);
  ending int := n;  -- the first label of the ending: .com, .in, .co.in
  name text;
begin
  if n < 2 then return null; end if;
  if n >= 3 and labels[n - 1] in ('co', 'com', 'org', 'net', 'ac', 'gov', 'edu') then ending := n - 1; end if;
  select l into name from unnest(labels[1:ending - 1]) with ordinality as t (l, i)
   where l not in ('www', 'careers', 'career', 'jobs', 'job', 'apply', 'hiring', 'talent', 'join', 'work', 'recruit', 'recruiting', 'atoz')
   order by i desc limit 1;
  -- A company with its own ending (atoz.amazon): the ending is its name.
  name := coalesce(name, labels[n]);
  return case when char_length(name) <= 3 then upper(name) else initcap(replace(name, '-', ' ')) end;
end $$;

update public.jobs j
   set found_by_naukriswitch = true,
       company_name = coalesce(pg_temp.company_from_url(j.apply_url), j.company_name)
  from public.organizations o
 where o.id = j.organization_id and o.finds_jobs and j.source = 'employer_posted';

-- The job board and the app's feed say which jobs were found, and give a found job no company
-- domain: naukriswitch.com isn't the company's site.
drop function public.public_jobs(int, boolean);
create function public.public_jobs(max_jobs int default 500, with_description boolean default false)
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
   order by j.created_at desc
   limit least(greatest(coalesce(max_jobs, 500), 1), 1000)
$$;
revoke all on function public.public_jobs(int, boolean) from public;
grant execute on function public.public_jobs(int, boolean) to anon, authenticated;

drop function public.public_job(uuid);
create function public.public_job(job uuid)
returns table (
  id uuid, title text, company_name text, location text, work_mode public.work_mode, employment_type text,
  required_skills text[], preferred_skills text[], experience_min numeric, experience_max numeric, education text,
  salary_min numeric, salary_max numeric, salary_currency char(3), salary_period text, description_text text,
  apply_url text, deadline date, created_at timestamptz, company_domain citext, found_by_naukriswitch boolean
)
language sql stable security definer set search_path = public as $$
  select j.id, j.title, j.company_name, j.location, j.work_mode, j.employment_type,
         j.required_skills, j.preferred_skills, j.experience_min, j.experience_max, j.education,
         j.salary_min, j.salary_max, j.salary_currency, j.salary_period, j.description_text,
         j.apply_url, j.deadline, j.created_at,
         case when j.found_by_naukriswitch then null else o.website_domain end,
         j.found_by_naukriswitch
    from public.jobs j
    join public.organizations o on o.id = j.organization_id
   where j.id = job and j.source = 'employer_posted' and j.status = 'active' and j.is_public
     and public.is_feature_enabled('employer_portal')
$$;
revoke all on function public.public_job(uuid) from public;
grant execute on function public.public_job(uuid) to anon, authenticated;
