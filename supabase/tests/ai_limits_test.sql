-- Monthly AI limits (20270111000001_monthly_ai_limits.sql). Run by run.sh as the superuser.
insert into auth.users (id, email) values
  ('e1000000-0000-0000-0000-000000000001', 'month-free@example.com'),
  ('e1000000-0000-0000-0000-000000000002', 'month-pro@example.com'),
  ('e1000000-0000-0000-0000-000000000003', 'month-last@example.com');
insert into public.subscriptions (user_id, plan_id, status, store, expires_at)
values ('e1000000-0000-0000-0000-000000000002', 'pro_monthly', 'active', 'promotional', now() + interval '1 month');

do $$
declare
  free uuid := 'e1000000-0000-0000-0000-000000000001';
  pro uuid := 'e1000000-0000-0000-0000-000000000002';
  last_month uuid := 'e1000000-0000-0000-0000-000000000003';
  today date := (now() at time zone 'Asia/Kolkata')::date;
  first_day date := date_trunc('month', (now() at time zone 'Asia/Kolkata')::date)::date;
begin
  assert (select daily_limit || '/' || monthly_limit from public.ai_quota_limits where feature = 'skill_check' and tier = 'free') = '15/15', 'free skill tests: 15 a month';
  assert (select daily_limit || '/' || monthly_limit from public.ai_quota_limits where feature = 'skill_check' and tier = 'pro') = '450/450', 'Pro skill tests: 450 a month';
  assert (select daily_limit from public.ai_quota_limits where feature = 'resume_rewrite' and tier = 'pro') = 25, 'Pro rewrites: 25 a day';
  assert (select daily_limit from public.ai_quota_limits where feature = 'resume_rewrite' and tier = 'free') = 10, 'free rewrites unchanged';
  assert not exists (select 1 from public.ai_quota_limits where monthly_limit is not null and feature <> 'skill_check'), 'no other feature has a monthly limit yet';

  -- The month counts every day of it, not only today. (The daily number is raised for this test so
  -- only the month can stop it; on the 1st, the earlier use falls on today.)
  update public.ai_quota_limits set daily_limit = 100 where feature = 'skill_check' and tier = 'free';
  insert into public.ai_usage (user_id, feature, used_on, count) values (free, 'skill_check', first_day, 14);
  assert public.consume_ai_quota(free, 'skill_check'), 'the 15th test of the month';
  assert not public.consume_ai_quota(free, 'skill_check'), 'BROKEN: a 16th free skill test in one month';
  perform public.refund_ai_quota(free, 'skill_check');
  assert public.consume_ai_quota(free, 'skill_check'), 'a refund gives the month its unit back';
  assert not public.consume_ai_quota(free, 'skill_check'), 'and then the month is full again';
  assert public.consume_ai_quota(free, 'job_screenshot'), 'other features are not held back by it';

  -- Last month doesn't count.
  insert into public.ai_usage (user_id, feature, used_on, count) values (last_month, 'skill_check', first_day - 1, 15);
  assert public.consume_ai_quota(last_month, 'skill_check'), 'BROKEN: last month''s tests counted this month';
  update public.ai_quota_limits set daily_limit = 15 where feature = 'skill_check' and tier = 'free';

  -- Pro: 450 a month.
  insert into public.ai_usage (user_id, feature, used_on, count) values (pro, 'skill_check', first_day, 449)
  on conflict (user_id, feature, used_on) do update set count = 449;
  assert public.consume_ai_quota(pro, 'skill_check'), 'the 450th Pro test of the month';
  assert not public.consume_ai_quota(pro, 'skill_check'), 'BROKEN: a 451st Pro skill test in one month';

  -- Pro: 25 bullet rewrites a day.
  for i in 1..25 loop
    assert public.consume_ai_quota(pro, 'resume_rewrite'), format('Pro rewrite %s of 25', i);
  end loop;
  assert not public.consume_ai_quota(pro, 'resume_rewrite'), 'BROKEN: a 26th Pro rewrite in one day';
  assert (select count from public.ai_usage where user_id = pro and feature = 'resume_rewrite' and used_on = today) = 25, 'counted once each';
end $$;

delete from auth.users where id::text like 'e1000000%';
select 'ALL_AI_LIMIT_TESTS_PASSED';
