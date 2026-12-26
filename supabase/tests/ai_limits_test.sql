-- Monthly AI limits and the spending cap (20270111000001_monthly_ai_limits.sql). Run by run.sh as the superuser.
insert into auth.users (id, email) values
  ('e1000000-0000-0000-0000-000000000001', 'month-free@example.com'),
  ('e1000000-0000-0000-0000-000000000002', 'month-pro@example.com'),
  ('e1000000-0000-0000-0000-000000000003', 'month-last@example.com');
insert into public.subscriptions (user_id, plan_id, status, store, expires_at)
values ('e1000000-0000-0000-0000-000000000002', 'pro_monthly', 'active', 'promotional', now() + interval '1 month');

-- The owner's numbers, per month (daily in brackets where it differs).
do $$
declare
  got text := (select string_agg(feature || ' ' || tier || ' ' || daily_limit || '/' || monthly_limit, ', ' order by feature, tier) from public.ai_quota_limits);
begin
  assert got = 'interview_feedback free 10/10, interview_feedback pro 300/300, '
            || 'interview_questions free 1/1, interview_questions pro 30/30, '
            || 'job_screenshot free 3/3, job_screenshot pro 150/150, '
            || 'resume_rewrite free 5/5, resume_rewrite pro 30/300, '
            || 'resume_structure free 1/1, resume_structure pro 20/20, '
            || 'resume_summary free 1/1, resume_summary pro 60/60, '
            || 'resume_tailor free 2/2, resume_tailor pro 60/60, '
            || 'skill_check free 1/1, skill_check pro 60/60, '
            || 'sprint_lesson free 0/0, sprint_lesson pro 60/60, '
            || 'sprint_task free 5/5, sprint_task pro 300/300', 'limits are not the owner''s: ' || got;
end $$;

do $$
declare
  free uuid := 'e1000000-0000-0000-0000-000000000001';
  pro uuid := 'e1000000-0000-0000-0000-000000000002';
  last_month uuid := 'e1000000-0000-0000-0000-000000000003';
  today date := (now() at time zone 'Asia/Kolkata')::date;
  first_day date := date_trunc('month', (now() at time zone 'Asia/Kolkata')::date)::date;
begin
  -- The month counts every day of it, not only today. (The daily number is raised for this test so
  -- only the month can stop it; on the 1st, the earlier use falls on today.)
  update public.ai_quota_limits set daily_limit = 100 where feature = 'interview_feedback' and tier = 'free';
  insert into public.ai_usage (user_id, feature, used_on, count) values (free, 'interview_feedback', first_day, 9);
  assert public.consume_ai_quota(free, 'interview_feedback'), 'the 10th answer checked this month';
  assert not public.consume_ai_quota(free, 'interview_feedback'), 'BROKEN: an 11th free answer checked in one month';
  perform public.refund_ai_quota(free, 'interview_feedback');
  assert public.consume_ai_quota(free, 'interview_feedback'), 'a refund gives the month its unit back';
  assert not public.consume_ai_quota(free, 'interview_feedback'), 'and then the month is full again';
  update public.ai_quota_limits set daily_limit = 10 where feature = 'interview_feedback' and tier = 'free';
  assert public.consume_ai_quota(free, 'skill_check'), 'one skill test a month';
  assert not public.consume_ai_quota(free, 'skill_check'), 'BROKEN: a 2nd free skill test in one month';
  assert not public.consume_ai_quota(free, 'sprint_lesson'), 'BROKEN: a free new lesson version';

  -- Last month doesn't count.
  insert into public.ai_usage (user_id, feature, used_on, count) values (last_month, 'skill_check', first_day - 1, 1);
  assert public.consume_ai_quota(last_month, 'skill_check'), 'BROKEN: last month''s test counted this month';

  -- Pro: 30 rewrites a day, 300 a month.
  for i in 1..30 loop
    assert public.consume_ai_quota(pro, 'resume_rewrite'), format('Pro rewrite %s of 30 today', i);
  end loop;
  assert not public.consume_ai_quota(pro, 'resume_rewrite'), 'BROKEN: a 31st Pro rewrite in one day';
  delete from public.ai_usage where user_id = pro and feature = 'resume_rewrite';
  insert into public.ai_usage (user_id, feature, used_on, count) values (pro, 'resume_rewrite', first_day, 299)
  on conflict (user_id, feature, used_on) do update set count = 299;
  update public.ai_quota_limits set daily_limit = 400 where feature = 'resume_rewrite' and tier = 'pro';
  assert public.consume_ai_quota(pro, 'resume_rewrite'), 'the 300th Pro rewrite of the month';
  assert not public.consume_ai_quota(pro, 'resume_rewrite'), 'BROKEN: a 301st Pro rewrite in one month';
  update public.ai_quota_limits set daily_limit = 30 where feature = 'resume_rewrite' and tier = 'pro';
  assert (select count from public.ai_usage where user_id = pro and feature = 'resume_rewrite' and used_on = today) >= 1, 'counted';

  -- Interview rounds come from the same table: 30 a month on Pro.
  assert public.interview_sessions_left(pro) = 30, 'Pro: 30 rounds a month';
  assert public.interview_sessions_left(free) = 1, 'free: 1 round a month';
