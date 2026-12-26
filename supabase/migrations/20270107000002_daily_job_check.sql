-- ---------------------------------------------------------------------------
-- The daily job check (owner, 2026-12-25): every day at 05:00 India time, every live job
-- employers posted is checked on its own link. A job whose page is gone, closed or expired is
-- closed, so it leaves the app's Open jobs and the website (their caches refresh within minutes).
-- People who saved or applied to it keep it on their list, marked closed.
--
-- How: at 05:00 IST every live job becomes due. Supabase Cron then calls the employer-jobs
-- function (action "check") every minute from 05:00 to 07:29, a few calls at once while many are
-- due, until none are left; each call checks up to 40 pages. The hourly GitHub workflow checks
-- whatever is still due after that. The calls need two Vault secrets (docs/employer-portal.md):
--   project_url                 https://<project-ref>.supabase.co
--   employer_jobs_cron_secret   the same value as the EMPLOYER_JOBS_CRON_SECRET function secret
-- ---------------------------------------------------------------------------

-- The start of today's check round: the latest 05:00 India time at or before `at`.
create or replace function public.job_check_round_start(at timestamptz default now())
returns timestamptz language sql stable set search_path = public as $$
  select case when r <= at then r else r - interval '1 day' end
    from (select (((at at time zone 'Asia/Kolkata')::date + time '05:00') at time zone 'Asia/Kolkata') as r) s
$$;

-- Live jobs not checked since this round began. Links whose text the employer pasted are checked
-- too (their sites block reading, so only a page that is plainly gone closes them).
create or replace function public.job_checks_due()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.employer_job_links q
    join public.jobs j on j.id = q.job_id
   where q.status = 'done' and j.status = 'active'
     and (q.checked_at is null or q.checked_at < public.job_check_round_start())
$$;
revoke all on function public.job_checks_due() from public, anon, authenticated;
grant execute on function public.job_checks_due() to service_role;

-- Claims up to `max_links` due jobs for one check call; marks them checked at once, so calls
-- running side by side never check the same page.
create or replace function public.claim_job_link_checks(max_links int default 40)
returns setof public.employer_job_links language sql security definer set search_path = public as $$
  update public.employer_job_links l
     set checked_at = now()
   where l.id in (
     select q.id from public.employer_job_links q
       join public.jobs j on j.id = q.job_id
      where q.status = 'done' and j.status = 'active'
        and (q.checked_at is null or q.checked_at < public.job_check_round_start())
      order by q.checked_at nulls first
      limit greatest(1, least(max_links, 100))
      for update of q skip locked)
  returning l.*;
$$;
revoke all on function public.claim_job_link_checks(int) from public, anon, authenticated;
grant execute on function public.claim_job_link_checks(int) to service_role;

-- What Supabase Cron runs each minute of the check window: one call per 40 due jobs, at most 4 at
-- once (up to 160 pages a minute). Nothing due, or the Vault secrets not set: does nothing.
create or replace function public.run_job_checks()
returns int language plpgsql security definer set search_path = public as $$
declare
  due int := public.job_checks_due();
  calls int;
  base text;
  secret text;
begin
  if due = 0 then
    return 0;
  end if;
  begin
    select decrypted_secret into base from vault.decrypted_secrets where name = 'project_url';
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'employer_jobs_cron_secret';
  exception when others then
    raise notice 'Daily job check: Vault is not available (%).', sqlerrm;
    return 0;
  end;
  if base is null or secret is null then
    raise notice 'Daily job check: add the project_url and employer_jobs_cron_secret Vault secrets (docs/employer-portal.md).';
    return 0;
  end if;
  calls := least(4, ceil(due / 40.0)::int);
  for i in 1..calls loop
    perform net.http_post(
      url := rtrim(base, '/') || '/functions/v1/employer-jobs',
      body := '{"action":"check"}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
      timeout_milliseconds := 300000
    );
  end loop;
  return calls;
end $$;
revoke all on function public.run_job_checks() from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
  -- 05:00-05:29 IST, then 05:30-07:29 IST (Cron runs in UTC).
  perform cron.schedule('naukriswitch-job-check-a', '30-59 23 * * *', 'select public.run_job_checks()');
  perform cron.schedule('naukriswitch-job-check-b', '* 0-1 * * *', 'select public.run_job_checks()');
exception when others then
  raise notice 'Daily job check not scheduled (%). Switch on Cron and pg_net under Integrations in the Supabase dashboard, then run this block again.', sqlerrm;
end $$;
