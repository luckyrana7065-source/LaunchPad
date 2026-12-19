-- How LaunchPad learns from its AI suggestions (docs/ai-feedback-loop.md).
-- Every AI answer carries a call id and the version of the instructions (prompt) that made it.
-- People rate answers (thumbs up/down with a reason) and, if usage stats are on, accepting or
-- dismissing a suggestion is counted too. A weekly job reads these numbers, drafts better
-- instructions for the weakest feature, tests them, and opens a pull request for the owner.

-- Link each AI call to its feedback and to the prompt version that produced it.
alter table public.ai_calls add column call_id uuid;
alter table public.ai_calls add column prompt_version text check (length(prompt_version) between 1 and 16);
create unique index ai_calls_call_id_idx on public.ai_calls (call_id) where call_id is not null;

-- One row per rating or accept/reject. Holds no content.
create table public.ai_feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- Cleared when the account is deleted: the counts stay, nothing links them to a person.
  user_id uuid references auth.users (id) on delete set null,
  call_id uuid not null,
  feature text not null check (feature in ('resume_structure', 'resume_rewrite', 'resume_summary', 'job_screenshot')),
  verdict text not null check (verdict in ('thumbs_up', 'thumbs_down', 'accepted', 'rejected')),
  item_index smallint check (item_index between 0 and 50),
  reason text check (reason in ('made_up', 'inaccurate', 'too_generic', 'wrong_tone', 'too_long', 'missed_details', 'other')),
  check (reason is null or verdict = 'thumbs_down')
);

create index ai_feedback_call_idx on public.ai_feedback (call_id);
create index ai_feedback_created_idx on public.ai_feedback (created_at);
create index ai_feedback_user_day_idx on public.ai_feedback (user_id, created_at) where user_id is not null;

comment on table public.ai_feedback is
  'Ratings and accept/reject of AI suggestions, by call and prompt version. No content.';

-- The person's text and the suggestion, only when they ticked "share this example".
-- Deleted with the account, and after 90 days by purge_expired_feedback_examples().
create table public.ai_feedback_examples (
  feedback_id bigint primary key references public.ai_feedback (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  example jsonb not null check (
    jsonb_typeof(example) = 'object'
    and length(coalesce(example ->> 'input', '')) <= 8000
    and length(coalesce(example ->> 'output', '')) <= 8000
  ),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days'
);

create index ai_feedback_examples_expires_idx on public.ai_feedback_examples (expires_at);

comment on table public.ai_feedback_examples is
  'Examples people chose to share with a thumbs-down. Deleted with the account or after 90 days.';

alter table public.ai_feedback enable row level security;
alter table public.ai_feedback_examples enable row level security;
-- No policies: the app writes only through submit_ai_feedback(); reading is for the service role.
revoke all on public.ai_feedback, public.ai_feedback_examples from anon, authenticated;
grant select, insert, update, delete on public.ai_feedback, public.ai_feedback_examples to service_role;

create or replace function public.submit_ai_feedback(
  p_call_id uuid,
  p_feature text,
  p_verdict text,
  p_item_index int default null,
  p_reason text default null,
  p_example jsonb default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  fid bigint;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  -- Generous for real use, small enough to stop a script flooding the numbers.
  if (select count(*) from public.ai_feedback where user_id = uid and created_at > now() - interval '1 day') >= 300 then
    raise exception 'too much feedback today' using errcode = '54000';
  end if;
  -- Only the person's own, real AI calls can be rated, so nobody can skew another feature's numbers.
  if not exists (select 1 from public.ai_calls where call_id = p_call_id and user_id = uid and feature = p_feature) then
    raise exception 'unknown ai call' using errcode = '22023';
  end if;
  if p_example is not null and p_verdict <> 'thumbs_down' then
    raise exception 'examples only with thumbs_down' using errcode = '22023';
  end if;
  insert into public.ai_feedback (user_id, call_id, feature, verdict, item_index, reason)
  values (uid, p_call_id, p_feature, p_verdict, p_item_index, p_reason)
  returning id into fid;
  if p_example is not null then
    insert into public.ai_feedback_examples (feedback_id, user_id, example)
    values (fid, uid, jsonb_build_object('input', p_example ->> 'input', 'output', p_example ->> 'output'));
  end if;
end $$;

revoke all on function public.submit_ai_feedback(uuid, text, text, int, text, jsonb) from public, anon;
grant execute on function public.submit_ai_feedback(uuid, text, text, int, text, jsonb) to authenticated;

-- Run weekly by the improvement job (service role).
create or replace function public.purge_expired_feedback_examples()
returns integer language sql security definer set search_path = public as $$
  with gone as (delete from public.ai_feedback_examples where expires_at < now() returning 1)
  select count(*)::int from gone;
$$;
revoke all on function public.purge_expired_feedback_examples() from public, anon, authenticated;
grant execute on function public.purge_expired_feedback_examples() to service_role;

-- Quality per feature and prompt version, by week. Read by the improvement job and the owner.
create view public.ai_quality_weekly
with (security_invoker = true) as
with calls as (
  select date_trunc('week', created_at)::date as week, feature, prompt_version,
         count(*) filter (where outcome = 'ok') as answers,
         count(*) filter (where outcome <> 'ok') as failed_calls
    from public.ai_calls
   where prompt_version is not null
   group by 1, 2, 3
),
fb as (
  select date_trunc('week', c.created_at)::date as week, f.feature, c.prompt_version,
         count(*) filter (where f.verdict = 'thumbs_up') as thumbs_up,
         count(*) filter (where f.verdict = 'thumbs_down') as thumbs_down,
         count(*) filter (where f.verdict = 'accepted') as accepted,
         count(*) filter (where f.verdict = 'rejected') as rejected
    from public.ai_feedback f
    join public.ai_calls c on c.call_id = f.call_id
   group by 1, 2, 3
)
select calls.week, calls.feature, calls.prompt_version, calls.answers, calls.failed_calls,
       coalesce(fb.thumbs_up, 0) as thumbs_up,
       coalesce(fb.thumbs_down, 0) as thumbs_down,
       coalesce(fb.accepted, 0) as accepted,
       coalesce(fb.rejected, 0) as rejected,
       round(fb.accepted::numeric / nullif(fb.accepted + fb.rejected, 0), 3) as accept_rate,
       round(fb.thumbs_up::numeric / nullif(fb.thumbs_up + fb.thumbs_down, 0), 3) as thumbs_up_rate
  from calls
  left join fb using (week, feature, prompt_version);

comment on view public.ai_quality_weekly is
  'Per week, feature and prompt version: answers, failures, ratings and accept rate.';

-- Reason counts per feature and prompt version (the improvement job reads these).
create view public.ai_feedback_reasons
with (security_invoker = true) as
select f.feature, c.prompt_version, f.reason, count(*) as times, max(f.created_at) as last_seen
  from public.ai_feedback f
  join public.ai_calls c on c.call_id = f.call_id
 where f.reason is not null
 group by 1, 2, 3;

revoke all on public.ai_quality_weekly, public.ai_feedback_reasons from anon, authenticated;
grant select on public.ai_quality_weekly, public.ai_feedback_reasons to service_role;

-- "Download my data" now includes the person's feedback and any examples they shared.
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
       where f.user_id = uid), '[]'::jsonb)
  );
end $$;
