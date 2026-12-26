-- ---------------------------------------------------------------------------
-- Product insights for NaukriSwitch admins (owner, 2026-12-26): naukriswitch.com/admin
--
-- 1. usage_days: which days a person opened the app and a few actions the other tables don't show,
--    counted per day. Only while "Share usage stats" is on, and only after agreeing to the notice.
-- 2. admin_insights(): the dashboard's numbers. Totals only: no names, emails or ids leave it.
-- Days are India time, like every other daily count.
-- ---------------------------------------------------------------------------

create table if not exists public.usage_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default (now() at time zone 'Asia/Kolkata')::date,
  event   text not null check (event ~ '^[a-z_]{3,40}$'),
  count   integer not null default 1 check (count between 1 and 10000),
  primary key (user_id, day, event)
);
create index if not exists usage_days_day_idx on public.usage_days (day);
comment on table public.usage_days is
  'Usage stats: how often a person did each thing on each day. No content. Kept 13 months. Off when the person switches usage stats off.';

alter table public.usage_days enable row level security;
drop policy if exists "usage_days: read own" on public.usage_days;
create policy "usage_days: read own" on public.usage_days for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.usage_days from anon, authenticated;
grant select on public.usage_days to authenticated;
grant select, insert, update, delete on public.usage_days to service_role;

-- What the app may count. Keep in step with USAGE_EVENTS in src/lib/observability/usage.ts (a test checks).
create or replace function public.usage_event_names()
returns text[] language sql immutable as $$
  select array['app_opened', 'career_updated', 'resume_exported', 'job_scan_failed',
               'fit_check_failed', 'apply_page_opened', 'tracker_used']
$$;
revoke all on function public.usage_event_names() from public, anon, authenticated;
grant execute on function public.usage_event_names() to service_role;

