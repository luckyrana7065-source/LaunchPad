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
-- Switching the main résumé is one step, and only for your own.
select public.set_primary_resume((select id from public.resumes where title = 'Two'));
do $$ begin
  assert (select string_agg(title, ',') from public.resumes where is_primary) = 'Two', 'BROKEN: main résumé did not switch';
end $$;
select public.set_primary_resume((select id from public.resumes where title = 'One'));
do $$ begin
  assert (select string_agg(title, ',') from public.resumes where is_primary) = 'One', 'BROKEN: main résumé did not switch back';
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
do $$ begin
  begin perform public.set_primary_resume((select id from public.resumes limit 1));
        perform public.set_primary_resume('00000000-0000-0000-0000-00000000abcd');
        raise exception 'BROKEN: set another user''s main résumé';
  exception when no_data_found then null; end;
end $$;
insert into public.resumes (title, content, is_primary) values ('Owner from session', '{}', false);
do $$ begin
  assert (select is_primary from public.resumes where title = 'Owner from session'), 'BROKEN: first résumé is not the main one';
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
  assert not public.consume_ai_quota('22222222-2222-2222-2222-222222222222', 'resume_tailor'), 'BROKEN: 3rd free tailoring in a month allowed';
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
  -- Work experience in exact months: 0 to 50 years.
  update public.onboarding_profiles set experience_months = 54, experience_level = 'y3_plus' where user_id = '11111111-1111-1111-1111-111111111111';
  assert (public.export_my_data() -> 'onboarding' ->> 'experience_months') = '54', 'export: experience months missing';
  foreach bad slice 1 in array array[array['-1'], array['601']] loop
    begin
      update public.onboarding_profiles set experience_months = bad[1]::smallint where user_id = '11111111-1111-1111-1111-111111111111';
      raise exception 'BROKEN: experience_months accepted %', bad[1];
    exception when check_violation then null; end;
  end loop;
end $$;
reset role;
set role service_role;
do $$ begin
  assert (select people from public.custom_role_requests where role = 'pilot') = 1, 'custom_role_requests count';
