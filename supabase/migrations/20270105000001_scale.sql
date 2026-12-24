-- Ready for a million people (docs/scaling.md has the measurements). Nothing here costs money.
--
--  1. Skill gaps ......... the slowest question the app asks, answered through indexes
--  2. Indexes ............ for every foreign key whose table grows
--  3. Access rules ....... who is asking is worked out once per question, not once per row
--  4. Skills ............. found through indexes; a double tap can't fail or pass the limit
--  5. Résumés ............ two created at once can't pass the limit or both be the main one
--  6. my_screen .......... everything a screen shows, in one request
--  7. Catalogue versions . the phone keeps careers and skills until they change
--  8. Left-overs ......... a job post or private skill nobody has any more is deleted
--  9. AI log ............. daily totals are kept for ever, single requests for 90 days
-- 10. AI leases .......... something shared is written by the AI once, however many ask at once
--
-- Works with app versions from before it, and is safe to run twice.

-- ---------------------------------------------------------------------------
-- 1. Skill gaps: the same answer as before. Each missing skill is looked up by its slug or alias
--    through an index, instead of comparing it with every skill there is. PL/pgSQL keeps the plan
--    between calls; a plain SQL function is planned again every time (three times slower here).
-- ---------------------------------------------------------------------------
create or replace function public.skill_gaps(uid uuid)
returns table (skill_id uuid, name text, from_goal boolean, jobs integer, weight numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  return query
  with missing as (
    select uj.job_id, uj.tracker_status, public.skill_slug(m.skill) as slug
      from public.user_jobs uj
      cross join lateral jsonb_array_elements_text(coalesce(uj.fit_breakdown -> 'missingRequiredSkills', '[]'::jsonb)) as m(skill)
     where uj.user_id = uid and uj.tracker_status in ('saved', 'applied', 'assessment', 'interview')
  ),
  named as (
    select s.slug, k.id
      from (select distinct slug from missing) s
      cross join lateral (
        select id from public.skills where slug = s.slug and approved
        union
        select id from public.skills where aliases @> array[s.slug] and approved
      ) k
  ),
  job_missing as (
    select n.id as skill_id,
           count(distinct m.job_id)::int as jobs,
           sum(case when m.tracker_status = 'interview' then 1.5 else 1.0 end) as w
      from missing m join named n on n.slug = m.slug
     group by n.id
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
end $$;

-- Aliases are compared as slugs, so they are stored as slugs, however they were typed.
create or replace function public.skills_slug_aliases()
returns trigger language plpgsql set search_path = public as $$
begin
  new.aliases := array(select slug from (select public.skill_slug(a) as slug, min(i) as i from unnest(new.aliases) with ordinality t(a, i) group by 1) x
                        where slug <> '' order by i);
  return new;
end $$;
revoke all on function public.skills_slug_aliases() from public, anon, authenticated;
drop trigger if exists skills_slug_aliases on public.skills;
create trigger skills_slug_aliases before insert or update of aliases on public.skills
  for each row when (new.aliases <> '{}') execute function public.skills_slug_aliases();

-- ---------------------------------------------------------------------------
-- 2. Indexes. Without one on the referring column, deleting a single row (an account, a job, a
--    skill) reads the whole referring table. rls_test.sql fails when a new foreign key lacks one.
-- ---------------------------------------------------------------------------
-- The person's own jobs, newest first: a new posting is compared with them.
create index if not exists jobs_submitted_by_idx on public.jobs (submitted_by, created_at desc) where submitted_by is not null;
create index if not exists jobs_organization_idx on public.jobs (organization_id) where organization_id is not null;
create index if not exists skills_created_by_idx on public.skills (created_by) where created_by is not null;
create index if not exists skills_mapped_to_idx on public.skills (mapped_to) where mapped_to is not null;
create index if not exists user_jobs_job_idx on public.user_jobs (job_id);
create index if not exists user_skills_skill_idx on public.user_skills (skill_id);
create index if not exists resumes_target_job_idx on public.resumes (target_job_id) where target_job_id is not null;
create index if not exists skill_sprints_skill_idx on public.skill_sprints (skill_id);
create index if not exists skill_badges_skill_idx on public.skill_badges (skill_id);
create index if not exists skill_badges_sprint_idx on public.skill_badges (sprint_id) where sprint_id is not null;
create index if not exists ai_feedback_examples_user_idx on public.ai_feedback_examples (user_id);
create index if not exists organizations_created_by_idx on public.organizations (created_by) where created_by is not null;
create index if not exists org_members_user_idx on public.org_members (user_id);

-- Tidy up after 2–5% of a big table has changed, instead of the default 20% (millions of rows).
alter table public.ai_calls set (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.02);
alter table public.ai_usage set (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.05);
alter table public.jobs set (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.05);
alter table public.user_jobs set (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.05);
alter table public.resumes set (autovacuum_vacuum_scale_factor = 0.05, autovacuum_analyze_scale_factor = 0.05);

-- ---------------------------------------------------------------------------
-- 3. Access rules: the same rules. `(select auth.uid())` is worked out once per question; a bare
--    `auth.uid()` once per row. Rules about people's own rows apply to signed-in people only.
-- ---------------------------------------------------------------------------
alter policy "profiles: read own" on public.profiles to authenticated using (id = (select auth.uid()));
alter policy "profiles: update own" on public.profiles to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Signed-out visitors read the approved list too.
alter policy "skills: read approved or own custom" on public.skills using (approved or created_by = (select auth.uid()));
alter policy "user_skills: own rows" on public.user_skills to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy "organizations: members read" on public.organizations to authenticated
  using ((select public.is_feature_enabled('employer_portal')) and public.is_org_member(id));
alter policy "org_members: members read" on public.org_members to authenticated
  using ((select public.is_feature_enabled('employer_portal')) and public.is_org_member(org_id));
alter policy "jobs: linked, public, or own org" on public.jobs to authenticated using (
  exists (select 1 from public.user_jobs uj where uj.job_id = jobs.id and uj.user_id = (select auth.uid()))
  or (is_public and status = 'active')
  or (organization_id is not null and (select public.is_feature_enabled('employer_portal')) and public.is_org_member(organization_id))
);
alter policy "user_jobs: own rows" on public.user_jobs to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy "consents: own rows" on public.candidate_consents to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy "subscriptions: read own" on public.subscriptions to authenticated using (user_id = (select auth.uid()));
alter policy "onboarding: own row" on public.onboarding_profiles to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy "resumes: own rows" on public.resumes to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter policy "policy acceptances: read own" on public.policy_acceptances to authenticated using (user_id = (select auth.uid()));
alter policy "read own interview sessions" on public.interview_sessions using (user_id = (select auth.uid()));
alter policy "delete own interview sessions" on public.interview_sessions using (user_id = (select auth.uid()));
alter policy "read own interview answers" on public.interview_answers using (user_id = (select auth.uid()));
alter policy "read own sprints" on public.skill_sprints using (user_id = (select auth.uid()));
alter policy "read own streak" on public.user_streaks using (user_id = (select auth.uid()));
alter policy "read own badges" on public.skill_badges using (user_id = (select auth.uid()));
alter policy "read own skill checks" on public.skill_check_attempts using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 4. Skills: one place that finds a skill by name or creates the person's own. Used by add_skill
--    (the app) and add_skill_for (a passed skill test).
-- ---------------------------------------------------------------------------
create or replace function public.resolve_skill(uid uuid, skill_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  clean text := regexp_replace(trim(coalesce(skill_name, '')), '\s+', ' ', 'g');
  s     text;
  own   text;  -- the slug of this person's own skill, until it is approved for everyone
  sid   uuid;
begin
  if char_length(clean) < 1 or char_length(clean) > 60 or clean !~ '^[[:alnum:] +#./&()''-]+$' then
    raise exception 'invalid skill name' using errcode = '22023';
  end if;
  s := public.skill_slug(clean);
  -- Names with no English letter or digit would all share the same empty slug.
  if s = '' then
    raise exception 'skill name needs an English letter or number' using errcode = '22023';
  end if;
  own := s || '~' || uid::text;

  -- An approved skill first, and its own name before another skill's alias. Two lookups, because
  -- "slug or alias" in one can't use both indexes.
  select k.id into sid from (
    select id, approved, true as by_name from public.skills where slug in (s, own) and (approved or created_by = uid)
    union all
    select id, approved, false from public.skills where aliases @> array[s] and (approved or created_by = uid)
  ) k order by k.approved desc, k.by_name desc limit 1;
  if sid is not null then
    return sid;
  end if;

  -- One at a time per person, so two taps at once make one skill and neither passes the limit.
  perform pg_advisory_xact_lock(hashtext('skill:' || uid::text));
  if (select count(*) from public.skills where created_by = uid and source = 'custom') >= 100
     and not exists (select 1 from public.skills where slug = own) then
    raise exception 'custom skill limit reached' using errcode = '54000';
  end if;
  insert into public.skills (name, slug, source, approved, created_by)
  values (clean, own, 'custom', false, uid)
  on conflict (slug) do nothing;
  select id into sid from public.skills where slug = own;
  return sid;
end $$;
revoke all on function public.resolve_skill(uuid, text) from public, anon, authenticated;
grant execute on function public.resolve_skill(uuid, text) to service_role;

create or replace function public.add_skill(skill_name text, level smallint default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  sid uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  sid := public.resolve_skill(auth.uid(), skill_name);  -- refuses names with no ASCII letters or digits
  insert into public.user_skills (user_id, skill_id, proficiency)
  values (auth.uid(), sid, level)
  on conflict (user_id, skill_id) do update set proficiency = excluded.proficiency;
  return sid;
end $$;

create or replace function public.add_skill_for(uid uuid, skill_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  sid uuid;
begin
  if uid is null then
    raise exception 'no user' using errcode = '22023';
  end if;
  sid := public.resolve_skill(uid, skill_name);
  insert into public.user_skills (user_id, skill_id)
  values (uid, sid)
  on conflict (user_id, skill_id) do nothing;
  return sid;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Résumés: one at a time per person. Two created at the same moment both counted the résumés
--    from before either (passing the limit), or both became the main one (and one failed).
-- ---------------------------------------------------------------------------
create or replace function public.resumes_first_is_primary()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('resume:' || new.user_id::text));
  if not new.is_primary and not exists (select 1 from public.resumes where user_id = new.user_id and is_primary) then
    new.is_primary := true;
  end if;
  return new;
end $$;

create or replace function public.enforce_resume_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  n int;
  cap int := case when public.is_pro(new.user_id) then 20 else 3 end;
begin
  perform pg_advisory_xact_lock(hashtext('resume:' || new.user_id::text));
  select count(*) into n from public.resumes where user_id = new.user_id;
  if n >= cap then
    raise exception 'resume limit reached' using errcode = 'P0001', hint = 'resume_limit';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Catalogue versions (before my_screen, which reads them): when careers and skills last changed.
--    The phone keeps both lists and downloads one again only when its time here is a different one.
-- ---------------------------------------------------------------------------
create table if not exists public.catalog_versions (
  name       text primary key check (name in ('roles', 'skills')),
  changed_at timestamptz not null default now()
);
insert into public.catalog_versions (name) values ('roles'), ('skills') on conflict (name) do nothing;
alter table public.catalog_versions enable row level security;
drop policy if exists "catalogue versions: readable" on public.catalog_versions;
create policy "catalogue versions: readable" on public.catalog_versions for select using (true);
revoke all on public.catalog_versions from anon, authenticated;
grant select on public.catalog_versions to anon, authenticated;
grant select, insert, update, delete on public.catalog_versions to service_role;

-- Fires for each row changed, and writes once per transaction: now() stays the same all through it.
create or replace function public.catalog_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.catalog_versions set changed_at = now() where name = tg_argv[0] and changed_at <> now();
  return null;
end $$;
revoke all on function public.catalog_changed() from public, anon, authenticated;

drop trigger if exists roles_catalog_changed on public.roles;
create trigger roles_catalog_changed after insert or update or delete on public.roles
  for each row execute function public.catalog_changed('roles');
drop trigger if exists role_skills_catalog_changed on public.role_skills;
create trigger role_skills_catalog_changed after insert or update or delete on public.role_skills
  for each row execute function public.catalog_changed('roles');
-- Approved skills only: people add private ones all day, and those aren't in the list.
drop trigger if exists skills_catalog_added on public.skills;
create trigger skills_catalog_added after insert on public.skills
  for each row when (new.approved) execute function public.catalog_changed('skills');
drop trigger if exists skills_catalog_changed on public.skills;
create trigger skills_catalog_changed after update on public.skills
  for each row when ((old.approved or new.approved) and old.* is distinct from new.*) execute function public.catalog_changed('skills');
drop trigger if exists skills_catalog_removed on public.skills;
create trigger skills_catalog_removed after delete on public.skills
  for each row when (old.approved) execute function public.catalog_changed('skills');
-- A career shows the names of its skills.
drop trigger if exists skills_renamed on public.skills;
create trigger skills_renamed after update of name, slug on public.skills
  for each row when (old.approved and (old.name, old.slug) is distinct from (new.name, new.slug)) execute function public.catalog_changed('roles');

-- ---------------------------------------------------------------------------
-- 6. my_screen: the parts a screen asks for, in one request instead of one each. Every part has
--    the shape the app gets when it reads the table directly, so both ways share one reader.
--    Runs as the person asking: the access rules above decide what they see. A part this version
--    doesn't know is left out, and the app then reads it directly.
-- ---------------------------------------------------------------------------
create or replace function public.my_screen(parts text[])
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare
  me  uuid := auth.uid();
  res jsonb := '{}'::jsonb;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  if 'goal' = any (parts) then
    res := res || jsonb_build_object('goal', (
      select to_jsonb(x) from (
        select o.target_role_id, o.daily_minutes, (select jsonb_build_object('title', r.title) from public.roles r where r.id = o.target_role_id) as roles
          from public.onboarding_profiles o where o.user_id = me) x));
  end if;

  -- What careers are ranked by: the quiz answers and the person's skills.
  if 'fit' = any (parts) then
    res := res || jsonb_build_object('fit', jsonb_build_object(
      'answers', (
        select to_jsonb(x) from (
          select riasec_scores, riasec_swipes, work_values, education_level, experience_level, interested_role_ids
            from public.onboarding_profiles where user_id = me) x),
      'skills', coalesce((
        select jsonb_agg(jsonb_build_object('skills', jsonb_build_object('slug', k.slug)))
          from public.user_skills u join public.skills k on k.id = u.skill_id where u.user_id = me), '[]'::jsonb)));
  end if;

  if 'jobs' = any (parts) then
    res := res || jsonb_build_object('jobs', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select u.job_id, u.fit_score, u.fit_breakdown ->> 'formulaVersion' as fit_version, u.tracker_status, u.created_at,
               u.applied_at, u.next_followup_at, u.interview_dates, u.applied_resume_id,
               (select to_jsonb(j) from (
                  select id, title, company_name, location, deadline, created_at from public.jobs where id = u.job_id) j) as jobs
          from public.user_jobs u where u.user_id = me order by u.created_at desc limit 200) x), '[]'::jsonb));
  end if;

  -- Without the résumé itself: a list shows its name and headline, and opening one reads the rest.
  if 'resumes' = any (parts) then
    res := res || jsonb_build_object('resumes', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.is_primary desc, x.updated_at desc) from (
        select id, title, template, content ->> 'headline' as headline, content -> 'contact' ->> 'fullName' as full_name,
               target_role_id, target_job_id, ats_score, is_primary, created_at, updated_at
          from public.resumes where user_id = me) x), '[]'::jsonb));
  end if;

  if 'streak' = any (parts) then
    res := res || jsonb_build_object('streak', public.my_streak());
  end if;

  if 'gaps' = any (parts) then
    res := res || jsonb_build_object('gaps', coalesce((select jsonb_agg(to_jsonb(g)) from public.my_skill_gaps() g), '[]'::jsonb));
  end if;

  if 'badges' = any (parts) then
    res := res || jsonb_build_object('badges', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.earned_at desc) from (
        select b.skill_id, b.earned_at, (select jsonb_build_object('name', k.name) from public.skills k where k.id = b.skill_id) as skills
          from public.skill_badges b where b.user_id = me) x), '[]'::jsonb));
  end if;

  if 'sprints' = any (parts) then
    res := res || jsonb_build_object('sprints', coalesce((
      select jsonb_agg(to_jsonb(x) - 'created_at' order by x.created_at desc) from (
        select p.id, p.skill_id, p.level, p.minutes, p.status, p.day, p.created_at,
               (select jsonb_build_object('name', k.name) from public.skills k where k.id = p.skill_id) as skills
          from public.skill_sprints p where p.user_id = me order by p.created_at desc limit 100) x), '[]'::jsonb));
  end if;

  if 'interviews' = any (parts) then
    res := res || jsonb_build_object('interviews', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select id, role_title, company, status, overall_score, created_at
          from public.interview_sessions where user_id = me order by created_at desc limit 20) x), '[]'::jsonb));
  end if;

  if 'interviewsLeft' = any (parts) then
    res := res || jsonb_build_object('interviewsLeft', public.my_interview_sessions_left());
  end if;

  if 'banners' = any (parts) then
    res := res || jsonb_build_object('banners', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.priority desc) from (
        select id, kind, title, body, sponsor, code, link, starts_at, priority from public.banners order by priority desc limit 20) x), '[]'::jsonb));
  end if;

  if 'catalog' = any (parts) then
    res := res || jsonb_build_object('catalog', (select jsonb_object_agg(name, changed_at) from public.catalog_versions));
  end if;

  return res;