-- The app's counts since it last sent them, e.g. {"app_opened": 1, "resume_exported": 2}, added to
-- today's. Unknown names and odd numbers are ignored; nothing is kept before the notice is agreed to.
create or replace function public.record_usage(events jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if events is null or jsonb_typeof(events) <> 'object'
     or not exists (select 1 from public.policy_acceptances a
                     where a.user_id = uid and a.policy_version = public.current_policy_version()) then
    return;
  end if;
  insert into public.usage_days as u (user_id, event, count)
  select uid, e.key, least(e.value::int, 200)
    from jsonb_each_text(events) e
   where e.key = any (public.usage_event_names()) and e.value ~ '^[1-9][0-9]{0,3}$'
  on conflict (user_id, day, event) do update set count = least(u.count + excluded.count, 10000);
end $$;
revoke all on function public.record_usage(jsonb) from public, anon;
grant execute on function public.record_usage(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- The dashboard. p_days: the last 7, 30, 90… days (today included); null = since the first person.
-- People = candidates. Admins, employers and the app stores' review account are left out.
-- ---------------------------------------------------------------------------
create or replace function public.admin_insights(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  tz constant text := 'Asia/Kolkata';
  today date := (now() at time zone tz)::date;
  month_start date := date_trunc('month', (now() at time zone tz)::date)::date;
  since date;
  prev date;       -- first day of the period before, to compare with (null for "all time")
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if p_days is null then
    select coalesce((min(p.created_at) at time zone tz)::date, today) into since
      from public.profiles p where p.account_type = 'candidate';
  else
    since := today - (least(greatest(p_days, 1), 3650) - 1);
    prev := since - (today - since + 1);
  end if;

  with
  people as materialized (
    select p.id, p.created_at as joined_at, (p.created_at at time zone tz)::date as joined, p.onboarding_completed_at
      from public.profiles p
     where p.account_type = 'candidate'
       and p.email is distinct from 'review@naukriswitch.com'
       and not exists (select 1 from public.admins a where a.user_id = p.id)
       and not exists (select 1 from public.org_members m where m.user_id = p.id)
       and not exists (select 1 from public.employer_email_verifications v where v.user_id = p.id)
  ),
  -- Every use of every feature, by person and day.
  facts as materialized (
    select f.user_id, f.day, f.feature, sum(f.n)::int as n
      from (
        select r.user_id, (r.created_at at time zone tz)::date as day,
               case when r.target_job_id is null then 'resume_builder' else 'resume_tailor' end as feature, 1 as n
          from public.resumes r
        union all
        select uj.user_id, (uj.created_at at time zone tz)::date, case when j.source = 'employer_posted' then 'open_jobs' else 'job_scan' end, 1
          from public.user_jobs uj join public.jobs j on j.id = uj.job_id
        union all
        select uj.user_id, (uj.fit_unlocked_at at time zone tz)::date, 'job_fit', 1
          from public.user_jobs uj where uj.fit_unlocked_at is not null
        union all
        select s.user_id, (s.created_at at time zone tz)::date, 'interview', 1 from public.interview_sessions s
        union all
        select s.user_id, s.day, 'sprints', 1 from public.skill_sprints s
        union all
        select t.user_id, t.day, 'skill_tests', 1 from public.skill_check_attempts t
        union all
        select u.user_id, u.used_on, 'resume_ai', u.count from public.ai_usage u
         where u.feature in ('resume_rewrite', 'resume_summary') and u.count > 0
        union all
        select d.user_id, d.day, case d.event when 'resume_exported' then 'resume_export' when 'career_updated' then 'career' when 'apply_page_opened' then 'open_jobs' else 'tracker' end, d.count
          from public.usage_days d where d.event in ('resume_exported', 'career_updated', 'apply_page_opened', 'tracker_used')
      ) f
      join people p on p.id = f.user_id
     group by 1, 2, 3
  ),
  -- The days each person was here: signed up, opened the app or used anything.
  active as materialized (
    select p.id as user_id, p.joined as day from people p
    union
    select f.user_id, f.day from facts f
    union
    select d.user_id, d.day from public.usage_days d join people p on p.id = d.user_id
    union
    select u.user_id, u.used_on from public.ai_usage u join people p on p.id = u.user_id where u.count > 0
  ),
  -- Applications: what the person says on their tracker.
  apps as materialized (
    select uj.user_id, uj.tracker_status as status,
           (coalesce(uj.applied_at, uj.updated_at) at time zone tz)::date as day
      from public.user_jobs uj join people p on p.id = uj.user_id
     where uj.applied_at is not null or uj.tracker_status in ('applied', 'assessment', 'interview', 'offer', 'rejected')
  ),
  cohort as materialized (select * from people where joined between since and today),
  -- When each new person first reached each step of the journey.
  steps as materialized (
    select c.id, c.joined_at,
           (select min(a.accepted_at) from public.policy_acceptances a where a.user_id = c.id) as agreed,
           c.onboarding_completed_at as onboarded,
           (select min(r.created_at) from public.resumes r where r.user_id = c.id) as resume,
           (select min(uj.created_at) from public.user_jobs uj where uj.user_id = c.id) as job,
           (select min(uj.fit_unlocked_at) from public.user_jobs uj where uj.user_id = c.id) as fit,
           least((select min(r.created_at) from public.resumes r where r.user_id = c.id and r.target_job_id is not null),
                 (select min(s.created_at) from public.interview_sessions s where s.user_id = c.id),
                 (select min(s.created_at) from public.skill_sprints s where s.user_id = c.id),
                 (select min(t.created_at) from public.skill_check_attempts t where t.user_id = c.id)) as improved,
           exists (select 1 from apps a where a.user_id = c.id) as applied,
           exists (select 1 from apps a where a.user_id = c.id and a.status in ('interview', 'offer')) as called
      from cohort c
  ),
  reached as (
    select array[true, agreed is not null, onboarded is not null, resume is not null, job is not null,
                 fit is not null, improved is not null, applied, called] as did,
           array[null, agreed, onboarded, resume, job, fit, improved, null, null]::timestamptz[] as at,
           joined_at
      from steps
  ),
  -- `after`: the step a person comes from. Improving (a tailored résumé, a practice interview, a sprint
  -- or a skill test) is optional, so applying follows the Job Fit check too.
  journey as (
    select s.i, s.key, s.after,
           count(*) filter (where r.did[s.i]) as reached,
           count(*) filter (where r.did[s.after]) as from_people,
           count(*) filter (where r.did[s.after] and r.did[s.i]) as continued,
           percentile_cont(0.5) within group (order by greatest(extract(epoch from r.at[s.i] - r.joined_at), 0) / 3600)
             filter (where r.at[s.i] is not null) as median_hours
      from unnest(array['signed_up', 'agreed', 'onboarded', 'resume', 'job', 'fit', 'improved', 'applied', 'interview'],
                  array[null, 1, 2, 3, 4, 5, 6, 6, 8]) with ordinality as s (key, after, i)
      left join reached r on true
     group by s.i, s.key, s.after
  ),
  -- DAU is averaged over the last 30 finished days (or since the first person, if that is later).
  window30 as (
    select greatest(today - 30, coalesce((select min(joined) from people), today)) as from_day
  ),
  dau as (
    select w.from_day, case when w.from_day < today then today - 1 else today end as to_day from window30 w
  ),
  daily as (
    select d.day::date as day,
           (select count(*) from people p where p.joined = d.day::date) as new,
           (select count(*) from active a where a.day = d.day::date) as active,
           (select count(*) from active a join people p on p.id = a.user_id where a.day = d.day::date and p.joined < d.day::date) as back,
           (select count(*) from people p join active a on a.user_id = p.id and a.day = p.joined + 1 where p.joined = d.day::date) as next_day
      from generate_series(greatest(since, today - 179), today, interval '1 day') d (day)
  ),
  cohort_weeks as (
    select w.week::date as week, k.k,
           (select count(*) from people p where p.joined >= w.week::date and p.joined < w.week::date + 7) as size,
           (select count(distinct p.id) from people p join active a on a.user_id = p.id
             where p.joined >= w.week::date and p.joined < w.week::date + 7
               and a.day >= w.week::date + 7 * k.k and a.day < w.week::date + 7 * (k.k + 1)) as active
      from generate_series(date_trunc('week', today::timestamp) - interval '7 weeks', date_trunc('week', today::timestamp), interval '1 week') w (week)
      cross join generate_series(0, 7) k (k)
     where w.week::date + 7 * k.k <= today
  ),
  ai as (
    select c.feature, count(*) as calls, count(*) filter (where c.outcome <> 'ok') as failed,
           percentile_cont(0.5) within group (order by c.latency_ms) as p50, percentile_cont(0.9) within group (order by c.latency_ms) as p90,
           coalesce(sum(c.cost_usd_micros), 0) as micros
      from public.ai_calls c join people p on p.id = c.user_id
     where (c.created_at at time zone tz)::date >= since
     group by c.feature
  ),
  ratings as (
    select f.feature, count(*) filter (where f.verdict = 'thumbs_up') as up, count(*) filter (where f.verdict = 'thumbs_down') as down
      from public.ai_feedback f join people p on p.id = f.user_id
     where (f.created_at at time zone tz)::date >= since
     group by f.feature
  ),
  -- Free people who used up a monthly AI limit this month.
  limits as (
    select u.user_id, u.feature
      from public.ai_usage u
      join people p on p.id = u.user_id
      join public.ai_quota_limits l on l.feature = u.feature and l.tier = 'free' and l.monthly_limit > 0
     where u.used_on >= month_start and not public.is_pro(u.user_id)
     group by u.user_id, u.feature, l.monthly_limit
    having sum(u.count) >= l.monthly_limit
  )
  select jsonb_build_object(
    'generated_at', now(), 'today', today, 'since', since, 'days', today - since + 1, 'compares', prev is not null,
    'people', jsonb_build_object(
      'total', (select count(*) from people),
      'new', (select count(*) from cohort),
      'new_before', (select count(*) from people where joined >= prev and joined < since),
      'active', (select count(distinct user_id) from active where day >= since),
      'active_before', (select count(distinct user_id) from active where day >= prev and day < since),
      'today', (select count(*) from active where day = today),
      'dau', (select coalesce(count(a.user_id)::numeric / (max(d.to_day) - max(d.from_day) + 1), 0) from dau d left join active a on a.day between d.from_day and d.to_day),
      'wau', (select count(distinct a.user_id) from dau d join active a on a.day between greatest(d.from_day, d.to_day - 6) and d.to_day),
      'mau', (select count(distinct a.user_id) from dau d join active a on a.day between d.from_day and d.to_day)),
    'daily', (select jsonb_agg(jsonb_build_object('day', day, 'new', new, 'active', active, 'returning', back, 'next_day', next_day) order by day) from daily),
    'retention', jsonb_build_object(
      'next_day', (select jsonb_build_object('of', count(*), 'came', count(*) filter (where exists (select 1 from active a where a.user_id = c.id and a.day = c.joined + 1)))
                     from cohort c where c.joined + 1 < today),
      'week_1', (select jsonb_build_object('of', count(*), 'came', count(*) filter (where exists (select 1 from active a where a.user_id = c.id and a.day between c.joined + 1 and c.joined + 7)))
                   from cohort c where c.joined + 7 < today),
      'week_4', (select jsonb_build_object('of', count(*), 'came', count(*) filter (where exists (select 1 from active a where a.user_id = c.id and a.day between c.joined + 22 and c.joined + 28)))
                   from cohort c where c.joined + 28 < today)),
    -- Did something useful in their first 7 days: made a résumé, added a job or applied.
    'activated', (select jsonb_build_object('of', count(*), 'did', count(*) filter (where least(s.resume, s.job) <= s.joined_at + interval '7 days'))
                    from steps s where (s.joined_at at time zone tz)::date + 7 < today),
    'cohorts', coalesce((
      select jsonb_agg(jsonb_build_object('week', g.week, 'size', g.size, 'active', g.active) order by g.week)
        from (select week, max(size) as size, jsonb_agg(active order by k) as active from cohort_weeks group by week having max(size) > 0) g), '[]'::jsonb),
    'journey', (select jsonb_agg(jsonb_build_object('key', key, 'reached', reached, 'from', from_people, 'continued', continued,
                                                    'median_hours', round(median_hours::numeric, 1)) order by i) from journey),
    'features', coalesce((
      select jsonb_agg(jsonb_build_object('key', g.feature, 'people', g.people, 'uses', g.uses, 'repeat', g.again, 'people_before', g.before) order by g.people desc, g.uses desc, g.feature)
        from (select f.feature,
                     count(distinct f.user_id) filter (where f.day >= since) as people,
                     coalesce(sum(f.n) filter (where f.day >= since), 0) as uses,
                     (select count(*) from (select 1 from facts x where x.feature = f.feature and x.day >= since group by x.user_id having count(*) > 1) y) as again,
                     count(distinct f.user_id) filter (where f.day >= prev and f.day < since) as before
                from facts f group by f.feature) g
       where g.people > 0), '[]'::jsonb),
    'finishing', jsonb_build_object(
      'interview', (select jsonb_build_object('started', count(*), 'finished', count(*) filter (where s.status = 'completed'))
                      from public.interview_sessions s join people p on p.id = s.user_id where (s.created_at at time zone tz)::date >= since),
      'sprints', (select jsonb_build_object('started', count(*), 'finished', count(*) filter (where s.status = 'completed'))
                    from public.skill_sprints s join people p on p.id = s.user_id where s.day >= since),
      'skill_tests', (select jsonb_build_object('started', count(*), 'finished', count(*) filter (where t.submitted_at is not null))
                        from public.skill_check_attempts t join people p on p.id = t.user_id where t.day >= since)),
    'fit', (select jsonb_build_object('low', count(*) filter (where uj.fit_score < 40), 'mid', count(*) filter (where uj.fit_score between 40 and 69),
                                      'high', count(*) filter (where uj.fit_score >= 70))
              from public.user_jobs uj join people p on p.id = uj.user_id
             where uj.fit_score is not null and (uj.fit_unlocked_at at time zone tz)::date >= since),
    'applications', (select jsonb_build_object('sent', count(*) filter (where day >= since), 'people', count(distinct user_id) filter (where day >= since),
                                               'interviews', count(*) filter (where day >= since and status in ('interview', 'offer')),
                                               'offers', count(*) filter (where day >= since and status = 'offer'),
                                               'rejected', count(*) filter (where day >= since and status = 'rejected'),
                                               'sent_before', count(*) filter (where day >= prev and day < since)) from apps),
    'problems', coalesce((
      select jsonb_agg(jsonb_build_object('key', g.event, 'people', g.people, 'times', g.times) order by g.people desc, g.event)
        from (select d.event, count(distinct d.user_id) as people, sum(d.count) as times
                from public.usage_days d join people p on p.id = d.user_id
               where d.day >= since and d.event in ('job_scan_failed', 'fit_check_failed') group by d.event) g), '[]'::jsonb),
    'ai', coalesce((
      select jsonb_agg(jsonb_build_object('key', a.feature, 'calls', a.calls, 'failed', a.failed, 'p50_ms', round(a.p50::numeric), 'p90_ms', round(a.p90::numeric),
                                          'cost_inr', round(a.micros / 1000000.0 * coalesce((select max(inr_per_usd) from public.ai_spend_caps), 92.7), 2),
                                          'up', coalesce(r.up, 0), 'down', coalesce(r.down, 0)) order by a.calls desc, a.feature)
        from ai a left join ratings r on r.feature = a.feature), '[]'::jsonb),
    'money', jsonb_build_object(
      'pro', (select count(*) from public.subscriptions s join people p on p.id = s.user_id
               where s.plan_id <> 'free' and s.store is distinct from 'promotional' and public.is_pro(s.user_id)),
      'checkouts', (select count(distinct y.user_id) from public.payments y join people p on p.id = y.user_id where (y.created_at at time zone tz)::date >= since),
      'buyers', (select count(distinct y.user_id) from public.payments y join people p on p.id = y.user_id where y.status = 'paid' and (y.paid_at at time zone tz)::date >= since),
      'revenue_inr', (select coalesce(sum(y.amount_paise), 0) / 100 from public.payments y join people p on p.id = y.user_id where y.status = 'paid' and (y.paid_at at time zone tz)::date >= since),
      'at_limit', (select count(distinct user_id) from limits),
      'at_limit_by', coalesce((select jsonb_agg(jsonb_build_object('key', g.feature, 'people', g.people) order by g.people desc, g.feature)
                                 from (select feature, count(*) as people from limits group by feature) g), '[]'::jsonb)),
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object('title', g.title, 'people', g.people) order by g.people desc, g.title)
        from (select ro.title, count(*) as people
                from cohort c join public.onboarding_profiles o on o.user_id = c.id join public.roles ro on ro.id = o.target_role_id
               group by ro.title order by count(*) desc, ro.title limit 6) g), '[]'::jsonb)
  ) into result;
  return result;
