-- Which migrations does this database already have? Only reads, changes nothing.
--   npx supabase db query --remote --read-only --file supabase/check-applied.sql
-- For a database whose migrations were run by hand, so Supabase kept no record of them. Each line
-- looks for something only that migration creates. Add a line here with each new migration.
with facts as (
  select
    -- Reads a value only when its table exists, so a missing table answers "no" instead of failing.
    case when to_regclass('public.skills') is not null then
      (xpath('/row/n/text()', query_to_xml($$select count(*) n from public.skills where source = 'standard'$$, false, true, '')))[1]::text::int end as skills,
    case when to_regclass('public.roles') is not null then
      (xpath('/row/n/text()', query_to_xml($$select count(*) n from public.roles$$, false, true, '')))[1]::text::int end as roles,
    case when to_regclass('public.plans') is not null then
      (xpath('/row/n/text()', query_to_xml($$select price_inr n from public.plans where id = 'pro_monthly'$$, false, true, '')))[1]::text::int end as price,
    case when to_regclass('public.ai_quota_limits') is not null then
      (xpath('/row/n/text()', query_to_xml($$select coalesce(max(daily_limit), 0) n from public.ai_quota_limits where feature = 'skill_check' and tier = 'free'$$, false, true, '')))[1]::text::int end as skill_check_quota,
    case when to_regclass('public.job_sources') is not null then
      (xpath('/row/n/text()', query_to_xml($$select count(*) n from public.job_sources where board = 'greenhouse' and board_token = 'stripe'$$, false, true, '')))[1]::text::int end as stripe_board
), checks (version, name, found) as (
  select v.* from facts f, lateral (values
    ('20261218000001', 'init', to_regclass('public.feature_flags') is not null and to_regclass('public.org_members') is not null),
    ('20261218000002', 'explicit_grants', has_table_privilege('authenticated', to_regclass('public.org_members'), 'select')
        and not has_function_privilege('authenticated', to_regprocedure('public.sync_profile_from_auth()'), 'execute')),
    ('20261219000001', 'onboarding_and_roles', to_regclass('public.onboarding_profiles') is not null and to_regclass('public.role_skills') is not null),
    ('20261219000002', 'seed_skills', f.skills >= 536),
    ('20261219000003', 'seed_roles', f.roles >= 41),
    ('20261219000004', 'add_skill_empty_slug_guard', (select prosrc like '%no ASCII letters%' from pg_proc where oid = to_regprocedure('public.add_skill(text,smallint)'))),
    ('20261220000001', 'resumes_and_ai_usage', to_regclass('public.resumes') is not null and to_regprocedure('public.refund_ai_quota(uuid,text)') is not null),
    ('20261221000001', 'service_role_grants', has_table_privilege('service_role', to_regclass('public.resumes'), 'insert')),
    ('20261222000001', 'ai_calls', to_regclass('public.ai_cost_daily') is not null),
    ('20261223000001', 'consent_and_data_export', to_regclass('public.policy_acceptances') is not null and to_regprocedure('public.export_my_data()') is not null),
    ('20261224000001', 'ai_feedback', to_regclass('public.ai_feedback_reasons') is not null),
    ('20261225000001', 'pro_pricing', f.price = 499 and (select prosrc not like '%2026-12-23%' from pg_proc where oid = to_regprocedure('public.current_policy_version()'))),
    ('20261226000001', 'tailor_and_job_indexes', to_regclass('public.resumes_user_target_job_idx') is not null and exists (select 1 from pg_constraint where conname = 'role_skills_skill_slug_fkey')),
    ('20261227000001', 'application_tracker', to_regprocedure('public.user_jobs_freeze_resume()') is not null),
    ('20261228000001', 'more_roles_and_custom_roles', f.roles >= 81 and to_regclass('public.custom_role_requests') is not null),
    ('20261229000001', 'mock_interviews', to_regclass('public.interview_answers') is not null),
    ('20261230000001', 'skill_sprints', to_regprocedure('public.my_skill_gaps()') is not null),
    ('20261231000001', 'resume_primary', to_regprocedure('public.resumes_first_is_primary()') is not null),
    ('20270101000001', 'lesson_variants', exists (select 1 from pg_constraint where conname = 'skill_lessons_variant_key')),
    ('20270102000001', 'skill_checks', to_regclass('public.skill_check_attempts') is not null),
    -- 15 a day, until 20270111000001 moved skill tests to a monthly limit.
    ('20270103000001', 'skill_check_quota', f.skill_check_quota >= 15 or exists (select 1 from pg_attribute where attrelid = to_regclass('public.ai_quota_limits') and attname = 'monthly_limit')),
    ('20270104000001', 'banners', to_regclass('public.banners') is not null),
    ('20270105000001', 'scale', to_regprocedure('public.my_screen(text[])') is not null and to_regprocedure('public.run_upkeep(integer)') is not null),
    ('20270106000001', 'employer_job_links', to_regclass('public.employer_job_links') is not null and to_regprocedure('public.save_public_job(uuid)') is not null),
    ('20270107000001', 'job_fit_checks', to_regprocedure('public.unlock_job_fit(uuid,uuid,boolean)') is not null),
    ('20270107000002', 'daily_job_check', to_regprocedure('public.run_job_checks()') is not null),
    ('20270108000001', 'found_jobs', exists (select 1 from pg_attribute where attrelid = 'public.jobs'::regclass and attname = 'found_by_naukriswitch')),
    ('20270109000001', 'web_payments', to_regprocedure('public.record_payment(text,text,integer)') is not null),
    ('20270109000002', 'launch_checks', not has_function_privilege('anon', to_regprocedure('public.is_pro(uuid)'), 'execute')),
    ('20270110000001', 'experience_months', exists (select 1 from pg_attribute where attrelid = 'public.onboarding_profiles'::regclass and attname = 'experience_months')),
    ('20270111000001', 'monthly_ai_limits', to_regprocedure('public.ai_spend_ok(uuid)') is not null and exists (select 1 from pg_attribute where attrelid = to_regclass('public.ai_quota_limits') and attname = 'monthly_limit')),
    ('20270112000001', 'product_insights', to_regclass('public.usage_days') is not null and to_regprocedure('public.admin_insights(integer)') is not null),
    ('20270113000001', 'job_boards', to_regclass('public.found_job_items') is not null and to_regprocedure('public.queue_found_jobs()') is not null),
    ('20270113000002', 'seed_job_sources', coalesce(f.stripe_board, 0) > 0),
    ('20270114000001', 'spread_job_board_reads', to_regprocedure('public.found_jobs_discover_calls(integer,integer)') is not null),
    ('20270114000002', 'job_board_busy', exists (select 1 from pg_constraint where conname = 'job_sources_last_error_check' and pg_get_constraintdef(oid) like '%busy%')),
    ('20270115000001', 'open_jobs_pages', to_regprocedure('public.public_jobs_count()') is not null and to_regprocedure('public.public_jobs_after(timestamptz,uuid,integer)') is not null),
    ('20270116000001', 'free_use_after_delete', to_regclass('public.free_use_holds') is not null and to_regprocedure('public.purge_free_use()') is not null),
    ('20270117000001', 'mobile_number', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'mobile_asked_at') and to_regprocedure('public.save_my_mobile(text)') is not null),
    ('20270118000001', 'aspirole_name', exists (select 1 from public.organizations where finds_jobs and name = 'Aspirole')),
    ('20270120000001', 'job_descriptions', not exists (select 1 from public.jobs where description_text ~* '^[[:space:][:punct:]]*placeholder[[:space:][:punct:]]*$')),
    ('20270121000001', 'aspirole_domain', exists (select 1 from public.organizations where website_domain = 'aspirole.com' and finds_jobs)
      and obj_description(to_regprocedure('public.admin_insights(integer)'), 'pg_proc') like '%aspirole.com/admin%'),
    ('20270122000001', 'review_account_admin', pg_get_functiondef(to_regprocedure('public.admin_insights(integer)')) like '%''admin@aspirole.com''%')
  ) as v
)
select version, name, case when coalesce(found, false) then 'yes' else 'MISSING' end as applied from checks order by version;