end $$;
reset role;
-- Mock interviews: written only by the server (service role), read and deleted only by the owner,
-- 1 round a month on the free plan, deleted with the account, and part of "Download my data".
insert into auth.users (id, email, email_confirmed_at) values ('33333333-3333-3333-3333-333333333333', 'ravi@example.com', now());
-- Three rounds for one free person need a higher limit while they are set up.
update public.ai_quota_limits set monthly_limit = 3 where feature = 'interview_questions' and tier = 'free';
set role service_role;
insert into public.interview_sessions (id, user_id, role_title, questions) values
  ('a0000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 'Data Analyst', '[{"category":"hr","text":"Tell me about yourself","lookingFor":"x"}]'),
  ('a0000000-0000-4000-8000-000000000002', '11111111-1111-1111-1111-111111111111', 'Data Analyst', '[{"category":"hr","text":"Q","lookingFor":"x"}]'),
  ('a0000000-0000-4000-8000-000000000003', '11111111-1111-1111-1111-111111111111', 'Data Analyst', '[{"category":"hr","text":"Q","lookingFor":"x"}]'),
  ('b0000000-0000-4000-8000-000000000001', '33333333-3333-3333-3333-333333333333', 'Teacher', '[{"category":"hr","text":"Q","lookingFor":"x"}]');
insert into public.interview_answers (session_id, user_id, question_index, answer, feedback, score) values
  ('a0000000-0000-4000-8000-000000000001', '11111111-1111-1111-1111-111111111111', 0, 'I am a commerce graduate', '{"score":70}', 70),
  ('b0000000-0000-4000-8000-000000000001', '33333333-3333-3333-3333-333333333333', 0, 'I teach maths', '{"score":60}', 60);
reset role;
update public.ai_quota_limits set monthly_limit = 1 where feature = 'interview_questions' and tier = 'free';
set role service_role;
do $$ begin
  assert public.interview_sessions_left('11111111-1111-1111-1111-111111111111') = 0, 'free user should have 0 rounds left after 3';
  assert public.interview_sessions_left('33333333-3333-3333-3333-333333333333') = 0, 'free plan: 1 round a month';
  begin
    insert into public.interview_sessions (user_id, role_title, questions)
    values ('11111111-1111-1111-1111-111111111111', 'Data Analyst', '[{"category":"hr","text":"Q","lookingFor":"x"}]');
    raise exception 'BROKEN: another free practice round this month';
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
-- Rounds from last month (India time) no longer count.
update public.interview_sessions set created_at = (date_trunc('month', now() at time zone 'Asia/Kolkata') - interval '1 minute') at time zone 'Asia/Kolkata'
 where user_id = '11111111-1111-1111-1111-111111111111';
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  assert (select count(*) from public.interview_sessions) = 3, 'owner sees their 3 rounds only';
  assert (select count(*) from public.interview_answers) = 1, 'owner sees their own answers only';
  assert public.my_interview_sessions_left() = 1, 'BROKEN: last month''s rounds counted this month';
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
-- Skill sprints (Phase 4): lessons are server-only (they hold quiz answers); people read their own
-- sprints, streak and badges; streaks forgive one missed day a week; a badge needs the prove level
-- passed and adds the skill to the profile; skill gaps come from open jobs and the career goal.
insert into auth.users (id, email, email_confirmed_at) values ('55555555-5555-5555-5555-555555555555', 'meera@example.com', now());
insert into public.roles (id, title, family, summary, riasec, min_education, demand_index, data_source)
values ('zz-test-role', 'Test Analyst', 'data', 'x', '{}', 1, 0.5, 'test') on conflict (id) do nothing;
insert into public.role_skills (role_id, skill_slug, importance, required) values
  ('zz-test-role', 'sql', 1, true), ('zz-test-role', 'javascript', 0.5, false) on conflict do nothing;
insert into public.onboarding_profiles (user_id, target_role_id) values ('55555555-5555-5555-5555-555555555555', 'zz-test-role');
insert into public.jobs (id, source, title, company_name, fingerprint, required_skills)
values ('66666666-6666-6666-6666-666666666666', 'user_screenshot', 'Frontend Intern', 'Beta', 'beta|frontend intern|x', '{JS}');
insert into public.user_jobs (user_id, job_id, fit_score, tracker_status, fit_breakdown) values
  ('55555555-5555-5555-5555-555555555555', '66666666-6666-6666-6666-666666666666', 50, 'interview', '{"missingRequiredSkills":["js","Underwater Basket Weaving"]}');
set role service_role;
do $$
declare
  uid uuid := '55555555-5555-5555-5555-555555555555';
  sql_id uuid := (select id from public.skills where slug = 'sql');
  js_id uuid := (select id from public.skills where slug = 'javascript');
  lid uuid;
  sid uuid;
  r jsonb;
  st jsonb;
begin
  -- Gaps: JavaScript (goal, optional 0.3 + an interview job 1.5) ranks above SQL (goal, required 1).
  assert (select array_agg(name order by weight desc) from public.skill_gaps(uid)) = array['JavaScript', 'SQL'], 'skill gaps order';
  assert (select jobs = 1 and from_goal from public.skill_gaps(uid) where skill_id = js_id), 'gap matched through an alias';

  -- Streak arithmetic on fixed days (2026-12-21 is a Monday).
  perform public.record_sprint_day(uid, '2026-12-21');
  perform public.record_sprint_day(uid, '2026-12-21');
  perform public.record_sprint_day(uid, '2026-12-22');
  assert (select current = 2 from public.user_streaks where user_id = uid), 'streak: two days in a row';
  st := public.streak_state(uid, '2026-12-24');
  assert (st ->> 'current')::int = 2 and (st ->> 'freezeAvailable')::boolean, 'streak alive with the freeze after one missed day';
  perform public.record_sprint_day(uid, '2026-12-24');
  assert (select current = 3 and freeze_used_on = '2026-12-23' from public.user_streaks where user_id = uid), 'freeze covered the missed day';
  assert (public.streak_state(uid, '2026-12-26') ->> 'current')::int = 0, 'second miss in a week breaks the streak';
  perform public.record_sprint_day(uid, '2026-12-26');
  assert (select current = 1 and longest = 3 from public.user_streaks where user_id = uid), 'streak restarts, longest kept';
  perform public.record_sprint_day(uid, '2026-12-27');
  perform public.record_sprint_day(uid, '2026-12-29');
  assert (select current = 3 from public.user_streaks where user_id = uid), 'a new week brings a new freeze';
  perform public.record_sprint_day(uid, '2026-12-20');
  assert (select last_day = '2026-12-29' from public.user_streaks where user_id = uid), 'an older day changes nothing';
  update public.user_streaks set current = 0, longest = 3, last_day = null, freeze_used_on = null where user_id = uid;

  -- A passed prove-level sprint earns the badge and adds the skill.
  insert into public.skill_lessons (skill_id, level, minutes, prompt_version, content)
  values (js_id, 2, 10, 'v1', '{"title":"x"}') returning id into lid;
  begin
    insert into public.skill_lessons (skill_id, level, minutes, prompt_version, content) values (js_id, 2, 10, 'v1', '{}');
    raise exception 'BROKEN: two cached lessons for the same skill, level and length';
  exception when unique_violation then null; end;
  -- A second version (for a retake of "Prove it") is a separate row.
  insert into public.skill_lessons (skill_id, level, minutes, prompt_version, variant, content) values (js_id, 2, 10, 'v1', 1, '{"title":"y"}');
  begin
    insert into public.skill_lessons (skill_id, level, minutes, prompt_version, variant, content) values (js_id, 2, 10, 'v1', 10, '{}');
    raise exception 'BROKEN: a lesson variant over 9';
  exception when check_violation then null; end;
  insert into public.skill_sprints (user_id, skill_id, lesson_id, level, minutes, quiz_score, task_passed)
  values (uid, js_id, lid, 2, 10, 75, true) returning id into sid;
  r := public.complete_sprint(sid, uid);
  assert not (r ->> 'badge')::boolean, 'BROKEN: badge with a quiz under 80';
  assert (r -> 'streak' ->> 'current')::int = 1 and (r -> 'streak' ->> 'doneToday')::boolean, 'finishing counts today';
  insert into public.skill_sprints (user_id, skill_id, lesson_id, level, minutes, quiz_score, task_passed)
  values (uid, js_id, lid, 2, 10, 80, true) returning id into sid;
  r := public.complete_sprint(sid, uid);
  assert (r ->> 'badge')::boolean, 'badge earned';
  assert (r -> 'streak' ->> 'current')::int = 1, 'two sprints in a day are one streak day';
  assert exists (select 1 from public.user_skills where user_id = uid and skill_id = js_id), 'badge adds the skill to the profile';
  assert not exists (select 1 from public.skill_gaps(uid) where skill_id = js_id), 'a badged skill is no longer a gap';
  r := public.complete_sprint(sid, uid);
  assert (r ->> 'badge')::boolean and (select count(*) from public.skill_badges where user_id = uid) = 1, 'finishing twice is safe';
  begin
    perform public.complete_sprint(sid, '11111111-1111-1111-1111-111111111111');
    raise exception 'BROKEN: finished someone else''s sprint';
  exception when no_data_found then null; end;
  begin
    update public.skill_sprints set task_attempts = 3 where id = sid;
    raise exception 'BROKEN: 3 task attempts';
  exception when check_violation then null; end;
  insert into public.skill_sprints (user_id, skill_id, level, minutes) values (uid, sql_id, 0, 5);
  assert not public.consume_ai_quota(uid, 'sprint_lesson'), 'BROKEN: the free plan wrote a new lesson version';
  assert public.consume_ai_quota(uid, 'sprint_task'), 'sprint task quota';
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
do $$ begin
  assert (select count(*) from public.skill_sprints) = 3, 'owner sees their sprints';
  assert (select count(*) from public.skill_badges) = 1, 'owner sees their badge';
  assert (public.my_streak() ->> 'current')::int = 1, 'my_streak';
  assert (select count(*) from public.my_skill_gaps()) = 1, 'my_skill_gaps';
  begin perform count(*) from public.skill_lessons; raise exception 'BROKEN: app read lessons (and their quiz answers)';
  exception when insufficient_privilege then null; end;
  begin update public.skill_sprints set quiz_score = 100; raise exception 'BROKEN: app changed its quiz score';
  exception when insufficient_privilege then null; end;
  begin insert into public.skill_badges (user_id, skill_id, quiz_score) values (auth.uid(), (select id from public.skills where slug = 'sql'), 100);
        raise exception 'BROKEN: app gave itself a badge';
  exception when insufficient_privilege then null; end;
  begin perform public.complete_sprint(gen_random_uuid(), auth.uid()); raise exception 'BROKEN: app called complete_sprint';
  exception when insufficient_privilege then null; end;
  begin perform public.record_sprint_day(auth.uid(), current_date); raise exception 'BROKEN: app wrote its streak';
  exception when insufficient_privilege then null; end;
  assert jsonb_array_length(public.export_my_data() -> 'skill_sprints') = 3, 'export: sprints';
  assert jsonb_array_length(public.export_my_data() -> 'skill_badges') = 1, 'export: badges';
  assert (public.export_my_data() -> 'streak' ->> 'current')::int = 1, 'export: streak';
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  assert (select count(*) from public.skill_sprints) = 0 and (select count(*) from public.skill_badges) = 0
     and (select count(*) from public.user_streaks) = 0, 'BROKEN: saw another person''s sprints, badges or streak';
end $$;
reset role;
delete from auth.users where id = '55555555-5555-5555-5555-555555555555';
do $$ begin
  assert (select count(*) from public.skill_sprints where user_id = '55555555-5555-5555-5555-555555555555') = 0
     and (select count(*) from public.skill_badges where user_id = '55555555-5555-5555-5555-555555555555') = 0
     and (select count(*) from public.user_streaks where user_id = '55555555-5555-5555-5555-555555555555') = 0,
    'BROKEN: sprint data outlives the account';
  assert (select count(*) from public.skill_lessons) = 2, 'shared lessons stay after an account is deleted';
end $$;
delete from public.skill_lessons;

-- ---------------------------------------------------------------------------
-- Skill tests: only the Edge Function reads question sets and scores attempts; a pass adds the skill.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values ('77777777-7777-7777-7777-777777777777', 'checks@example.com');
do $$
declare
  uid uuid := '77777777-7777-7777-7777-777777777777';
  cid uuid;
  aid uuid;
begin
  insert into public.skill_checks (skill_key, skill_name, prompt_version, content)
  values ('data-centric-ai', 'Data-centric AI', 'v1', '{"testable":true,"questions":[]}') returning id into cid;
  insert into public.skill_check_attempts (user_id, check_id, skill_key, skill_name, day)
  values (uid, cid, 'data-centric-ai', 'Data-centric AI', '2026-12-23') returning id into aid;
  begin
    insert into public.skill_check_attempts (user_id, check_id, skill_key, skill_name, day)
    values (uid, cid, 'data-centric-ai', 'Data-centric AI', '2026-12-23');
    raise exception 'BROKEN: two tries of one skill on one day';
  exception when unique_violation then null; end;
  begin
    update public.skill_check_attempts set score = 50 where id = aid;
    raise exception 'BROKEN: a score without submitting';
  exception when check_violation then null; end;

  -- A fail adds nothing; a second submit changes nothing.
  assert public.finish_skill_check(aid, uid, '{0,1,2,3,0,1,2,3}', 50::smallint, false), 'fail saved';
  assert not exists (select 1 from public.user_skills us join public.skills s on s.id = us.skill_id
                      where us.user_id = uid and s.name = 'Data-centric AI'), 'BROKEN: a failed test added the skill';
  assert not public.finish_skill_check(aid, uid, '{0,0,0,0,0,0,0,0}', 100::smallint, true), 'BROKEN: resubmitted a test';
  assert (select score = 50 and not passed from public.skill_check_attempts where id = aid), 'the first result stands';

  -- A pass the next day adds the skill (a private custom skill, as add_skill would).
  insert into public.skill_check_attempts (user_id, check_id, skill_key, skill_name, day)
  values (uid, cid, 'data-centric-ai', 'Data-centric AI', '2026-12-24') returning id into aid;
  assert public.finish_skill_check(aid, uid, '{0,1,2,3,0,1,2,3}', 75::smallint, true), 'pass saved';
  assert exists (select 1 from public.user_skills us join public.skills s on s.id = us.skill_id
                  where us.user_id = uid and s.name = 'Data-centric AI' and s.created_by = uid), 'a pass adds the skill';
  -- A standard skill is matched by its slug, not duplicated.
  perform public.add_skill_for(uid, 'sql');
  assert exists (select 1 from public.user_skills us join public.skills s on s.id = us.skill_id
                  where us.user_id = uid and s.slug = 'sql' and s.approved), 'add_skill_for uses the standard skill';
  assert public.consume_ai_quota(uid, 'skill_check'), 'skill test quota';
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '77777777-7777-7777-7777-777777777777', false);
do $$ begin
  assert (select count(*) from public.skill_check_attempts) = 2, 'owner sees their skill tests';
  assert jsonb_array_length(public.export_my_data() -> 'skill_tests') = 2, 'export: skill tests';
  begin perform count(*) from public.skill_checks; raise exception 'BROKEN: app read skill test answers';
  exception when insufficient_privilege then null; end;
  begin update public.skill_check_attempts set passed = true, score = 100, submitted_at = now(); raise exception 'BROKEN: app passed its own test';
  exception when insufficient_privilege then null; end;
  begin perform public.finish_skill_check(gen_random_uuid(), auth.uid(), '{0}', 100::smallint, true); raise exception 'BROKEN: app called finish_skill_check';
  exception when insufficient_privilege then null; end;
  begin perform public.add_skill_for(auth.uid(), 'Python'); raise exception 'BROKEN: app called add_skill_for';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  assert (select count(*) from public.skill_check_attempts) = 0, 'BROKEN: saw another person''s skill tests';
