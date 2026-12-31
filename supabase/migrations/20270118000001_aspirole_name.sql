-- The product is now called Aspirole (owner, 2026-12-31; docs/DECISIONS.md). Two places in the
-- database carry the name:
--   1. "Download my data": its format line says Aspirole. As in 20270116000001_free_use_after_delete.sql,
--      with only the format changed.
--   2. The house account (the verified company at naukriswitch.com that adds the jobs found on company
--      job boards) is named Aspirole in the employer portal and the admin pages. Job seekers never see
--      it: found jobs show under the company's own name. Its domain stays naukriswitch.com, where the
--      site still is.
-- Earlier migrations keep the old name in their comments: they are already applied.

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
    'format', 'Aspirole data export v1',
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
        from public.usage_days d where d.user_id = uid), '[]'::jsonb),
    'free_uses_carried', coalesce((
      select jsonb_agg(jsonb_build_object('month', c.month, 'interview_rounds', c.interview_rounds,
                                          'ai_spend_usd_micros', c.ai_spend_usd_micros) order by c.month)
        from public.free_use_carried c where c.user_id = uid), '[]'::jsonb)
  );
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

update public.organizations set name = 'Aspirole'
 where website_domain = 'naukriswitch.com' and finds_jobs and name is distinct from 'Aspirole';
