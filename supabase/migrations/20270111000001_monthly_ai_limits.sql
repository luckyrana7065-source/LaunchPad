-- ---------------------------------------------------------------------------
-- Monthly AI limits and a spending cap (owner, 2026-12-26), so no account can cost more than it
-- brings in (docs/ai-at-scale.md). Every AI feature now has a limit per calendar month in India time,
-- reset on the 1st; a call needs room in the month and in the day. The daily number equals the
-- monthly one except where a day needs its own (Pro bullet rewrites: 30 a day, 300 a month).
--
--   Per month                                   Free   Pro
--   Résumés read (PDF or notes)                    1    20
--   Bullet rewrites (one tap, up to 8 bullets)     5   300  (Pro: at most 30 a day)
--   Summaries                                      1    60
--   Tailored résumés                               2    60
--   Job posts read and Job Fit checks              3   150
--   Interview rounds                               1    30  (were 3 and 30 a week)
--   Interview answers checked                     10   300
--   New lesson versions ("Prove it" retakes)       0    60
--   Sprint tasks checked                           5   300
--   Skill tests (new question sets)                1    60
--
-- On top of that, a spending cap: what a person's AI calls cost this month, as recorded in
-- public.ai_calls, may not pass ₹15 on the free plan or ₹250 on Pro. The Edge Functions ask
-- ai_spend_ok() before every AI call. Calls through the owner's Claude bridge record no cost, so the
-- cap only starts to count once the API key is set.
-- ---------------------------------------------------------------------------

alter table public.ai_quota_limits
  add column if not exists monthly_limit integer check (monthly_limit is null or monthly_limit >= 0);

comment on column public.ai_quota_limits.monthly_limit is
  'Most uses per calendar month in India time, on top of daily_limit. Null: no monthly limit.';

insert into public.ai_quota_limits (feature, tier, daily_limit, monthly_limit) values
  ('resume_structure',    'free',  1,   1), ('resume_structure',    'pro',  20,  20),
  ('resume_rewrite',      'free',  5,   5), ('resume_rewrite',      'pro',  30, 300),
  ('resume_summary',      'free',  1,   1), ('resume_summary',      'pro',  60,  60),
  ('resume_tailor',       'free',  2,   2), ('resume_tailor',       'pro',  60,  60),
  ('job_screenshot',      'free',  3,   3), ('job_screenshot',      'pro', 150, 150),
  ('interview_questions', 'free',  1,   1), ('interview_questions', 'pro',  30,  30),
  ('interview_feedback',  'free', 5,   5),  ('interview_feedback',  'pro', 150, 150),
  ('sprint_lesson',       'free',  0,   0), ('sprint_lesson',       'pro',  60,  60),
  ('sprint_task',         'free',  5,   5), ('sprint_task',         'pro', 300, 300),
  ('skill_check',         'free',  1,   1), ('skill_check',         'pro',  60,  60)
on conflict (feature, tier) do update set daily_limit = excluded.daily_limit, monthly_limit = excluded.monthly_limit;

