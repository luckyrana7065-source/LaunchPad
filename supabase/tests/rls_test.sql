-- Security tests for the RLS policies. Run after auth_stub.sql + migrations.
-- Each block raises an exception if a rule is broken.
\set ON_ERROR_STOP 1
-- The seed migrations already provide these; insert only if running without seeds.
insert into public.skills (name, slug, aliases) values ('JavaScript', 'javascript', '{js}'), ('SQL', 'sql', '{}')
on conflict (slug) do nothing;

insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'asha@example.com', now(), '{"providers":["google"]}', '{"full_name":"Asha"}'),
  ('22222222-2222-2222-2222-222222222222', null, null, '{"providers":["phone"]}', '{}');
update auth.users set phone = '919876543210', phone_confirmed_at = now() where id = '22222222-2222-2222-2222-222222222222';

-- Google user adds and verifies a phone: both stored on one profile.
update auth.users set phone = '919812345678', phone_confirmed_at = now(), raw_app_meta_data = '{"providers":["google","phone"]}'
 where id = '11111111-1111-1111-1111-111111111111';
do $$ begin
  assert (select email = 'asha@example.com' and phone = '+919812345678' and phone_verified and email_verified
            and auth_providers @> '{google,phone}' and full_name = 'Asha'
          from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'profile sync failed';
  assert (select phone = '+919876543210' from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'phone normalize failed';
end $$;

-- Seed a job linked only to user 1, and a pro subscription row only via service role.
insert into public.jobs (id, source, title, company_name, fingerprint, required_skills)
values ('33333333-3333-3333-3333-333333333333', 'user_screenshot', 'Data Analyst', 'Acme', 'acme|data analyst|pune', '{SQL}');
insert into public.user_jobs (user_id, job_id, fit_score) values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 72);

-- Privacy: agreeing to the notice is recorded only through accept_policies(), and the export
-- holds the person's own data and nobody else's.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  begin perform public.accept_policies('2000-01-01', true); raise exception 'BROKEN: old policy version accepted';
  exception when invalid_parameter_value then null; end;
  begin perform public.accept_policies(public.current_policy_version(), false); raise exception 'BROKEN: accepted without 18+';
  exception when invalid_parameter_value then null; end;
  begin
    insert into public.policy_acceptances (user_id, policy_version, adult_confirmed) values ('11111111-1111-1111-1111-111111111111', 'x', true);
    raise exception 'BROKEN: app can write policy_acceptances directly';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set policy_version = public.current_policy_version() where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'BROKEN: app can set policy_version without agreeing';
  exception when insufficient_privilege then null; end;
  perform public.accept_policies(public.current_policy_version(), true);
  assert (select policy_version = public.current_policy_version() and policy_accepted_at is not null
            from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'acceptance not on profile';
  assert (select count(*) from public.policy_acceptances) = 1, 'acceptance not recorded';
end $$;
do $$
declare d jsonb := public.export_my_data();
begin
  assert d -> 'profile' ->> 'id' = '11111111-1111-1111-1111-111111111111', 'export: wrong profile';
  assert jsonb_array_length(d -> 'jobs') = 1, 'export: own job missing';
  assert d -> 'jobs' -> 0 -> 'job' ->> 'title' = 'Data Analyst', 'export: job details missing';
  assert jsonb_array_length(d -> 'policy_acceptances') = 1, 'export: acceptance missing';
  assert d::text not like '%22222222-2222-2222-2222-222222222222%', 'BROKEN: export contains another user';
end $$;
reset role;
set role anon;
do $$ begin
  begin perform public.export_my_data(); raise exception 'BROKEN: anon can call export_my_data';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- AI feedback: only through submit_ai_feedback(), only for your own real calls; examples go
-- with the account; the quality view counts by prompt version.
insert into public.ai_calls (user_id, call_id, prompt_version, feature, requested_model, outcome, latency_ms) values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'p1', 'resume_rewrite', 'm', 'ok', 900),
  ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000002', 'p1', 'resume_rewrite', 'm', 'ok', 900);
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  perform public.submit_ai_feedback('aaaaaaaa-0000-0000-0000-000000000001', 'resume_rewrite', 'accepted', 0);
  perform public.submit_ai_feedback('aaaaaaaa-0000-0000-0000-000000000001', 'resume_rewrite', 'rejected', 1);
  perform public.submit_ai_feedback('aaaaaaaa-0000-0000-0000-000000000001', 'resume_rewrite', 'thumbs_down', null, 'made_up',
    '{"input":"Made sales reports","output":"Built Power BI dashboards"}');
  begin
    perform public.submit_ai_feedback('aaaaaaaa-0000-0000-0000-000000000002', 'resume_rewrite', 'thumbs_down');
    raise exception 'BROKEN: rated another person''s AI call';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.submit_ai_feedback('aaaaaaaa-0000-0000-0000-000000000001', 'resume_rewrite', 'thumbs_up', null, null, '{"input":"x","output":"y"}');
    raise exception 'BROKEN: example accepted without thumbs_down';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.submit_ai_feedback('aaaaaaaa-0000-0000-0000-000000000001', 'resume_rewrite', 'thumbs_up', null, 'made_up');
    raise exception 'BROKEN: reason accepted with thumbs_up';
  exception when check_violation then null; end;
  begin perform count(*) from public.ai_feedback; raise exception 'BROKEN: app can read ai_feedback';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.ai_feedback_examples; raise exception 'BROKEN: app can read examples';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.ai_quality_weekly; raise exception 'BROKEN: app can read ai_quality_weekly';
  exception when insufficient_privilege then null; end;
  assert jsonb_array_length(public.export_my_data() -> 'ai_feedback') = 3, 'export: feedback missing';
  assert (public.export_my_data() -> 'ai_feedback') @> '[{"shared_example":{"input":"Made sales reports"}}]', 'export: shared example missing';
end $$;
reset role;
do $$ begin
  assert (select accepted = 1 and rejected = 1 and thumbs_down = 1 and accept_rate = 0.5 and answers = 2
            from public.ai_quality_weekly where feature = 'resume_rewrite' and prompt_version = 'p1'), 'ai_quality_weekly counts';
  assert (select times from public.ai_feedback_reasons where reason = 'made_up') = 1, 'reason counts';
  assert public.purge_expired_feedback_examples() = 0, 'nothing expired yet';
  update public.ai_feedback_examples set expires_at = now() - interval '1 second';
  assert public.purge_expired_feedback_examples() = 1, 'expired example not purged';
  assert (select count(*) from public.ai_feedback where verdict = 'thumbs_down') = 1, 'purge must keep the rating';
end $$;

-- Logged-out visitors: prices only.
set role anon;
do $$ begin
  assert (select count(*) from public.plans) = 3, 'anon cannot read plans';
  begin perform count(*) from public.profiles; raise exception 'BROKEN: anon read profiles';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.jobs; raise exception 'BROKEN: anon read jobs';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  assert (select count(*) from public.profiles) = 1, 'user can see other profiles';
  assert (select count(*) from public.jobs) = 0, 'user can see another user''s private job';
  assert (select count(*) from public.user_jobs) = 0, 'user can see another user''s tracker';
  assert not public.is_pro(), 'free user reported as pro';
end $$;

do $$ begin
  begin perform count(*) from public.employer_email_verifications; raise exception 'BROKEN: OTP table readable';
  exception when insufficient_privilege then null; end;
  begin update public.profiles set phone_verified = true; raise exception 'BROKEN: client set phone_verified';
  exception when insufficient_privilege then null; end;
  begin insert into public.subscriptions (user_id, plan_id) values ('22222222-2222-2222-2222-222222222222', 'pro_6_months');
        raise exception 'BROKEN: client granted itself Pro';
  exception when insufficient_privilege then null; end;
  begin insert into public.jobs (source, title) values ('user_manual', 'x'); raise exception 'BROKEN: client inserted job';
  exception when insufficient_privilege then null; end;
  begin update public.feature_flags set enabled = true where key = 'employer_portal'; raise exception 'BROKEN: client flipped flag';
  exception when insufficient_privilege then null; end;
  begin perform public.add_skill('<script>alert(1)</script>'); raise exception 'BROKEN: bad skill accepted';
  exception when invalid_parameter_value then null; end;
  begin perform public.add_skill('हिन्दी'); raise exception 'BROKEN: empty-slug skill accepted';
  exception when invalid_parameter_value then null; end;
end $$;

-- Allowed actions still work.
update public.profiles set full_name = 'Ravi';
select public.add_skill('JS', 3::smallint);            -- alias -> standard JavaScript
select public.add_skill('Kite Aerial Photography');     -- not in the catalog -> new custom skill
select public.add_skill('kite aerial  photography');    -- same custom skill, no duplicate
do $$ begin
  assert (select full_name = 'Ravi' from public.profiles), 'name update failed';
  assert (select count(*) from public.user_skills) = 2, 'expected 2 skills';
  assert exists (select 1 from public.user_skills us join public.skills s on s.id = us.skill_id where s.slug = 'javascript'), 'alias match failed';
  assert (select count(*) from public.skills where source = 'custom') = 1, 'custom skill duplicated or missing';
end $$;

-- User 1 sees their own job; can't see user 2's custom skill.
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  assert (select count(*) from public.jobs) = 1, 'owner cannot see linked job';
  assert (select count(*) from public.skills where source = 'custom') = 0, 'other user''s custom skill visible';
end $$;
update public.user_jobs set tracker_status = 'applied';
do $$ begin
  begin update public.user_jobs set fit_score = 100; raise exception 'BROKEN: client changed fit score';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Résumés: owners only, capped per plan; AI quota tables are server-only.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.resumes (user_id, title, content, is_primary) values
  ('11111111-1111-1111-1111-111111111111', 'One', '{"contact":{}}', true),
  ('11111111-1111-1111-1111-111111111111', 'Two', '{}', false),
  ('11111111-1111-1111-1111-111111111111', 'Three', '{}', false);
do $$ begin
  begin insert into public.resumes (user_id, content) values ('11111111-1111-1111-1111-111111111111', '{}');
        raise exception 'BROKEN: free user saved a 4th résumé';
  exception when raise_exception then null; end;
  begin insert into public.resumes (user_id, content) values ('22222222-2222-2222-2222-222222222222', '{}');
        raise exception 'BROKEN: wrote a résumé for another user';
  exception when insufficient_privilege then null; end;
  begin update public.resumes set is_primary = true where title = 'Two'; raise exception 'BROKEN: two primary résumés';
  exception when unique_violation then null; end;
  begin insert into public.resumes (user_id, content) values ('11111111-1111-1111-1111-111111111111', '[]');
        raise exception 'BROKEN: non-object résumé content';
  exception when check_violation or raise_exception then null; end;
  begin perform count(*) from public.ai_usage; raise exception 'BROKEN: client read ai_usage';
  exception when insufficient_privilege then null; end;
  begin perform public.consume_ai_quota('11111111-1111-1111-1111-111111111111', 'job_screenshot');
        raise exception 'BROKEN: client consumed quota directly';
  exception when insufficient_privilege then null; end;
end $$;
-- Tracker: linking a résumé freezes a copy; editing the résumé later doesn't change it.
update public.user_jobs set applied_resume_id = (select id from public.resumes where title = 'One'),
  interview_dates = array['2026-12-30 10:00+05:30'::timestamptz];
update public.resumes set title = 'One (edited)', content = '{"contact":{},"summary":"new"}' where title = 'One';
do $$ begin
  assert (select applied_resume_title = 'One' and applied_resume_template = 'classic' and applied_resume_content = '{"contact":{}}'::jsonb and cardinality(interview_dates) = 1
          from public.user_jobs), 'BROKEN: applied résumé not frozen';
  begin update public.user_jobs set applied_resume_content = '{}'; raise exception 'BROKEN: app wrote the frozen copy';
  exception when insufficient_privilege then null; end;
  begin update public.user_jobs set applied_resume_id = gen_random_uuid(); raise exception 'BROKEN: linked a résumé that is not mine';
  exception when foreign_key_violation then null; end;
  begin update public.user_jobs set interview_dates = array_fill(now(), array[11]); raise exception 'BROKEN: 11 interview dates';
  exception when check_violation then null; end;
  begin update public.user_jobs set next_followup_at = '2000-01-01'; raise exception 'BROKEN: follow-up long before the job was added';
  exception when check_violation then null; end;
end $$;
update public.user_jobs set applied_resume_id = null;
do $$ begin
  assert (select applied_resume_content is null and applied_resume_title is null from public.user_jobs), 'unlinking should clear the copy';
end $$;
update public.user_jobs set applied_resume_id = (select id from public.resumes where title = 'One (edited)');
delete from public.resumes where title = 'One (edited)';
do $$ begin
  assert (select applied_resume_title = 'One (edited)' from public.user_jobs), 'BROKEN: deleting the résumé lost the copy that was sent';
end $$;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ begin
  assert (select count(*) from public.resumes) = 0, 'user can see another user''s résumés';
end $$;
insert into public.resumes (title, content) values ('Owner from session', '{}');
do $$ begin
  assert (select user_id = '22222222-2222-2222-2222-222222222222' from public.resumes where title = 'Owner from session'),
    'résumé owner did not default to the signed-in user';
  assert not exists (select 1 from public.feature_flags where key = 'ads'), 'ads flag should be removed';
end $$;
reset role;

-- Quota: free tier gets 3 screenshots a day, then false; refunds give one back.
set role service_role;
do $$ begin
  assert public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'job_screenshot'), 'quota 1';
  assert public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'job_screenshot'), 'quota 2';
  assert public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'job_screenshot'), 'quota 3';
  assert not public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'job_screenshot'), 'BROKEN: 4th free screenshot allowed';
  perform public.refund_ai_quota('22222222-2222-2222-2222-222222222222', 'job_screenshot');
  assert public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'job_screenshot'), 'refund did not restore quota';
  assert public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'resume_tailor'), 'tailor quota 1';
  assert public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'resume_tailor'), 'tailor quota 2';
  assert public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'resume_tailor'), 'tailor quota 3';
  assert not public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'resume_tailor'), 'BROKEN: 4th free tailoring allowed';
  begin perform public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'nope'); raise exception 'BROKEN: unknown feature';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;

