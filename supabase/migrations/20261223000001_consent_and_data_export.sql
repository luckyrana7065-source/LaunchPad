-- Privacy basics (DPDP Act 2023): a record of each person agreeing to the privacy notice
-- and terms, and a "Download my data" export.

-- The version of the privacy notice + terms the app currently shows. Bump it here and in
-- src/features/legal/version.ts together when either document changes; everyone is then
-- asked to agree again.
create or replace function public.current_policy_version()
returns text language sql immutable as $$ select '2026-12-23' $$;

-- Append-only history: one row per agreement, never edited or deleted by the app.
create table public.policy_acceptances (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  policy_version text not null check (length(policy_version) between 1 and 20),
  -- The person confirmed they are 18 or older.
  adult_confirmed boolean not null check (adult_confirmed),
  accepted_at timestamptz not null default now()
);

comment on table public.policy_acceptances is
  'Each time a person agreed to the privacy notice and terms (version, time, 18+ confirmation).';

create index policy_acceptances_user_idx on public.policy_acceptances (user_id, accepted_at desc);

alter table public.policy_acceptances enable row level security;
create policy "policy acceptances: read own" on public.policy_acceptances
  for select using (user_id = auth.uid());
-- Rows are written only by accept_policies(), so the version and time can't be made up.
revoke all on public.policy_acceptances from anon, authenticated;
grant select on public.policy_acceptances to authenticated;
grant select, insert, update, delete on public.policy_acceptances to service_role;

-- Latest version each person agreed to, on their profile, so the app knows whether to ask.
alter table public.profiles add column policy_version text;
alter table public.profiles add column policy_accepted_at timestamptz;
-- (profiles UPDATE is limited to a few columns for clients; these two are not among them.)

create or replace function public.accept_policies(p_version text, p_adult boolean)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  at timestamptz := now();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_version is distinct from public.current_policy_version() then
    raise exception 'outdated policy version' using errcode = '22023';
  end if;
  if p_adult is not true then
    raise exception 'must confirm 18 or older' using errcode = '22023';
  end if;
  insert into public.policy_acceptances (user_id, policy_version, adult_confirmed, accepted_at)
  values (uid, p_version, true, at);
  update public.profiles set policy_version = p_version, policy_accepted_at = at where id = uid;
  return at;
end $$;

revoke all on function public.accept_policies(text, boolean) from public, anon;
grant execute on function public.accept_policies(text, boolean) to authenticated;

-- "Download my data": everything stored about the signed-in person, as one JSON document.
-- Security definer so it can include rows the app itself can't read (AI usage counts),
-- always filtered to auth.uid(). Employer-side tables are not included (no employer data yet).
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
        from public.ai_calls c where c.user_id = uid), '[]'::jsonb)
  );
end $$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
