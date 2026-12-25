-- Employer job links (docs/employer-portal.md).
--
-- Employers sign in on the website (naukriswitch.com/employer), verify their company, and add
-- links to their job postings. The employer-jobs Edge Function reads each link (the posting's
-- own structured data, else the AI job reader) and makes a public job from it. New jobs wait for
-- an admin's approval unless the company is trusted. Live jobs show on every candidate's Jobs
-- page with their Job Fit; Apply opens the original link.
--
-- Employers only post jobs here. They see nothing about candidates: the consent work for that
-- (ROADMAP Phase 6) is still to come.

update public.feature_flags set enabled = true, updated_at = now() where key = 'employer_portal';

-- ---------------------------------------------------------------------------
-- Admins: review employer jobs and companies. Added by hand in the SQL editor:
--   insert into public.admins (user_id) select id from auth.users where email = 'you@naukriswitch.com';
-- ---------------------------------------------------------------------------
create table public.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- No policies: nobody reads the list from outside; is_admin() answers for the caller only.
revoke all on public.admins from anon, authenticated;
grant select, insert, delete on public.admins to service_role;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- Admins read every company and every employer job (to review them).
create policy "organizations: admins read" on public.organizations for select to authenticated
  using ((select public.is_admin()));
create policy "jobs: admins read employer jobs" on public.jobs for select to authenticated
  using (source = 'employer_posted' and (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- The links. One row per link per company; reading it makes (or updates) one job.
-- ---------------------------------------------------------------------------
create type public.job_link_status as enum ('waiting', 'processing', 'done', 'failed');

create table public.employer_job_links (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.organizations (id) on delete cascade,
  url          text not null check (url ~ '^https://[^\s/]+' and char_length(url) <= 2000),
  -- The posting's text, for a page that can't be read (LinkedIn, Naukri and Indeed block robots).
  pasted_text  text check (char_length(pasted_text) between 1 and 20000),
  status       public.job_link_status not null default 'waiting',
  error        text check (error in ('unreachable', 'blocked', 'not_a_job_posting', 'expired', 'too_large', 'ai_unavailable', 'internal_error')),
  job_id       uuid references public.jobs (id) on delete set null,
  attempts     smallint not null default 0,
  submitted_by uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  processed_at timestamptz,
  -- When the link was last checked to still be open (live jobs are checked once a day).
  checked_at   timestamptz,
  unique (org_id, url)
);

create index employer_job_links_queue_idx on public.employer_job_links (created_at) where status in ('waiting', 'processing');
create index employer_job_links_org_idx on public.employer_job_links (org_id, created_at desc);
create index employer_job_links_job_idx on public.employer_job_links (job_id) where job_id is not null;
create index employer_job_links_submitted_by_idx on public.employer_job_links (submitted_by) where submitted_by is not null;
create index employer_job_links_check_idx on public.employer_job_links (checked_at nulls first) where status = 'done';

create trigger employer_job_links_touch before update on public.employer_job_links
  for each row execute function public.touch_updated_at();

alter table public.employer_job_links enable row level security;
create policy "job links: own company or admin" on public.employer_job_links for select to authenticated using (
  ((select public.is_feature_enabled('employer_portal')) and public.is_org_member(org_id)) or (select public.is_admin())
);
-- Every change goes through the functions below or the Edge Function (service role).
revoke all on public.employer_job_links from anon, authenticated;
grant select on public.employer_job_links to authenticated;
grant select, insert, update, delete on public.employer_job_links to service_role;

-- Candidates' Jobs page: live employer jobs, newest first.
create index jobs_employer_live_idx on public.jobs (created_at desc)
  where source = 'employer_posted' and is_public and status = 'active';
create index jobs_employer_review_idx on public.jobs (created_at)
  where source = 'employer_posted' and status = 'pending_review';

-- The caller's role in a company with the portal on, or null.
create or replace function public.employer_role(org uuid)
returns public.org_role language sql stable security definer set search_path = public as $$
  select m.role from public.org_members m join public.organizations o on o.id = m.org_id
   where m.org_id = org and m.user_id = auth.uid() and o.verified_at is not null
     and public.is_feature_enabled('employer_portal');
$$;
revoke all on function public.employer_role(uuid) from public, anon;
grant execute on function public.employer_role(uuid) to authenticated;

-- Links a company may add in a day: enough for a big hiring push, not for spam.
create or replace function public.job_links_per_day() returns int language sql immutable as $$ select 50 $$;

-- Adds a link (or a posting's text for it). Adding a link the company already has: a failed one
-- is tried again with the new text; any other is left as it is. Returns the link's id.
create or replace function public.add_job_link(org uuid, link text, posting_text text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  clean text := regexp_replace(btrim(coalesce(link, '')), '#.*$', '');
  body  text := nullif(btrim(coalesce(posting_text, '')), '');
  existing public.employer_job_links;
  added    int;
  new_id   uuid;
begin
  if public.employer_role(org) is null then
    raise exception 'not_a_member' using errcode = 'insufficient_privilege';
  end if;
  if clean !~ '^https://[^\s/]+\.[^\s/]+' or clean ~ '\s' or char_length(clean) > 2000 then
    raise exception 'invalid_link' using errcode = 'invalid_parameter_value';
  end if;
  if char_length(body) > 20000 then
    raise exception 'text_too_long' using errcode = 'invalid_parameter_value';
  end if;

  select * into existing from public.employer_job_links l where l.org_id = org and l.url = clean for update;
  if existing.id is not null then
    if existing.status = 'failed' then
      update public.employer_job_links
         set status = 'waiting', error = null, attempts = 0, pasted_text = coalesce(body, pasted_text)
       where employer_job_links.id = existing.id;
    end if;
    return existing.id;
  end if;

  -- Counted under a lock on the company, so links sent together can't pass the limit.
  perform 1 from public.organizations o where o.id = org for update;
  select count(*) into added from public.employer_job_links l
   where l.org_id = org and l.created_at > now() - interval '1 day';
  if added >= public.job_links_per_day() then
    raise exception 'rate_limited' using errcode = 'program_limit_exceeded';
  end if;

  insert into public.employer_job_links (org_id, url, pasted_text, submitted_by)
  values (org, clean, body, auth.uid())
  returning employer_job_links.id into new_id;
  return new_id;
end;
$$;
revoke all on function public.add_job_link(uuid, text, text) from public, anon;
grant execute on function public.add_job_link(uuid, text, text) to authenticated;

-- Gives a link that couldn't be read the posting's text, and tries it again.
create or replace function public.retry_job_link(link uuid, posting_text text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  l public.employer_job_links;
  body text := nullif(btrim(coalesce(posting_text, '')), '');
begin
  select * into l from public.employer_job_links where id = link for update;
  if l.id is null or public.employer_role(l.org_id) is null then
    raise exception 'not_found' using errcode = 'no_data_found';
  end if;
  if char_length(body) > 20000 then
    raise exception 'text_too_long' using errcode = 'invalid_parameter_value';
  end if;
  if l.status = 'processing' then return; end if;
  update public.employer_job_links
     set status = 'waiting', error = null, attempts = 0, pasted_text = coalesce(body, pasted_text)
   where id = link;
end;
$$;
revoke all on function public.retry_job_link(uuid, text) from public, anon;
grant execute on function public.retry_job_link(uuid, text) to authenticated;

-- The position is filled: the job leaves candidates' lists (people who saved it still see it, closed).
-- Removing the link also removes a job that was never approved.
create or replace function public.close_job_link(link uuid, remove boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare l public.employer_job_links;
begin
  select * into l from public.employer_job_links where id = link for update;
  if l.id is null or public.employer_role(l.org_id) is null then
    raise exception 'not_found' using errcode = 'no_data_found';
  end if;
  update public.jobs set status = case when remove then 'removed'::public.job_status else 'closed'::public.job_status end
   where id = l.job_id and status in ('active', 'pending_review');
  if remove then
    delete from public.employer_job_links where id = link;
  end if;
end;
$$;
revoke all on function public.close_job_link(uuid, boolean) from public, anon;
grant execute on function public.close_job_link(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin review.
-- ---------------------------------------------------------------------------
create or replace function public.review_employer_job(job uuid, approve boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = 'insufficient_privilege';
  end if;
  update public.jobs set status = case when approve then 'active'::public.job_status else 'removed'::public.job_status end
   where id = job and source = 'employer_posted' and status = 'pending_review';
  if not found then
    raise exception 'not_pending' using errcode = 'no_data_found';
  end if;
end;
$$;
revoke all on function public.review_employer_job(uuid, boolean) from public, anon;
grant execute on function public.review_employer_job(uuid, boolean) to authenticated;

-- A trusted company's jobs go live without review (its jobs waiting now go live too).
create or replace function public.set_company_trusted(org uuid, trusted boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = 'insufficient_privilege';
  end if;
  update public.organizations set jobs_need_review = not trusted where id = org;
  if trusted then
    update public.jobs set status = 'active' where organization_id = org and source = 'employer_posted' and status = 'pending_review';
  end if;
end;
$$;
revoke all on function public.set_company_trusted(uuid, boolean) from public, anon;
grant execute on function public.set_company_trusted(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- For the Edge Function (service role only).
-- ---------------------------------------------------------------------------
-- Takes up to `max_links` links to read, oldest first: waiting ones, and ones a stopped run left
-- "processing" for 10 minutes. Two runs at once never take the same link.
create or replace function public.claim_job_links(org uuid default null, max_links int default 10)
returns setof public.employer_job_links language sql security definer set search_path = public as $$
  update public.employer_job_links l
     set status = 'processing', attempts = l.attempts + 1, error = null
   where l.id in (
     select q.id from public.employer_job_links q
      where (q.status = 'waiting' or (q.status = 'processing' and q.updated_at < now() - interval '10 minutes'))
        and (org is null or q.org_id = org)
      order by q.created_at
      limit greatest(1, least(max_links, 50))
      for update skip locked)
  returning l.*;
$$;
revoke all on function public.claim_job_links(uuid, int) from public, anon, authenticated;
grant execute on function public.claim_job_links(uuid, int) to service_role;

-- Live links not checked for a day, to see that their page is still open.
create or replace function public.claim_job_link_checks(max_links int default 20)
returns setof public.employer_job_links language sql security definer set search_path = public as $$
  update public.employer_job_links l
     set checked_at = now()
   where l.id in (
     select q.id from public.employer_job_links q
       join public.jobs j on j.id = q.job_id
      where q.status = 'done' and j.status = 'active'
        and (q.checked_at is null or q.checked_at < now() - interval '1 day')
        and q.pasted_text is null
      order by q.checked_at nulls first
      limit greatest(1, least(max_links, 100))
      for update of q skip locked)
  returning l.*;
$$;
revoke all on function public.claim_job_link_checks(int) from public, anon, authenticated;
grant execute on function public.claim_job_link_checks(int) to service_role;

-- Employer jobs whose last day to apply has passed (India time) close by themselves.
create or replace function public.close_expired_employer_jobs()
returns int language sql security definer set search_path = public as $$
  with closed as (
    update public.jobs set status = 'closed'
     where source = 'employer_posted' and status in ('active', 'pending_review')
       and deadline < (now() at time zone 'Asia/Kolkata')::date
    returning 1)
  select count(*)::int from closed;
$$;
revoke all on function public.close_expired_employer_jobs() from public, anon, authenticated;
grant execute on function public.close_expired_employer_jobs() to service_role;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('naukriswitch-close-expired-jobs', '7 19 * * *', 'select public.close_expired_employer_jobs()');
exception when others then
  raise notice 'Closing expired employer jobs not scheduled (%). Switch on Cron under Integrations in the Supabase dashboard, then run this block again.', sqlerrm;
end $$;

-- ---------------------------------------------------------------------------
-- Candidates: save a live employer job to their list (the tracker), to apply or come back to.
-- Its Job Fit is then saved by job-rescore, as for every other job on the list.
-- ---------------------------------------------------------------------------
create or replace function public.save_public_job(job uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.jobs j where j.id = job and j.is_public and j.status = 'active') then
    raise exception 'not_found' using errcode = 'no_data_found';
  end if;
  insert into public.user_jobs (user_id, job_id) values (auth.uid(), job)
  on conflict (user_id, job_id) do nothing;
end;
$$;
revoke all on function public.save_public_job(uuid) from public, anon;
grant execute on function public.save_public_job(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- The website's job board (naukriswitch.com/jobs): live employer jobs for anyone, signed in or
-- not, so search engines can list them too. Only what the post itself says: never who added it,
-- the company's id, or anything about candidates.
-- ---------------------------------------------------------------------------
-- The website's board leaves out descriptions (each job's page has it), so the list stays small
-- enough to cache whole. The app's feed asks for them (with_description), because Job Fit reads the
-- post's text. Either way the site asks once every few minutes, however many people visit.
create or replace function public.public_jobs(max_jobs int default 500, with_description boolean default false)
returns table (
  id uuid, title text, company_name text, location text, work_mode public.work_mode, employment_type text,
  required_skills text[], preferred_skills text[], experience_min numeric, experience_max numeric, education text,
  salary_min numeric, salary_max numeric, salary_currency char(3), salary_period text,
  apply_url text, deadline date, created_at timestamptz, company_domain citext, description_text text
)
language sql stable security definer set search_path = public as $$
  select j.id, j.title, j.company_name, j.location, j.work_mode, j.employment_type,
         j.required_skills, j.preferred_skills, j.experience_min, j.experience_max, j.education,
         j.salary_min, j.salary_max, j.salary_currency, j.salary_period,
         j.apply_url, j.deadline, j.created_at, o.website_domain,
         case when with_description then j.description_text end
    from public.jobs j
    join public.organizations o on o.id = j.organization_id
   where j.source = 'employer_posted' and j.status = 'active' and j.is_public
     and public.is_feature_enabled('employer_portal')
   order by j.created_at desc
   limit least(greatest(coalesce(max_jobs, 500), 1), 1000)
$$;
revoke all on function public.public_jobs(int, boolean) from public;
grant execute on function public.public_jobs(int, boolean) to anon, authenticated;

create or replace function public.public_job(job uuid)
returns table (
  id uuid, title text, company_name text, location text, work_mode public.work_mode, employment_type text,
  required_skills text[], preferred_skills text[], experience_min numeric, experience_max numeric, education text,
  salary_min numeric, salary_max numeric, salary_currency char(3), salary_period text, description_text text,
  apply_url text, deadline date, created_at timestamptz, company_domain citext
)
language sql stable security definer set search_path = public as $$
  select j.id, j.title, j.company_name, j.location, j.work_mode, j.employment_type,
         j.required_skills, j.preferred_skills, j.experience_min, j.experience_max, j.education,
         j.salary_min, j.salary_max, j.salary_currency, j.salary_period, j.description_text,
         j.apply_url, j.deadline, j.created_at, o.website_domain
    from public.jobs j
    join public.organizations o on o.id = j.organization_id
   where j.id = job and j.source = 'employer_posted' and j.status = 'active' and j.is_public
     and public.is_feature_enabled('employer_portal')
$$;
revoke all on function public.public_job(uuid) from public;
grant execute on function public.public_job(uuid) to anon, authenticated;