-- Edge Functions read user tables as service_role: it must reach every table in public.
do $$
declare missing text;
begin
  select string_agg(c.relname, ', ') into missing
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
    and not (has_table_privilege('service_role', c.oid, 'select')
         and has_table_privilege('service_role', c.oid, 'insert')
         and has_table_privilege('service_role', c.oid, 'update')
         and has_table_privilege('service_role', c.oid, 'delete'));
  assert missing is null, 'BROKEN: service_role cannot fully use: ' || missing;
end $$;

-- A table created after the migrations inherits the service_role grant (default privileges).
create table public.zz_default_priv_probe (id int);
do $$ begin
  assert has_table_privilege('service_role', 'public.zz_default_priv_probe', 'select'), 'BROKEN: new tables are not granted to service_role';
  assert not has_table_privilege('authenticated', 'public.zz_default_priv_probe', 'select'), 'BROKEN: new tables are open to authenticated by default';
end $$;
drop table public.zz_default_priv_probe;

set role service_role;
do $$ begin
  perform count(*) from public.resumes;
  perform count(*) from public.user_skills;
  perform count(*) from public.onboarding_profiles;
end $$;
reset role;

-- AI cost log: written by the service role only; the app can neither read nor write it.
set role service_role;
insert into public.ai_calls (user_id, feature, requested_model, served_model, outcome, input_tokens, output_tokens, cost_usd_micros, latency_ms)
values ('22222222-2222-2222-2222-222222222222', 'job_screenshot', 'm', 'm', 'ok', 3000, 800, 28000, 12000);
do $$ begin
  assert (select est_cost_usd from public.ai_cost_daily where feature = 'job_screenshot') = 0.028, 'ai_cost_daily total';
  begin
    insert into public.ai_calls (feature, requested_model, outcome, latency_ms) values ('x', 'm', 'great', 1);
    raise exception 'BROKEN: unknown ai_calls outcome accepted';
  exception when check_violation then null; end;
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
do $$ begin
  begin perform count(*) from public.ai_calls; raise exception 'BROKEN: app can read ai_calls';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.ai_cost_daily; raise exception 'BROKEN: app can read ai_cost_daily';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ai_calls (feature, requested_model, outcome, latency_ms) values ('x', 'm', 'ok', 1);
    raise exception 'BROKEN: app can write ai_calls';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Deleting the account unlinks its rows: what remains holds nothing personal.
