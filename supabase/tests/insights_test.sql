-- Usage stats and the admin dashboard (20270112000001_product_insights.sql). Run by run.sh as the superuser.
-- Everything else in the test database is cleared first, inside a transaction that is rolled back.
begin;
delete from auth.users;

insert into auth.users (id, email) values
  ('a1000000-0000-0000-0000-000000000001', 'one@example.com'),    -- joined 10 days ago, came back, applied, got an interview
  ('a1000000-0000-0000-0000-000000000002', 'two@example.com'),    -- joined 10 days ago, only signed up
  ('a1000000-0000-0000-0000-000000000003', 'three@example.com'),  -- joined today
  ('a1000000-0000-0000-0000-000000000004', 'four@example.com'),   -- joined 40 days ago, before the period
  ('a1000000-0000-0000-0000-000000000005', 'review@naukriswitch.com'),
  ('a1000000-0000-0000-0000-000000000006', 'boss@example.com');
insert into public.admins (user_id) values ('a1000000-0000-0000-0000-000000000006');
update public.profiles set created_at = now() - interval '10 days' where email in ('one@example.com', 'two@example.com');
update public.profiles set created_at = now() - interval '40 days' where email = 'four@example.com';
update public.profiles set onboarding_completed_at = now() - interval '9 days' where email = 'one@example.com';

-- Nothing is kept before the notice is agreed to; after that, only known names and sane numbers.
set role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000001', true);
do $$ begin
  perform public.record_usage('{"app_opened": 1}');
  assert not exists (select 1 from public.usage_days), 'BROKEN: usage kept before agreeing to the notice';
  perform public.accept_policies(public.current_policy_version(), true);
  perform public.record_usage('{"app_opened": 1, "resume_exported": 2, "made_up": 5, "tracker_used": "lots", "apply_page_opened": -3}');
  perform public.record_usage('{"app_opened": 9999}');
  perform public.record_usage('[1]');
  perform public.record_usage(null);
  assert (select string_agg(event || ' ' || count, ', ' order by event) from public.usage_days) = 'app_opened 201, resume_exported 2',
    'wrong counts: ' || (select string_agg(event || ' ' || count, ', ' order by event) from public.usage_days);
  assert jsonb_array_length(public.export_my_data() -> 'usage_stats') = 2, 'usage stats missing from the data download';
  begin insert into public.usage_days (user_id, event) values ('a1000000-0000-0000-0000-000000000001', 'app_opened'); raise exception 'BROKEN: wrote usage_days directly';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_insights(30); raise exception 'BROKEN: a candidate read the dashboard';
  exception when insufficient_privilege then assert sqlerrm = 'not_admin', sqlerrm; end;
end $$;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000002', true);
do $$ begin
  assert not exists (select 1 from public.usage_days), 'BROKEN: read someone else''s usage';
end $$;
reset role;
set role anon;
do $$ begin
  begin perform public.admin_insights(30); raise exception 'BROKEN: anon called admin_insights';
  exception when insufficient_privilege then null; end;
  begin perform public.record_usage('{"app_opened": 1}'); raise exception 'BROKEN: anon called record_usage';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- One: opened the app the day after joining, made a résumé, scanned a job, applied, got an interview.