-- As in 20270105000001_scale.sql, plus the month. With a monthly limit, one request at a time per
-- person and feature counts the month, so two at once can't both take its last unit. A person's
-- first use of the day still clears their counters from more than 60 days ago (a month needs 31).
create or replace function public.consume_ai_quota(uid uuid, feat text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  lim int;
  month_lim int;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  used int;
begin
  select daily_limit, monthly_limit into lim, month_lim from public.ai_quota_limits
   where feature = feat and tier = case when public.is_pro(uid) then 'pro' else 'free' end;
  if lim is null then
    raise exception 'unknown ai feature %', feat using errcode = '22023';
  end if;

  if month_lim is not null then
    perform pg_advisory_xact_lock(hashtextextended('ai_quota:' || uid::text || ':' || feat, 0));
    if (select coalesce(sum(u.count), 0) from public.ai_usage u
         where u.user_id = uid and u.feature = feat and u.used_on >= date_trunc('month', today)::date) >= month_lim then
      return false;
    end if;
  end if;

  insert into public.ai_usage as u (user_id, feature, used_on, count)
  values (uid, feat, today, 1)
  on conflict (user_id, feature, used_on)
    do update set count = u.count + 1 where u.count < lim
  returning count into used;

  if used = 1 then
    delete from public.ai_usage where user_id = uid and used_on < today - 60;
  end if;
  return used is not null and used <= lim;
end $$;

revoke execute on function public.consume_ai_quota(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Interview rounds per calendar month (were per rolling 7 days). The number is interview_questions'
-- monthly limit: one round, one set of questions. The insert trigger from 20261229000001 still
-- enforces it, so two rounds started at once can't both slip past.
-- ---------------------------------------------------------------------------
create or replace function public.interview_sessions_left(uid uuid)
returns integer language sql stable security definer set search_path = public as $$
  select greatest(
    coalesce((select l.monthly_limit from public.ai_quota_limits l
               where l.feature = 'interview_questions' and l.tier = case when public.is_pro(uid) then 'pro' else 'free' end), 0)
      - (select count(*)::int from public.interview_sessions
          where user_id = uid
            and created_at >= (date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')),
    0);
$$;

-- ---------------------------------------------------------------------------
-- What the app shows next to "Check your Job Fit": checks used and allowed this month (India time),
-- for the signed-in person. Scans count too.
-- ---------------------------------------------------------------------------
drop function if exists public.my_fit_checks();
create function public.my_fit_checks()
returns table (used int, monthly_limit int)
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(u.count)::int from public.ai_usage u
                    where u.user_id = auth.uid() and u.feature = 'job_screenshot'
                      and u.used_on >= date_trunc('month', (now() at time zone 'Asia/Kolkata')::date)::date), 0),
         (select l.monthly_limit from public.ai_quota_limits l
           where l.feature = 'job_screenshot' and l.tier = case when public.is_pro(auth.uid()) then 'pro' else 'free' end)
   where auth.uid() is not null
$$;
revoke all on function public.my_fit_checks() from public, anon;
grant execute on function public.my_fit_checks() to authenticated;

-- ---------------------------------------------------------------------------
-- Spending cap per account and month. Stored in rupees with the rate used to compare them with the
-- dollar costs in ai_calls, so either can be changed with one update.
-- ---------------------------------------------------------------------------
create table if not exists public.ai_spend_caps (
  tier        text primary key check (tier in ('free', 'pro')),
  monthly_inr numeric(10, 2) not null check (monthly_inr >= 0),
  inr_per_usd numeric(8, 3) not null check (inr_per_usd > 0),
  updated_at  timestamptz not null default now()
);
comment on table public.ai_spend_caps is
  'Most a person''s AI calls may cost in a calendar month (India time), by plan. Checked by ai_spend_ok().';

alter table public.ai_spend_caps enable row level security;
revoke all on public.ai_spend_caps from anon, authenticated;
grant select on public.ai_spend_caps to service_role;

insert into public.ai_spend_caps (tier, monthly_inr, inr_per_usd) values ('free', 15, 92.7), ('pro', 250, 92.7)
on conflict (tier) do update set monthly_inr = excluded.monthly_inr, inr_per_usd = excluded.inr_per_usd, updated_at = now();

-- True while the person's AI calls this month cost less than their plan's cap. Reads the index on
-- (user_id, created_at). No cap row for the plan means no cap.
create or replace function public.ai_spend_ok(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select coalesce(sum(c.cost_usd_micros), 0) < round(cap.monthly_inr / cap.inr_per_usd * 1000000)
      from public.ai_spend_caps cap
      left join public.ai_calls c
        on c.user_id = uid
       and c.created_at >= (date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')
     where cap.tier = case when public.is_pro(uid) then 'pro' else 'free' end
     group by cap.monthly_inr, cap.inr_per_usd), true);
$$;
revoke all on function public.ai_spend_ok(uuid) from public, anon, authenticated;
grant execute on function public.ai_spend_ok(uuid) to service_role;

-- The terms now say the AI limits are monthly and that AI help can pause after unusually heavy use:
-- everyone is asked to agree again. Keep in step with src/features/legal/version.ts.
create or replace function public.current_policy_version()
returns text language sql immutable as $$ select '2026-12-26b' $$;