delete from auth.users where id = '22222222-2222-2222-2222-222222222222';
do $$ begin
  assert (select count(*) from public.ai_calls where feature = 'job_screenshot') = 1, 'ai_calls row should survive account deletion';
  assert (select user_id from public.ai_calls where feature = 'job_screenshot') is null, 'BROKEN: ai_calls still linked to a deleted user';
end $$;
-- Typed roles: the person's own words, checked by the database too, and only counted for the owner.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.onboarding_profiles (user_id, custom_roles)
values ('11111111-1111-1111-1111-111111111111', '{Pilot,"Air Hostess / Cabin Crew",शिक्षक}')
on conflict (user_id) do update set custom_roles = excluded.custom_roles;
do $$
declare bad text[];
begin
  foreach bad slice 1 in array array[
    array[' Pilot', 'x'], array['Pilot', 'PILOT'], array['A', 'x'], array['<script>', 'x'], array['123', 'x'], array['Two  spaces', 'x']] loop
    begin
      update public.onboarding_profiles set custom_roles = case when bad[2] = 'x' then bad[1:1] else bad end
       where user_id = '11111111-1111-1111-1111-111111111111';
      raise exception 'BROKEN: custom_roles accepted %', bad;
    exception when check_violation then null; end;
  end loop;
  begin
    update public.onboarding_profiles set custom_roles = '{A1,B1,C1,D1,E1,F1}' where user_id = '11111111-1111-1111-1111-111111111111';
    raise exception 'BROKEN: more than 5 typed roles';
  exception when check_violation then null; end;
  begin
    update public.onboarding_profiles
       set interested_role_ids = '{data-analyst,accountant,copywriter,teacher-a,teacher-b,teacher-c,teacher-d,teacher-e}'
     where user_id = '11111111-1111-1111-1111-111111111111';
    raise exception 'BROKEN: more than 10 roles in all';
  exception when check_violation then null; end;
  begin perform count(*) from public.custom_role_requests; raise exception 'BROKEN: app can read custom_role_requests';
  exception when insufficient_privilege then null; end;
  assert (public.export_my_data() -> 'onboarding' -> 'custom_roles') ? 'Pilot', 'export: typed roles missing';