end $$;
comment on function public.admin_insights(int) is
  'The numbers on naukriswitch.com/admin: totals only, for NaukriSwitch admins. Raises not_admin for everyone else.';
revoke all on function public.admin_insights(int) from public, anon;
grant execute on function public.admin_insights(int) to authenticated;

-- Usage stats are kept 13 months.
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('usage-upkeep', '41 20 * * *', $job$delete from public.usage_days where day < current_date - 396$job$);
exception when others then
  raise notice 'Usage clean-up not scheduled (%). Switch on Cron under Integrations in the Supabase dashboard, then run this block again.', sqlerrm;
end $$;

-- "Download my data" includes the usage stats.
create or replace function public.export_my_data()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'exported_at', now(),
    'format', 'LaunchPad data export v1',
    'profile', (select to_jsonb(p) from public.profiles p where p.id = uid),
    'onboarding', (select to_jsonb(o) from public.onboarding_profiles o where o.user_id = uid),
    'skills', coalesce((
      select jsonb_agg(jsonb_build_object('skill', s.name, 'proficiency', us.proficiency, 'added_at', us.added_at) order by us.added_at)
        from public.user_skills us join public.skills s on s.id = us.skill_id
       where us.user_id = uid), '[]'::jsonb),
    'custom_skills_created', coalesce((
      select jsonb_agg(jsonb_build_object('name', s.name, 'created_at', s.created_at) order by s.created_at)
        from public.skills s where s.created_by = uid), '[]'::jsonb),
    'resumes', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at) from public.resumes r where r.user_id = uid), '[]'::jsonb),
    'jobs', coalesce((
      select jsonb_agg(to_jsonb(uj) || jsonb_build_object('job', to_jsonb(j)) order by uj.created_at)
        from public.user_jobs uj join public.jobs j on j.id = uj.job_id
       where uj.user_id = uid), '[]'::jsonb),
    'consents', coalesce((
      select jsonb_agg(to_jsonb(c)) from public.candidate_consents c where c.user_id = uid), '[]'::jsonb),
    'policy_acceptances', coalesce((
      select jsonb_agg(jsonb_build_object('policy_version', a.policy_version, 'adult_confirmed', a.adult_confirmed, 'accepted_at', a.accepted_at) order by a.accepted_at)
        from public.policy_acceptances a where a.user_id = uid), '[]'::jsonb),
    'subscription', (select to_jsonb(s) from public.subscriptions s where s.user_id = uid),
    'ai_usage', coalesce((
      select jsonb_agg(jsonb_build_object('feature', u.feature, 'day', u.used_on, 'count', u.count) order by u.used_on)
        from public.ai_usage u where u.user_id = uid), '[]'::jsonb),
    'ai_requests', coalesce((
      select jsonb_agg(jsonb_build_object('at', c.created_at, 'feature', c.feature, 'outcome', c.outcome) order by c.created_at)
        from public.ai_calls c where c.user_id = uid), '[]'::jsonb),
    'ai_feedback', coalesce((
      select jsonb_agg(jsonb_build_object('at', f.created_at, 'feature', f.feature, 'verdict', f.verdict, 'reason', f.reason,
                                          'shared_example', e.example, 'example_deleted_after', e.expires_at) order by f.created_at)
        from public.ai_feedback f left join public.ai_feedback_examples e on e.feedback_id = f.id
       where f.user_id = uid), '[]'::jsonb),
    'mock_interviews', coalesce((
      select jsonb_agg(to_jsonb(s) || jsonb_build_object('answers', coalesce((
               select jsonb_agg(jsonb_build_object('question', a.question_index, 'answer', a.answer, 'score', a.score,
                                                   'feedback', a.feedback, 'attempts', a.attempts, 'answered_at', a.updated_at)
                                order by a.question_index)
                 from public.interview_answers a where a.session_id = s.id), '[]'::jsonb))
             order by s.created_at)
        from public.interview_sessions s where s.user_id = uid), '[]'::jsonb),
    'skill_sprints', coalesce((
      select jsonb_agg(jsonb_build_object('skill', k.name, 'level', sp.level, 'minutes', sp.minutes, 'status', sp.status,
                                          'quiz_score', sp.quiz_score, 'task_answer', sp.task_answer, 'task_feedback', sp.task_feedback,
                                          'task_passed', sp.task_passed, 'day', sp.day, 'started_at', sp.created_at, 'completed_at', sp.completed_at)
                       order by sp.created_at)
        from public.skill_sprints sp join public.skills k on k.id = sp.skill_id
       where sp.user_id = uid), '[]'::jsonb),
    'streak', (select to_jsonb(st) - 'user_id' from public.user_streaks st where st.user_id = uid),
    'skill_badges', coalesce((
      select jsonb_agg(jsonb_build_object('skill', k.name, 'quiz_score', b.quiz_score, 'earned_at', b.earned_at) order by b.earned_at)
        from public.skill_badges b join public.skills k on k.id = b.skill_id
       where b.user_id = uid), '[]'::jsonb),
    'skill_tests', coalesce((
      select jsonb_agg(jsonb_build_object('skill', t.skill_name, 'day', t.day, 'score', t.score, 'passed', t.passed,
                                          'started_at', t.created_at, 'submitted_at', t.submitted_at) order by t.created_at)
        from public.skill_check_attempts t where t.user_id = uid), '[]'::jsonb),
    'usage_stats', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'event', d.event, 'count', d.count) order by d.day, d.event)
        from public.usage_days d where d.user_id = uid), '[]'::jsonb)
  );
end $$;

-- The privacy notice now says usage stats are kept with the account, by day: everyone is asked to
-- agree again. Keep in step with src/features/legal/version.ts.
create or replace function public.current_policy_version()
returns text language sql immutable as $$ select '2026-12-26c' $$;
