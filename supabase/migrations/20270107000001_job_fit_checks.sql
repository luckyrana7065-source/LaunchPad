-- ---------------------------------------------------------------------------
-- Job Fit checks (owner, 2026-12-25). Open jobs show no score until the person taps
-- "Check your Job Fit". Each check takes one unit of the same daily quota as scanning a job
-- (`job_screenshot`: free 3 a day, Pro 50), so the free plan has 3 Job Fit checks a day,
-- scans included. A job's fit, once paid for (scanned or checked), is the person's: re-checking
-- it after a new résumé or a formula change is free. Only Edge Functions (service role) unlock.
-- ---------------------------------------------------------------------------

-- When this person unlocked this job's fit; null = not yet (an open job saved or applied to
-- without a check). Clients can't write it: user_jobs update grants list only tracker columns.
alter table public.user_jobs add column if not exists fit_unlocked_at timestamptz;

-- Everything already on a list was scanned, or scored before checks existed: keep it unlocked.
update public.user_jobs uj
   set fit_unlocked_at = uj.created_at
 where uj.fit_unlocked_at is null
   and (uj.fit_score is not null
        or exists (select 1 from public.jobs j where j.id = uj.job_id and j.source <> 'employer_posted'));

-- Takes one check for this person and job, at most once per job, in one step (a double tap can't
-- spend two). `link_open`: put a live public job on their list first.
--   'already'   unlocked before: no check taken
--   'unlocked'  a check was taken now
--   'quota'     no checks left today
--   'not_found' not on their list, and not a live public job to put there
create or replace function public.unlock_job_fit(uid uuid, job uuid, link_open boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare
  unlocked timestamptz;
  linked boolean;
begin
  select true, uj.fit_unlocked_at into linked, unlocked
    from public.user_jobs uj where uj.user_id = uid and uj.job_id = job
     for update;
  if linked and unlocked is not null then
    return 'already';
  end if;
  if not coalesce(linked, false) then
    if not link_open or not exists (
      select 1 from public.jobs j where j.id = job and j.is_public and j.status = 'active' and j.source = 'employer_posted'
    ) then
      return 'not_found';
    end if;
  end if;
  if not public.consume_ai_quota(uid, 'job_screenshot') then
    return 'quota';
  end if;
  insert into public.user_jobs (user_id, job_id, fit_unlocked_at) values (uid, job, now())
  on conflict (user_id, job_id) do update set fit_unlocked_at = coalesce(public.user_jobs.fit_unlocked_at, now());
  return 'unlocked';
end $$;
revoke all on function public.unlock_job_fit(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.unlock_job_fit(uuid, uuid, boolean) to service_role;

-- What the app shows next to "Check your Job Fit": checks used and allowed today (India time),
-- for the signed-in person. Scans count too.
create or replace function public.my_fit_checks()
returns table (used int, daily_limit int)
language sql stable security definer set search_path = public as $$
  select coalesce((select u.count from public.ai_usage u
                    where u.user_id = auth.uid() and u.feature = 'job_screenshot'
                      and u.used_on = (now() at time zone 'Asia/Kolkata')::date), 0),
         (select l.daily_limit from public.ai_quota_limits l
           where l.feature = 'job_screenshot' and l.tier = case when public.is_pro(auth.uid()) then 'pro' else 'free' end)
   where auth.uid() is not null
$$;
revoke all on function public.my_fit_checks() from public, anon;
grant execute on function public.my_fit_checks() to authenticated;