end $$;
reset role;
set role service_role;
do $$ begin
  assert (select people from public.custom_role_requests where role = 'pilot') = 1, 'custom_role_requests count';
end $$;
reset role;
-- Mock interviews: written only by the server (service role), read and deleted only by the owner,
-- 3 rounds a week on the free plan, deleted with the account, and part of "Download my data".
insert into auth.users (id, email, email_confirmed_at) values ('33333333-3333-3333-3333-333333333333', 'ravi@example.com', now());
set role service_role;
insert into public.interview_sessions (id, user_id, role_title, questions) values
  ('a0000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 'Data Analyst', '[{"category":"hr","text":"Tell me about yourself","lookingFor":"x"}]'),
  ('a0000000-0000-4000-8000-000000000002', '11111111-1111-1111-1111-111111111111', 'Data Analyst', '[{"category":"hr","text":"Q","lookingFor":"x"}]'),
  ('a0000000-0000-4000-8000-000000000003', '11111111-1111-1111-1111-111111111111', 'Data Analyst', '[{"category":"hr","text":"Q","lookingFor":"x"}]'),
  ('b0000000-0000-4000-8000-000000000001', '33333333-3333-3333-3333-333333333333', 'Teacher', '[{"category":"hr","text":"Q","lookingFor":"x"}]');
insert into public.interview_answers (session_id, user_id, question_index, answer, feedback, score) values
  ('a0000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 0, 'I am a commerce graduate', '{"score":70}', 70),
  ('b0000000-0000-4000-8000-000000000001', '33333333-3333-3333-3333-333333333333', 0, 'I teach maths', '{"score":60}', 60);
do $$ begin
  assert public.interview_sessions_left('11111111-1111-1111-1111-111111111111') = 0, 'free user should have 0 rounds left after 3';
  assert public.interview_sessions_left('33333333-3333-3333-3333-333333333333') = 2, 'interview rounds left';
  begin
    insert into public.interview_sessions (user_id, role_title, questions)
    values ('11111111-1111-1111-1111-111111111111', 'Data Analyst', '[{"category":"hr","text":"Q","lookingFor":"x"}]');
    raise exception 'BROKEN: a 4th free practice round this week';
  exception when raise_exception then
    if sqlerrm <> 'interview_limit' then raise; end if;
  end;
  begin
    update public.interview_answers set attempts = 4 where question_index = 0;
    raise exception 'BROKEN: more than 3 attempts at one question';
  exception when check_violation then null; end;
  begin
    update public.interview_sessions set status = 'completed' where id = 'b0000000-0000-4000-8000-000000000001';
    raise exception 'BROKEN: completed without completed_at';
  exception when check_violation then null; end;
  assert public.consume_ai_quota('33333333-3333-3333-3333-333333333333', 'interview_questions'), 'interview_questions quota';
  assert public.consume_ai_quota('33333333-3333-3333-3333-333333333333', 'interview_feedback'), 'interview_feedback quota';
end $$;
-- Sessions older than a week no longer count.
update public.interview_sessions set created_at = now() - interval '8 days' where id = 'a0000000-0000-4000-8000-000000000003';
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  assert (select count(*) from public.interview_sessions) = 3, 'owner sees their 3 rounds only';
  assert (select count(*) from public.interview_answers) = 1, 'owner sees their own answers only';
  assert public.my_interview_sessions_left() = 1, 'a round older than 7 days frees a slot';
  begin
    insert into public.interview_sessions (user_id, role_title, questions)
    values ('11111111-1111-1111-1111-111111111111', 'X', '[{"category":"hr","text":"Q","lookingFor":"x"}]');
    raise exception 'BROKEN: app created an interview round itself';
  exception when insufficient_privilege then null; end;
  begin
    update public.interview_answers set score = 100;
    raise exception 'BROKEN: app changed its own interview score';
  exception when insufficient_privilege then null; end;
  begin perform public.interview_sessions_left('33333333-3333-3333-3333-333333333333');
        raise exception 'BROKEN: app read another person''s round count';
  exception when insufficient_privilege then null; end;
  assert jsonb_array_length(public.export_my_data() -> 'mock_interviews') = 3, 'export: mock interviews missing';
  assert (select s -> 'answers' -> 0 ->> 'answer' from jsonb_array_elements(public.export_my_data() -> 'mock_interviews') s
           where s ->> 'id' = 'a0000000-0000-4000-8000-000000000001') = 'I am a commerce graduate', 'export: interview answer missing';
  delete from public.interview_sessions where id = 'b0000000-0000-4000-8000-000000000001';
  delete from public.interview_sessions where id = 'a0000000-0000-4000-8000-000000000002';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.interview_sessions where user_id = '33333333-3333-3333-3333-333333333333') = 1, 'BROKEN: deleted another person''s round';
  assert (select count(*) from public.interview_sessions where user_id = '11111111-1111-1111-1111-111111111111') = 2, 'owner can delete their round';
end $$;
delete from auth.users where id = '33333333-3333-3333-3333-333333333333';
do $$ begin
  assert (select count(*) from public.interview_sessions where user_id = '33333333-3333-3333-3333-333333333333') = 0, 'BROKEN: interview rounds outlive the account';
  assert (select count(*) from public.interview_answers where user_id = '33333333-3333-3333-3333-333333333333') = 0, 'BROKEN: interview answers outlive the account';
end $$;
\echo ALL_RLS_TESTS_PASSED