end $$;

-- Spending cap: ₹15 free, ₹200 Pro, at ₹92.7 to the dollar (161,812 and 2,157,497 millionths of a dollar).
insert into public.ai_calls (user_id, feature, requested_model, outcome, cost_usd_micros, latency_ms, created_at) values
  ('e1000000-0000-0000-0000-000000000001', 'resume_rewrite', 'claude-haiku-5-5', 'ok', 161000, 1, now()),
  ('e1000000-0000-0000-0000-000000000001', 'resume_rewrite', 'claude-haiku-5-5', 'ok', 811, 1, now()),
  ('e1000000-0000-0000-0000-000000000001', 'resume_rewrite', 'claude-haiku-5-5', 'ok', null, 1, now()),
  ('e1000000-0000-0000-0000-000000000003', 'resume_rewrite', 'claude-sonnet-5-6', 'ok', 5000000, 1,
   (date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '1 minute') at time zone 'Asia/Kolkata'),
  ('e1000000-0000-0000-0000-000000000002', 'resume_tailor', 'claude-sonnet-5-6', 'ok', 2157496, 1, now());
do $$
declare
  free uuid := 'e1000000-0000-0000-0000-000000000001';
  pro uuid := 'e1000000-0000-0000-0000-000000000002';
  last_month uuid := 'e1000000-0000-0000-0000-000000000003';
begin
  assert (select monthly_inr || '/' || inr_per_usd from public.ai_spend_caps where tier = 'free') = '15.00/92.700', 'free cap';
  assert (select monthly_inr || '/' || inr_per_usd from public.ai_spend_caps where tier = 'pro') = '200.00/92.700', 'Pro cap';
  assert public.ai_spend_ok(free), 'one millionth of a dollar under ₹15';
  assert public.ai_spend_ok(pro), 'one millionth of a dollar under ₹200';
  assert public.ai_spend_ok(last_month), 'BROKEN: last month''s spending counted';
  assert public.ai_spend_ok(gen_random_uuid()), 'nothing spent';
  insert into public.ai_calls (user_id, feature, requested_model, outcome, cost_usd_micros, latency_ms) values
    (free, 'resume_rewrite', 'claude-haiku-5-5', 'ok', 1, 1), (pro, 'resume_tailor', 'claude-sonnet-5-6', 'ok', 1, 1);
  assert not public.ai_spend_ok(free), 'BROKEN: a free account past ₹15 this month';
  assert not public.ai_spend_ok(pro), 'BROKEN: a Pro account past ₹200 this month';
  -- The Pro account's spending is under the free cap's rupees only if it is read at Pro's.
  update public.subscriptions set status = 'expired' where user_id = pro;
  assert not public.ai_spend_ok(pro), 'an expired pass falls back to the free cap';
end $$;

set role authenticated;
do $$ begin
  begin perform public.ai_spend_ok('e1000000-0000-0000-0000-000000000001');
    raise exception 'BROKEN: the app read someone''s spending';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.ai_spend_caps;
    raise exception 'BROKEN: the app read the caps table';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

delete from public.ai_calls where user_id::text like 'e1000000%';
delete from auth.users where id::text like 'e1000000%';
select 'ALL_AI_LIMIT_TESTS_PASSED';
