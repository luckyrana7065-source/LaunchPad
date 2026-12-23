-- Skill tests: "I have this" on a job's skill gap no longer adds the skill straight away. The person
-- takes a short multiple-choice test (8 questions) and the skill is added only with 6 or more right
-- (75%). One try per skill per day; a retake gets questions they haven't answered before.
--
-- Question sets are written by the AI once per skill (by its slug) and prompt version, then shared,
-- like sprint lessons. They hold the answer key, so only the sprint-ai Edge Function (service role)
-- reads them. Attempts are scored there, and a pass adds the skill in the same transaction.

-- ---------------------------------------------------------------------------
-- AI feature: writing a skill's question set (only when it isn't cached yet).
-- ---------------------------------------------------------------------------
alter table public.ai_quota_limits drop constraint ai_quota_limits_feature_check;
alter table public.ai_quota_limits add constraint ai_quota_limits_feature_check
  check (feature in ('resume_structure', 'resume_rewrite', 'resume_summary', 'job_screenshot', 'resume_tailor', 'interview_questions', 'interview_feedback', 'sprint_lesson', 'sprint_task', 'skill_check'));

insert into public.ai_quota_limits (feature, tier, daily_limit) values
  ('skill_check', 'free', 5), ('skill_check', 'pro', 30)
on conflict (feature, tier) do update set daily_limit = excluded.daily_limit;

alter table public.ai_feedback drop constraint ai_feedback_feature_check;
alter table public.ai_feedback add constraint ai_feedback_feature_check
  check (feature in ('resume_structure', 'resume_rewrite', 'resume_summary', 'job_screenshot', 'resume_tailor', 'interview_questions', 'interview_feedback', 'sprint_lesson', 'sprint_task', 'skill_check'));

-- ---------------------------------------------------------------------------
-- Question sets: no personal data (the model only sees the skill's name).
-- ---------------------------------------------------------------------------
create table public.skill_checks (
  id             uuid primary key default gen_random_uuid(),
  -- public.skill_slug(name): "Data-centric AI" → "data-centric-ai".
  skill_key      text not null check (char_length(skill_key) between 1 and 80),
  skill_name     text not null check (char_length(skill_name) between 1 and 60),
  prompt_version text not null check (char_length(prompt_version) between 1 and 40),
  variant        smallint not null default 0 check (variant between 0 and 9),
  content        jsonb not null check (jsonb_typeof(content) = 'object'),
  created_at     timestamptz not null default now(),
  unique (skill_key, prompt_version, variant)
);

-- ---------------------------------------------------------------------------
-- Attempts: one per person, skill and day in India.
-- ---------------------------------------------------------------------------
create table public.skill_check_attempts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  check_id     uuid references public.skill_checks (id) on delete set null,
  skill_key    text not null check (char_length(skill_key) between 1 and 80),
  skill_name   text not null check (char_length(skill_name) between 1 and 60),
  day          date not null default (now() at time zone 'Asia/Kolkata')::date,
  answers      smallint[] check (cardinality(answers) between 1 and 8),
  score        smallint check (score between 0 and 100),
  passed       boolean,
  created_at   timestamptz not null default now(),
  submitted_at timestamptz,
  check ((submitted_at is null) = (score is null) and (submitted_at is null) = (passed is null)),
  unique (user_id, skill_key, day)
);
create index skill_check_attempts_user_skill_idx on public.skill_check_attempts (user_id, skill_key, created_at desc);
create index skill_check_attempts_check_idx on public.skill_check_attempts (check_id) where check_id is not null;

alter table public.skill_checks enable row level security;
alter table public.skill_check_attempts enable row level security;

create policy "read own skill checks" on public.skill_check_attempts for select to authenticated using (user_id = auth.uid());

revoke all on public.skill_checks, public.skill_check_attempts from anon, authenticated;
grant select on public.skill_check_attempts to authenticated;
grant select, insert, update, delete on public.skill_checks, public.skill_check_attempts to service_role;

-- ---------------------------------------------------------------------------
-- add_skill for a given person, for the Edge Function. Same matching as add_skill: a standard
-- skill by slug or alias, else the person's own custom skill.
-- ---------------------------------------------------------------------------
create or replace function public.add_skill_for(uid uuid, skill_name text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  clean text := regexp_replace(trim(coalesce(skill_name, '')), '\s+', ' ', 'g');
  s     text;
  sid   uuid;
begin
  if uid is null then
    raise exception 'no user' using errcode = '22023';
  end if;
  if char_length(clean) < 1 or char_length(clean) > 60
     or clean !~ '^[[:alnum:] +#./&()''-]+$' then
    raise exception 'invalid skill name' using errcode = '22023';
  end if;
  s := public.skill_slug(clean);
  if s = '' then
    raise exception 'skill name needs an English letter or number' using errcode = '22023';
  end if;

  select id into sid from public.skills
   where (slug = s or s = any (aliases) or slug = s || '~' || uid::text)
     and (approved or created_by = uid)
   order by approved desc
   limit 1;

  if sid is null then
    if (select count(*) from public.skills where created_by = uid and source = 'custom') >= 100 then
      raise exception 'custom skill limit reached' using errcode = '54000';
    end if;
    insert into public.skills (name, slug, source, approved, created_by)
    values (clean, s || '~' || uid::text, 'custom', false, uid)
    returning id into sid;
  end if;

  insert into public.user_skills (user_id, skill_id)
  values (uid, sid)
  on conflict (user_id, skill_id) do nothing;

  return sid;
end;
$$;

-- Saves a scored attempt and, on a pass, adds the skill: both or neither. False when the attempt
-- was already submitted (a second tap), so the first result stands.
create or replace function public.finish_skill_check(aid uuid, uid uuid, picked smallint[], got smallint, ok boolean)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  nm text;
begin
  update public.skill_check_attempts
     set answers = picked, score = got, passed = ok, submitted_at = now()
   where id = aid and user_id = uid and submitted_at is null
  returning skill_name into nm;
  if not found then
    return false;
  end if;
  if ok then
    perform public.add_skill_for(uid, nm);
  end if;
  return true;
end;
$$;

revoke all on function public.add_skill_for(uuid, text) from public, anon, authenticated;
revoke all on function public.finish_skill_check(uuid, uuid, smallint[], smallint, boolean) from public, anon, authenticated;
grant execute on function public.add_skill_for(uuid, text) to service_role;
grant execute on function public.finish_skill_check(uuid, uuid, smallint[], smallint, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- The data export includes skill tests (the questions themselves are shared, not personal).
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
        from public.skill_check_attempts t where t.user_id = uid), '[]'::jsonb)
  );
end $$;
