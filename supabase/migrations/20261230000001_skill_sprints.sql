-- Phase 4: daily skill sprints, gentle streaks and verified skill badges.
-- The sprint-ai Edge Function writes everything here with the service role. People read their own
-- sprints, streak and badges; lessons (which hold the quiz answers) are never readable by the app.

-- ---------------------------------------------------------------------------
-- AI features: writing a lesson (only when it isn't cached yet), judging a task answer.
-- ---------------------------------------------------------------------------
alter table public.ai_quota_limits drop constraint ai_quota_limits_feature_check;
alter table public.ai_quota_limits add constraint ai_quota_limits_feature_check
  check (feature in ('resume_structure', 'resume_rewrite', 'resume_summary', 'job_screenshot', 'resume_tailor', 'interview_questions', 'interview_feedback', 'sprint_lesson', 'sprint_task'));

insert into public.ai_quota_limits (feature, tier, daily_limit) values
  ('sprint_lesson', 'free', 5),  ('sprint_lesson', 'pro', 30),
  ('sprint_task',   'free', 10), ('sprint_task',   'pro', 60)
on conflict (feature, tier) do update set daily_limit = excluded.daily_limit;

alter table public.ai_feedback drop constraint ai_feedback_feature_check;
alter table public.ai_feedback add constraint ai_feedback_feature_check
  check (feature in ('resume_structure', 'resume_rewrite', 'resume_summary', 'job_screenshot', 'resume_tailor', 'interview_questions', 'interview_feedback', 'sprint_lesson', 'sprint_task'));

-- ---------------------------------------------------------------------------
-- Lessons: written once per skill, level, length and prompt version, then shared by everyone.
-- They hold no personal data (the model only sees the skill's name).
-- ---------------------------------------------------------------------------
create table public.skill_lessons (
  id             uuid primary key default gen_random_uuid(),
  skill_id       uuid not null references public.skills (id) on delete cascade,
  level          smallint not null check (level between 0 and 2),
  minutes        smallint not null check (minutes in (5, 10, 20)),
  prompt_version text not null check (length(prompt_version) between 1 and 40),
  content        jsonb not null check (jsonb_typeof(content) = 'object'),
  created_at     timestamptz not null default now(),
  unique (skill_id, level, minutes, prompt_version)
);

-- ---------------------------------------------------------------------------
-- Sprints: one person working through one lesson.
-- ---------------------------------------------------------------------------
create table public.skill_sprints (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  skill_id       uuid not null references public.skills (id) on delete cascade,
  -- The lesson can be rewritten later (new prompt version); the sprint keeps its history.
  lesson_id      uuid references public.skill_lessons (id) on delete set null,
  level          smallint not null check (level between 0 and 2),
  minutes        smallint not null check (minutes in (5, 10, 20)),
  status         text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  quiz_answers   smallint[] check (cardinality(quiz_answers) between 1 and 5),
  quiz_score     smallint check (quiz_score between 0 and 100),
  task_answer    text check (length(task_answer) between 1 and 3000),
  task_feedback  jsonb check (jsonb_typeof(task_feedback) = 'object'),
  task_attempts  smallint not null default 0 check (task_attempts between 0 and 2),
  task_passed    boolean,
  -- The day in India the sprint was started, for streaks.
  day            date not null default (now() at time zone 'Asia/Kolkata')::date,
  created_at     timestamptz not null default now(),
  completed_at   timestamptz,
  check ((status = 'completed') = (completed_at is not null))
);
create index skill_sprints_user_created_idx on public.skill_sprints (user_id, created_at desc);
create index skill_sprints_user_skill_idx on public.skill_sprints (user_id, skill_id, level) where status = 'completed';
create index skill_sprints_lesson_idx on public.skill_sprints (lesson_id) where lesson_id is not null;

-- ---------------------------------------------------------------------------
-- Streaks: days in a row with a finished sprint. One missed day a week is forgiven (the freeze).
-- ---------------------------------------------------------------------------
create table public.user_streaks (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  current        integer not null default 0 check (current >= 0),
  longest        integer not null default 0 check (longest >= current),
  last_day       date,
  freeze_used_on date,
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Badges: earned by passing a skill's prove level (quiz 80+ and the task). One per skill.
-- ---------------------------------------------------------------------------
create table public.skill_badges (
  user_id    uuid not null references auth.users (id) on delete cascade,
  skill_id   uuid not null references public.skills (id) on delete cascade,
  sprint_id  uuid references public.skill_sprints (id) on delete set null,
  quiz_score smallint not null check (quiz_score between 0 and 100),
  earned_at  timestamptz not null default now(),
  primary key (user_id, skill_id)
);

alter table public.skill_lessons enable row level security;
alter table public.skill_sprints enable row level security;
alter table public.user_streaks enable row level security;
alter table public.skill_badges enable row level security;

create policy "read own sprints" on public.skill_sprints for select to authenticated using (user_id = auth.uid());
create policy "read own streak" on public.user_streaks for select to authenticated using (user_id = auth.uid());
create policy "read own badges" on public.skill_badges for select to authenticated using (user_id = auth.uid());

revoke all on public.skill_lessons, public.skill_sprints, public.user_streaks, public.skill_badges from anon, authenticated;
grant select on public.skill_sprints, public.user_streaks, public.skill_badges to authenticated;
grant select, insert, update, delete on public.skill_lessons, public.skill_sprints, public.user_streaks, public.skill_badges to service_role;

-- ---------------------------------------------------------------------------
-- Streak arithmetic. The streak is "alive" if the last sprint was today or yesterday, or the day
-- before yesterday with this week's freeze still unused (weeks start on Monday).
-- ---------------------------------------------------------------------------
create or replace function public.streak_freeze_free(freeze_used_on date, missed date)
returns boolean language sql immutable as $$
  select freeze_used_on is null or date_trunc('week', freeze_used_on) < date_trunc('week', missed);
$$;

-- The streak as the app shows it on a given day (nothing is written).
create or replace function public.streak_state(uid uuid, today date default (now() at time zone 'Asia/Kolkata')::date)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'current', case
                 when s.last_day is null then 0
                 when s.last_day >= today - 1 then s.current
                 when s.last_day = today - 2 and public.streak_freeze_free(s.freeze_used_on, today - 1) then s.current
                 else 0 end,
    'longest', coalesce(s.longest, 0),
    'doneToday', coalesce(s.last_day = today, false),
    'freezeAvailable', public.streak_freeze_free(s.freeze_used_on, today),
    'lastDay', s.last_day)
  from (select 1) one left join public.user_streaks s on s.user_id = uid;
$$;

create or replace function public.my_streak()
returns jsonb language sql stable security definer set search_path = public as $$
  select public.streak_state(auth.uid());
$$;

-- Counts a day with a finished sprint. Same day again: no change.
create or replace function public.record_sprint_day(uid uuid, d date)
returns void language plpgsql security definer set search_path = public as $$
declare
  s public.user_streaks;
begin
  insert into public.user_streaks (user_id) values (uid) on conflict (user_id) do nothing;
  select * into s from public.user_streaks where user_id = uid for update;
  if s.last_day is not null and d <= s.last_day then
    return;
  end if;
  if s.last_day = d - 1 then
    s.current := s.current + 1;
  elsif s.last_day = d - 2 and public.streak_freeze_free(s.freeze_used_on, d - 1) then
    s.current := s.current + 1;
    s.freeze_used_on := d - 1;
  else
    s.current := 1;
  end if;
  update public.user_streaks
     set current = s.current, longest = greatest(longest, s.current), last_day = d,
         freeze_used_on = s.freeze_used_on, updated_at = now()
   where user_id = uid;
end $$;

-- ---------------------------------------------------------------------------
-- Finishing a sprint, in one transaction: mark it done, count the day, and award the badge
-- (which also adds the skill to the person's profile, so job matches improve).
-- ---------------------------------------------------------------------------
create or replace function public.complete_sprint(sid uuid, uid uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  sp public.skill_sprints;
  earned boolean := false;
begin
  select * into sp from public.skill_sprints where id = sid and user_id = uid for update;
  if not found then
    raise exception 'sprint_not_found' using errcode = 'P0002';
  end if;
  if sp.status = 'in_progress' then
    update public.skill_sprints set status = 'completed', completed_at = now() where id = sid;
    perform public.record_sprint_day(uid, (now() at time zone 'Asia/Kolkata')::date);
  end if;
  if sp.level >= 2 and coalesce(sp.quiz_score, 0) >= 80 and sp.task_passed is true then
    insert into public.skill_badges (user_id, skill_id, sprint_id, quiz_score)
    values (uid, sp.skill_id, sid, sp.quiz_score)
    on conflict (user_id, skill_id) do nothing;
    insert into public.user_skills (user_id, skill_id) values (uid, sp.skill_id)
    on conflict (user_id, skill_id) do nothing;
    earned := exists (select 1 from public.skill_badges where user_id = uid and skill_id = sp.skill_id and sprint_id = sid);
  end if;
  return jsonb_build_object('streak', public.streak_state(uid), 'badge', earned, 'level', sp.level);
end $$;

-- ---------------------------------------------------------------------------
-- Skill gaps: what to learn next. Skills the person's open applications ask for and they lack
-- (an interview coming up counts more), plus their career goal's skills. Best first.
-- ---------------------------------------------------------------------------
create or replace function public.skill_gaps(uid uuid)
returns table (skill_id uuid, name text, from_goal boolean, jobs integer, weight numeric)
language sql stable security definer set search_path = public as $$
  with job_missing as (
    select k.id as skill_id,
           count(distinct uj.job_id)::int as jobs,
           sum(case when uj.tracker_status = 'interview' then 1.5 else 1.0 end) as w
      from public.user_jobs uj
      cross join lateral jsonb_array_elements_text(coalesce(uj.fit_breakdown -> 'missingRequiredSkills', '[]'::jsonb)) as m(skill)
      join public.skills k
        on k.approved and (k.slug = public.skill_slug(m.skill)
           or exists (select 1 from unnest(k.aliases) a where public.skill_slug(a) = public.skill_slug(m.skill)))
     where uj.user_id = uid and uj.tracker_status in ('saved', 'applied', 'assessment', 'interview')
     group by k.id
  ),
  goal as (
    select k.id as skill_id, rs.importance * (case when rs.required then 1.0 else 0.6 end) as w
      from public.onboarding_profiles op
      join public.role_skills rs on rs.role_id = op.target_role_id
      join public.skills k on k.slug = rs.skill_slug and k.approved
     where op.user_id = uid
  ),
  combined as (
    select coalesce(j.skill_id, g.skill_id) as skill_id,
           g.skill_id is not null as from_goal,
           coalesce(j.jobs, 0) as jobs,
           coalesce(j.w, 0) + coalesce(g.w, 0) as weight
      from job_missing j full join goal g on g.skill_id = j.skill_id
  )
  select c.skill_id, k.name, c.from_goal, c.jobs, round(c.weight, 2)
    from combined c join public.skills k on k.id = c.skill_id
   where not exists (select 1 from public.user_skills us where us.user_id = uid and us.skill_id = c.skill_id)
     and not exists (select 1 from public.skill_badges b where b.user_id = uid and b.skill_id = c.skill_id)
   order by c.weight desc, k.name
   limit 10;
$$;

create or replace function public.my_skill_gaps()
returns table (skill_id uuid, name text, from_goal boolean, jobs integer, weight numeric)
language sql stable security definer set search_path = public as $$
  select * from public.skill_gaps(auth.uid());
$$;

revoke execute on function public.streak_state(uuid, date), public.record_sprint_day(uuid, date),
  public.complete_sprint(uuid, uuid), public.skill_gaps(uuid) from public, anon, authenticated;
grant execute on function public.streak_state(uuid, date), public.record_sprint_day(uuid, date),
  public.complete_sprint(uuid, uuid), public.skill_gaps(uuid) to service_role;
revoke execute on function public.my_streak(), public.my_skill_gaps() from public, anon;
grant execute on function public.my_streak(), public.my_skill_gaps() to authenticated;

-- ---------------------------------------------------------------------------
-- "Download my data" now includes sprints, the streak and badges.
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
       where b.user_id = uid), '[]'::jsonb)
  );
end $$;