end $$;
reset role;
delete from auth.users where id = '77777777-7777-7777-7777-777777777777';
do $$ begin
  assert (select count(*) from public.skill_check_attempts where user_id = '77777777-7777-7777-7777-777777777777') = 0, 'BROKEN: skill tests outlive the account';
end $$;
delete from public.skill_checks;
delete from public.user_jobs where job_id = '66666666-6666-6666-6666-666666666666';
delete from public.jobs where id = '66666666-6666-6666-6666-666666666666';
delete from public.roles where id = 'zz-test-role';

-- Banners: people read only what is running now, and can't change any.
insert into public.banners (kind, title, code, link, active, starts_at, ends_at) values
  ('offer', 'Running',   'LAUNCH50', 'https://example.com', true,  now() - interval '1 day', now() + interval '1 day'),
  ('ad',    'No end',    null,       null,                  true,  now() - interval '1 day', null),
  ('ad',    'Off',       null,       null,                  false, now() - interval '1 day', null),
  ('ad',    'Not yet',   null,       null,                  true,  now() + interval '1 day', null),
  ('ad',    'Over',      null,       null,                  true,  now() - interval '2 days', now() - interval '1 day');
do $$ begin
  begin insert into public.banners (kind, title, link) values ('ad', 'Bad link', 'javascript:alert(1)'); raise exception 'BROKEN: banner link that is not https';
  exception when check_violation then null; end;
  begin insert into public.banners (kind, title, ends_at) values ('ad', 'Backwards', now() - interval '1 day'); raise exception 'BROKEN: banner ends before it starts';
  exception when check_violation then null; end;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$ begin
  assert (select array_agg(title order by title) from public.banners) = '{No end,Running}', 'only running banners are readable';
  begin insert into public.banners (kind, title) values ('ad', 'Mine'); raise exception 'BROKEN: app added a banner';
  exception when insufficient_privilege then null; end;
  begin update public.banners set title = 'Mine'; raise exception 'BROKEN: app changed a banner';
  exception when insufficient_privilege then null; end;
  begin delete from public.banners; raise exception 'BROKEN: app deleted a banner';
  exception when insufficient_privilege then null; end;
end $$;
set role anon;
do $$ begin
  begin perform count(*) from public.banners; raise exception 'BROKEN: signed-out visitor read banners';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
delete from public.banners;
\echo ALL_RLS_TESTS_PASSED