update public.policy_acceptances set accepted_at = now() - interval '9 days 23 hours';
insert into public.usage_days (user_id, day, event)
select id, (now() at time zone 'Asia/Kolkata')::date - 9, 'app_opened' from public.profiles where email = 'one@example.com';
insert into public.resumes (user_id, title, content, created_at)
select id, 'CV', '{}'::jsonb, now() - interval '9 days' from public.profiles where email = 'one@example.com';
insert into public.jobs (id, title, source) values ('a2000000-0000-0000-0000-000000000001', 'Analyst', 'user_manual');
insert into public.user_jobs (user_id, job_id, tracker_status, applied_at, created_at, fit_unlocked_at, fit_score)
values ('a1000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'interview', now() - interval '2 days', now() - interval '3 days', now() - interval '3 days', 72);
-- The review account and an employer never count.
insert into public.usage_days (user_id, event) values ('a1000000-0000-0000-0000-000000000005', 'app_opened'), ('a1000000-0000-0000-0000-000000000006', 'app_opened');
insert into public.ai_calls (user_id, feature, prompt_version, requested_model, outcome, latency_ms, cost_usd_micros)
values ('a1000000-0000-0000-0000-000000000001', 'job_screenshot', 'v1', 'm', 'ok', 1000, 10000),
       ('a1000000-0000-0000-0000-000000000005', 'job_screenshot', 'v1', 'm', 'ok', 1000, 10000);

set role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000006', true);
do $$
declare d jsonb := public.admin_insights(30); j jsonb; f jsonb;
begin
  assert d #>> '{people,total}' = '4', 'total: ' || (d ->> 'people');
  assert d #>> '{people,new}' = '3' and d #>> '{people,new_before}' = '1', 'new: ' || (d ->> 'people');
  assert d #>> '{people,active}' = '3' and d #>> '{people,today}' = '2', 'active: ' || (d ->> 'people');
  assert jsonb_array_length(d -> 'daily') = 30, 'a day is missing';
  -- Two people could come back the next day; one did.
  assert d #> '{retention,next_day}' = '{"of": 2, "came": 1}', 'next day: ' || (d ->> 'retention');
  assert d #> '{retention,week_1}' = '{"of": 2, "came": 1}', 'week 1: ' || (d ->> 'retention');
  assert d #> '{retention,week_4}' = '{"of": 0, "came": 0}', 'week 4: ' || (d ->> 'retention');
  assert d -> 'activated' = '{"of": 2, "did": 1}', 'activated: ' || (d ->> 'activated');
  assert (select x ->> 'from' || '>' || (x ->> 'continued') from jsonb_array_elements(d -> 'journey') x where x ->> 'key' = 'applied') = '1>1', 'applying follows the fit check';
  select jsonb_object_agg(x ->> 'key', x -> 'reached') into j from jsonb_array_elements(d -> 'journey') x;
  assert j = '{"signed_up": 3, "agreed": 1, "onboarded": 1, "resume": 1, "job": 1, "fit": 1, "improved": 0, "applied": 1, "interview": 1}', 'journey: ' || j;
  select jsonb_object_agg(x ->> 'key', x -> 'uses') into f from jsonb_array_elements(d -> 'features') x;
  assert f = '{"resume_builder": 1, "job_scan": 1, "job_fit": 1, "resume_export": 2}', 'features: ' || f;
  assert d #>> '{applications,sent}' = '1' and d #>> '{applications,interviews}' = '1', 'applications: ' || (d ->> 'applications');
  assert d -> 'fit' = '{"low": 0, "mid": 0, "high": 1}', 'fit: ' || (d ->> 'fit');
  assert d #>> '{ai,0,calls}' = '1', 'the review account''s AI use counted: ' || (d ->> 'ai');
  assert d::text not like '%@%' and d::text not like '%a1000000%', 'BROKEN: an email or id left the dashboard';
  -- The other periods work too.
  assert public.admin_insights(7) #>> '{people,new}' = '1', 'last 7 days';
  assert public.admin_insights(null) #>> '{people,new}' = '4', 'all time';
  assert (public.admin_insights(null) ->> 'compares')::boolean = false, 'all time has nothing to compare with';
end $$;
reset role;

-- Deleting the account deletes the usage stats; and the page still works with nobody signed up.
delete from auth.users where email <> 'boss@example.com';
do $$ begin
  assert (select count(*) from public.usage_days) = 1, 'usage left behind after deleting the account';
end $$;
set role authenticated;
do $$ declare d jsonb := public.admin_insights(null); begin
  assert d #>> '{people,total}' = '0' and jsonb_array_length(d -> 'daily') = 1 and d -> 'features' = '[]', 'empty: ' || d;
  assert public.admin_insights(30) #>> '{people,mau}' = '0', 'empty 30 days';
end $$;
reset role;
rollback;
\echo ALL_INSIGHTS_TESTS_PASSED