end $$;
revoke all on function public.my_screen(text[]) from public, anon;
grant execute on function public.my_screen(text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Left-overs. Removing a job, or deleting an account, used to leave the job post behind, and a
--    deleted account its private skills. Nobody could see them, they only piled up, and the
--    privacy notice promises that a deleted account's data goes at once.
-- ---------------------------------------------------------------------------
create or replace function public.drop_unused_job(job uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- Lock the job first. Someone saving it at this moment holds it, so we wait and then see them.
  perform 1 from public.jobs where id = job and source <> 'employer_posted' and not is_public for update;
  if not found then
    return;
  end if;
  -- Kept while a tailored résumé or a practice round belongs to it: adding the post again finds them.
  if exists (select 1 from public.user_jobs where job_id = job)
     or exists (select 1 from public.resumes where target_job_id = job)
     or exists (select 1 from public.interview_sessions where job_id = job) then
    return;
  end if;
  delete from public.jobs where id = job;
end $$;

create or replace function public.job_link_gone()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'resumes' then
    perform public.drop_unused_job(old.target_job_id);
  else
    perform public.drop_unused_job(old.job_id);
  end if;
  return null;
end $$;

create or replace function public.drop_ownerless_skill()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.skills where id = new.id and source = 'custom' and not approved and created_by is null;
  return null;
end $$;
revoke all on function public.drop_unused_job(uuid), public.job_link_gone(), public.drop_ownerless_skill() from public, anon, authenticated;

drop trigger if exists user_jobs_link_gone on public.user_jobs;
create trigger user_jobs_link_gone after delete on public.user_jobs
  for each row execute function public.job_link_gone();
drop trigger if exists resumes_link_gone on public.resumes;
create trigger resumes_link_gone after delete on public.resumes
  for each row when (old.target_job_id is not null) execute function public.job_link_gone();
drop trigger if exists resumes_link_moved on public.resumes;
create trigger resumes_link_moved after update of target_job_id on public.resumes
  for each row when (old.target_job_id is not null and new.target_job_id is distinct from old.target_job_id) execute function public.job_link_gone();
drop trigger if exists interviews_link_gone on public.interview_sessions;
create trigger interviews_link_gone after delete on public.interview_sessions
  for each row when (old.job_id is not null) execute function public.job_link_gone();
drop trigger if exists skills_owner_gone on public.skills;
create trigger skills_owner_gone after update of created_by on public.skills
  for each row when (old.created_by is not null and new.created_by is null and not new.approved) execute function public.drop_ownerless_skill();

-- Once, for what is already left over. A post added in the last day may still be on its way to its owner.
delete from public.jobs j
 where j.source <> 'employer_posted' and not j.is_public and j.created_at < now() - interval '1 day'
   and not exists (select 1 from public.user_jobs u where u.job_id = j.id)
   and not exists (select 1 from public.resumes r where r.target_job_id = j.id)
   and not exists (select 1 from public.interview_sessions i where i.job_id = j.id);
delete from public.skills where source = 'custom' and not approved and created_by is null;

-- ---------------------------------------------------------------------------
-- 9. The AI log. A million people make about ten million AI requests a month: one row each. Their
--    daily totals are kept for ever, the rows (and ratings of them) for 90 days.
-- ---------------------------------------------------------------------------
create table if not exists public.ai_cost_history (
  day               date not null,
  feature           text not null,
  model             text not null,
  calls             bigint not null,
  failed_calls      bigint not null,
  fallback_calls    bigint not null,
  input_tokens      bigint not null,
  output_tokens     bigint not null,
  cache_read_tokens bigint not null,
  cost_usd_micros   numeric,
  unpriced_calls    bigint not null,
  p50_latency_ms    double precision,
  p90_latency_ms    double precision,
  primary key (day, feature, model)
);
comment on table public.ai_cost_history is 'ai_calls added up per finished day (UTC), feature and model by run_upkeep(). No user ids.';
alter table public.ai_cost_history enable row level security;
-- No policies: only the service role reads or writes it.
revoke all on public.ai_cost_history from anon, authenticated;
grant select, insert, update, delete on public.ai_cost_history to service_role;

-- Same columns as before: finished days from the history, later ones counted from the log.
create or replace view public.ai_cost_daily
with (security_invoker = true) as
select day, feature, model, calls, failed_calls, fallback_calls, input_tokens, output_tokens, cache_read_tokens,
       round(cost_usd_micros / 1e6, 4) as est_cost_usd, unpriced_calls, p50_latency_ms, p90_latency_ms
  from public.ai_cost_history
union all
select (created_at at time zone 'utc')::date as day,
       feature,
       coalesce(served_model, requested_model) as model,
       count(*) as calls,
       count(*) filter (where outcome <> 'ok') as failed_calls,
       count(*) filter (where fell_back) as fallback_calls,
       sum(input_tokens) as input_tokens,
       sum(output_tokens) as output_tokens,
       sum(cache_read_tokens) as cache_read_tokens,
       round(sum(cost_usd_micros) / 1e6, 4) as est_cost_usd,
       count(*) filter (where cost_usd_micros is null) as unpriced_calls,
       percentile_cont(0.5) within group (order by latency_ms) as p50_latency_ms,
       percentile_cont(0.9) within group (order by latency_ms) as p90_latency_ms
  from public.ai_calls
 where created_at >= (select (coalesce(max(h.day) + 1, '-infinity'::date))::timestamp at time zone 'utc' from public.ai_cost_history h)
 group by 1, 2, 3;
revoke all on public.ai_cost_daily from anon, authenticated;
grant select on public.ai_cost_daily to service_role;

-- Runs every hour, a small piece at a time. Safe to run by hand and at any moment.
create or replace function public.run_upkeep(batch int default 50000)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  -- A day is finished an hour after midnight UTC, so a request that ended late is counted.
  finished date := ((now() - interval '1 hour') at time zone 'utc')::date;  -- the first day that isn't
  d        date;
  upto     date;
  cutoff   timestamptz;
  days     int := 0;
  calls    int;
  ratings  int;
  examples int;
  leases   int;
begin
  if not pg_try_advisory_xact_lock(hashtext('upkeep')) then
    return jsonb_build_object('busy', true);
  end if;

  select coalesce(max(h.day) + 1, (select (min(c.created_at) at time zone 'utc')::date from public.ai_calls c)) into d from public.ai_cost_history h;
  while d < finished and days < 60 loop
    insert into public.ai_cost_history
    select d, c.feature, coalesce(c.served_model, c.requested_model), count(*), count(*) filter (where c.outcome <> 'ok'),
           count(*) filter (where c.fell_back), sum(c.input_tokens), sum(c.output_tokens), sum(c.cache_read_tokens),
           sum(c.cost_usd_micros), count(*) filter (where c.cost_usd_micros is null),
           percentile_cont(0.5) within group (order by c.latency_ms), percentile_cont(0.9) within group (order by c.latency_ms)
      from public.ai_calls c
     where c.created_at >= d::timestamp at time zone 'utc' and c.created_at < (d + 1)::timestamp at time zone 'utc'
     group by 2, 3
    on conflict (day, feature, model) do nothing;
    d := d + 1;
    days := days + 1;
  end loop;

  -- Never a row whose day isn't in the totals yet.
  select max(h.day) + 1 into upto from public.ai_cost_history h;
  cutoff := least(now() - interval '90 days', coalesce(upto, '-infinity'::date)::timestamp at time zone 'utc');
  delete from public.ai_calls where id in (select c.id from public.ai_calls c where c.created_at < cutoff order by c.created_at limit batch);
  get diagnostics calls = row_count;
  -- A rating says nothing without the request it is about.
  delete from public.ai_feedback where id in (select f.id from public.ai_feedback f where f.created_at < cutoff order by f.created_at limit batch);
  get diagnostics ratings = row_count;
  examples := public.purge_expired_feedback_examples();
  delete from public.ai_leases where expires_at < now() - interval '1 hour';
  get diagnostics leases = row_count;
  return jsonb_build_object('days_added_up', days, 'calls_deleted', calls, 'ratings_deleted', ratings, 'examples_deleted', examples, 'leases_deleted', leases);
end $$;
revoke all on function public.run_upkeep(int) from public, anon, authenticated;
grant execute on function public.run_upkeep(int) to service_role;

-- Daily counters only matter today. A person's first use of the day clears their old ones, so no
-- job has to look through everybody's.
create or replace function public.consume_ai_quota(uid uuid, feat text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  lim int;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  used int;
begin
  select daily_limit into lim from public.ai_quota_limits
   where feature = feat and tier = case when public.is_pro(uid) then 'pro' else 'free' end;
  if lim is null then
    raise exception 'unknown ai feature %', feat using errcode = '22023';
  end if;

  insert into public.ai_usage as u (user_id, feature, used_on, count)
  values (uid, feat, today, 1)
  on conflict (user_id, feature, used_on)
    do update set count = u.count + 1 where u.count < lim
  returning count into used;

  if used = 1 then
    delete from public.ai_usage where user_id = uid and used_on < today - 60;
  end if;
  return used is not null and used <= lim;
end $$;

-- ---------------------------------------------------------------------------
-- 10. AI leases. Lessons and skill tests are written once and shared by everyone. When many people
--     open a new one together, one request holds the lease and writes it; the others wait for it.
--     A lease ends by itself, so a request that dies never blocks the next one.
-- ---------------------------------------------------------------------------
create table if not exists public.ai_leases (
  key        text primary key check (char_length(key) between 1 and 200),
  holder     uuid not null,
  expires_at timestamptz not null
);
alter table public.ai_leases enable row level security;
-- No policies: only Edge Functions use it.
revoke all on public.ai_leases from anon, authenticated;
grant select, insert, update, delete on public.ai_leases to service_role;

-- True: write it, and release the lease afterwards. False: somebody else is writing it now.
create or replace function public.claim_ai_lease(p_key text, p_holder uuid, p_seconds int)
returns boolean language sql security definer set search_path = public as $$
  with mine as (
    insert into public.ai_leases as l (key, holder, expires_at)
    values (p_key, p_holder, now() + make_interval(secs => least(greatest(p_seconds, 1), 600)))
    on conflict (key) do update set holder = excluded.holder, expires_at = excluded.expires_at where l.expires_at < now()
    returning 1
  )
  select exists (select 1 from mine);
$$;

create or replace function public.release_ai_lease(p_key text, p_holder uuid)
returns void language sql security definer set search_path = public as $$
  delete from public.ai_leases where key = p_key and holder = p_holder;
$$;
revoke all on function public.claim_ai_lease(text, uuid, int), public.release_ai_lease(text, uuid) from public, anon, authenticated;
grant execute on function public.claim_ai_lease(text, uuid, int), public.release_ai_lease(text, uuid) to service_role;

-- Every hour, inside this database (pg_cron comes with every Supabase project). Where it is missing,
-- the weekly improvement job runs it instead, and the owner can: select public.run_upkeep();
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('launchpad-upkeep', '17 * * * *', 'select public.run_upkeep()');
exception when others then
  raise notice 'Hourly upkeep not scheduled (%). Switch on Cron under Integrations in the Supabase dashboard, then run this block again.', sqlerrm;
end $$;
