-- Phase 3: mock interviews.
-- The interview-ai Edge Function writes sessions and answers with the service role; people can
-- read and delete their own, never write them, so a score always comes from the feedback.

-- ---------------------------------------------------------------------------
-- AI features: questions for a round, feedback on one answer.
-- ---------------------------------------------------------------------------
alter table public.ai_quota_limits drop constraint ai_quota_limits_feature_check;
alter table public.ai_quota_limits add constraint ai_quota_limits_feature_check
  check (feature in ('resume_structure', 'resume_rewrite', 'resume_summary', 'job_screenshot', 'resume_tailor', 'interview_questions', 'interview_feedback'));

-- The weekly round limit below is what people feel; these daily caps only stop runaway use.
insert into public.ai_quota_limits (feature, tier, daily_limit) values
  ('interview_questions', 'free', 3),  ('interview_questions', 'pro', 20),
  ('interview_feedback',  'free', 30), ('interview_feedback',  'pro', 200)
on conflict (feature, tier) do update set daily_limit = excluded.daily_limit;

alter table public.ai_feedback drop constraint ai_feedback_feature_check;
alter table public.ai_feedback add constraint ai_feedback_feature_check
  check (feature in ('resume_structure', 'resume_rewrite', 'resume_summary', 'job_screenshot', 'resume_tailor', 'interview_questions', 'interview_feedback'));

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.interview_sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  -- The job practised for; the round stays if the job is removed.
  job_id        uuid references public.jobs (id) on delete set null,
  role_title    text not null check (length(role_title) between 1 and 120),
  company       text check (length(company) <= 120),
  questions     jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 10),
  status        text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  overall_score smallint check (overall_score between 0 and 100),
  debrief       jsonb,
  created_at    timestamptz not null default now(),
  completed_at  timestamptz,
  check ((status = 'completed') = (completed_at is not null))
);
create index interview_sessions_user_created_idx on public.interview_sessions (user_id, created_at desc);
create index interview_sessions_job_idx on public.interview_sessions (job_id) where job_id is not null;

create table public.interview_answers (
  session_id     uuid not null references public.interview_sessions (id) on delete cascade,
  user_id        uuid not null references auth.users (id) on delete cascade,
  question_index smallint not null check (question_index between 0 and 9),
  answer         text not null check (length(answer) between 1 and 3000),
  feedback       jsonb not null check (jsonb_typeof(feedback) = 'object'),
  score          smallint not null check (score between 0 and 100),
  attempts       smallint not null default 1 check (attempts between 1 and 3),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (session_id, question_index)
);
create index interview_answers_user_idx on public.interview_answers (user_id);
create trigger interview_answers_touch before update on public.interview_answers
  for each row execute function public.touch_updated_at();

alter table public.interview_sessions enable row level security;
alter table public.interview_answers enable row level security;

create policy "read own interview sessions" on public.interview_sessions for select to authenticated using (user_id = auth.uid());
create policy "delete own interview sessions" on public.interview_sessions for delete to authenticated using (user_id = auth.uid());
create policy "read own interview answers" on public.interview_answers for select to authenticated using (user_id = auth.uid());

revoke all on public.interview_sessions, public.interview_answers from anon, authenticated;
grant select, delete on public.interview_sessions to authenticated;
grant select on public.interview_answers to authenticated;
grant select, insert, update, delete on public.interview_sessions, public.interview_answers to service_role;

-- ---------------------------------------------------------------------------
-- Weekly round limit: free 3, Pro 30 (abuse cap) per rolling 7 days.
-- ---------------------------------------------------------------------------
create or replace function public.interview_sessions_left(uid uuid)
returns integer language sql stable security definer set search_path = public as $$
  select greatest(
    (case when public.is_pro(uid) then 30 else 3 end)
      - (select count(*)::int from public.interview_sessions
          where user_id = uid and created_at > now() - interval '7 days'),
    0);
$$;

-- For the app: how many rounds the signed-in person has left this week.
create or replace function public.my_interview_sessions_left()
returns integer language sql stable security definer set search_path = public as $$
  select public.interview_sessions_left(auth.uid());
$$;

-- Enforced on insert too, so two rounds started at once can't both slip past the check.
create or replace function public.enforce_interview_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('interview:' || new.user_id::text));
  if public.interview_sessions_left(new.user_id) <= 0 then
    raise exception 'interview_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger interview_sessions_limit before insert on public.interview_sessions
  for each row execute function public.enforce_interview_limit();

revoke execute on function public.interview_sessions_left(uuid) from public, anon, authenticated;
grant execute on function public.interview_sessions_left(uuid) to service_role;
revoke execute on function public.my_interview_sessions_left() from public, anon;
grant execute on function public.my_interview_sessions_left() to authenticated;
revoke execute on function public.enforce_interview_limit() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- "Download my data" now includes mock interviews.
-- ---------------------------------------------------------------------------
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
        from public.interview_sessions s where s.user_id = uid), '[]'::jsonb)
  );
end $$;
