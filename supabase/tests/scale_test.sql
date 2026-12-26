-- Tests for 20270105000001_scale.sql. Run by run.sh after rls_test.sql and seed_test.sql.
\set ON_ERROR_STOP 1
\o /dev/null

-- ---------------------------------------------------------------------------
-- Rules for the whole schema: they fail when a later migration forgets one.
-- ---------------------------------------------------------------------------
do $$
declare
  bad text;
begin
  -- Without an index on the referring column, deleting one row reads the whole referring table.
  select string_agg(format('%s.%s', c.conrelid::regclass, a.attname), ', ') into bad
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
   where c.contype = 'f' and c.connamespace = 'public'::regnamespace
     and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
     -- These point at short lists whose rows are switched off, never deleted.
     and (c.conrelid::regclass::text, a.attname::text) not in (('subscriptions', 'plan_id'), ('onboarding_profiles', 'target_role_id'), ('resumes', 'target_role_id'), ('role_skills', 'skill_slug'));
  assert bad is null, 'foreign keys without an index: ' || bad;

  -- A bare auth.uid() in an access rule runs once per row; (select auth.uid()) once per question.
  select string_agg(format('%s "%s"', tablename, policyname), ', ') into bad
    from pg_policies
   where schemaname = 'public'
     and replace(coalesce(qual, '') || coalesce(with_check, ''), 'SELECT auth.uid() AS uid', '') like '%auth.uid()%';
  assert bad is null, 'access rules that ask who is signed in for every row: ' || bad;
end $$;

insert into auth.users (id, email) values
  ('a1000000-0000-0000-0000-000000000001', 'one@example.com'),
  ('a1000000-0000-0000-0000-000000000002', 'two@example.com'),
  ('a1000000-0000-0000-0000-000000000003', 'three@example.com');

-- ---------------------------------------------------------------------------
-- Skill gaps: exactly the answers of the function they replace (20261230000001).
-- ---------------------------------------------------------------------------
create function pg_temp.skill_gaps_before(uid uuid)
returns table (skill_id uuid, name text, from_goal boolean, jobs integer, weight numeric)
language sql stable as $$
  with job_missing as (
    select k.id as skill_id, count(distinct uj.job_id)::int as jobs, sum(case when uj.tracker_status = 'interview' then 1.5 else 1.0 end) as w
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
    select coalesce(j.skill_id, g.skill_id) as skill_id, g.skill_id is not null as from_goal, coalesce(j.jobs, 0) as jobs, coalesce(j.w, 0) + coalesce(g.w, 0) as weight
      from job_missing j full join goal g on g.skill_id = j.skill_id
  )
  select c.skill_id, k.name, c.from_goal, c.jobs, round(c.weight, 2)
    from combined c join public.skills k on k.id = c.skill_id
   where not exists (select 1 from public.user_skills us where us.user_id = uid and us.skill_id = c.skill_id)
     and not exists (select 1 from public.skill_badges b where b.user_id = uid and b.skill_id = c.skill_id)
   order by c.weight desc, k.name
   limit 10;
$$;

-- 60 made-up people: skills by name, by alias, in odd spellings, repeated, unknown; every stage; some with a goal.
create temp table people as select n, md5('gap' || n)::uuid as id from generate_series(1, 60) n;
insert into auth.users (id, email) select id, 'gap' || n || '@example.com' from people;
insert into public.onboarding_profiles (user_id, target_role_id)
  select p.id, r.id from people p join (select id, row_number() over (order by id) as i, count(*) over () as c from public.roles) r on r.i = 1 + p.n % r.c where p.n % 4 <> 0;
create temp table words as
  select row_number() over (order by md5(w)) as i, w from (
    select name as w from public.skills where source = 'standard'
    union all select upper(name) || '  ' from public.skills where source = 'standard' and md5(slug) < '2'
    union all select a from public.skills, unnest(aliases) a where source = 'standard'
    union all select 'Nobody Knows This ' || g from generate_series(1, 20) g
    union all values ('हिन्दी'), ('!!'), ('')) x;
insert into public.jobs (id, source, title, submitted_by) select md5(p.n || 'job' || k)::uuid, 'user_manual', 'Job ' || k, p.id from people p, generate_series(1, p.n % 7) k;
insert into public.user_jobs (user_id, job_id, tracker_status, fit_breakdown)
  select p.id, md5(p.n || 'job' || k)::uuid, (enum_range(null::public.tracker_status))[1 + (p.n + k) % 7],
         case when (p.n + k) % 11 = 0 then null
              else jsonb_build_object('missingRequiredSkills', (select coalesce(jsonb_agg(w), '[]') from words where i % 97 in ((p.n * k) % 97, (p.n + 3 * k) % 97))) end
    from people p, generate_series(1, p.n % 7) k;
insert into public.user_skills (user_id, skill_id)
  select p.id, k.id from people p join lateral (select id from public.skills where approved order by md5(id::text || p.n) limit p.n % 30) k on true;
do $$
declare
  different int;
  gaps int;
begin
  select count(*) filter (where a is distinct from b), sum(jsonb_array_length(coalesce(b, '[]'))) into different, gaps from (
    select (select jsonb_agg(to_jsonb(x)) from pg_temp.skill_gaps_before(p.id) x) as a, (select jsonb_agg(to_jsonb(x)) from public.skill_gaps(p.id) x) as b from people p) t;
  assert different = 0, format('skill gaps differ for %s of 60 people', different);
  assert gaps > 300, 'the comparison had almost nothing to compare: ' || gaps;
end $$;
-- An alias typed by hand is found however it is written.
do $$
declare
  k uuid;
begin
  insert into public.skills (name, slug, aliases) values ('Zz Welding', 'zz-welding', '{"MIG","Arc  Welding","mig",""," "}') returning id into k;
  assert (select aliases from public.skills where id = k) = '{mig,arc-welding}', 'aliases must be stored as slugs, in their order';
  update public.user_jobs set fit_breakdown = '{"missingRequiredSkills":["ARC welding"]}', tracker_status = 'interview'
   where (user_id, job_id) = (select user_id, job_id from public.user_jobs where user_id = md5('gap1')::uuid);
  assert (select count(*) from public.skill_gaps(md5('gap1')::uuid) g where g.skill_id = k and g.jobs = 1 and g.weight = 1.5) = 1, 'skill not found by its alias';
  delete from public.skills where id = k;
end $$;
delete from auth.users where id in (select id from people);
do $$ begin
  assert (select count(*) from public.jobs where submitted_by in (select id from people)) = 0, 'jobs outlive their owners';
  assert (select count(*) from public.jobs where title like 'Job _' and submitted_by is null) = 0, 'BROKEN: a deleted account left its job posts behind';
end $$;

-- ---------------------------------------------------------------------------
-- my_screen
-- ---------------------------------------------------------------------------
insert into public.onboarding_profiles (user_id, target_role_id, daily_minutes, riasec_scores)
  select 'a1000000-0000-0000-0000-000000000001', id, 10, '{"R":0.1,"I":0.9,"A":0.4,"S":0.2,"E":0.5,"C":0.3}' from public.roles order by id limit 1;
insert into public.user_skills (user_id, skill_id) select 'a1000000-0000-0000-0000-000000000001', id from public.skills where slug = 'sql';
insert into public.jobs (id, source, title, company_name, submitted_by, created_at) values
  ('b1000000-0000-0000-0000-000000000001', 'user_screenshot', 'Older job', 'Acme', 'a1000000-0000-0000-0000-000000000001', now() - interval '2 days'),
  ('b1000000-0000-0000-0000-000000000002', 'user_screenshot', 'Newer job', null, 'a1000000-0000-0000-0000-000000000001', now()),
  ('b1000000-0000-0000-0000-000000000003', 'user_screenshot', 'Their job', 'Secret Ltd', 'a1000000-0000-0000-0000-000000000002', now());
insert into public.user_jobs (user_id, job_id, fit_score, fit_breakdown, created_at) values
  ('a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 50, '{"formulaVersion":3}', now() - interval '2 days'),
  ('a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', null, null, now()),
  ('a1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000003', 90, null, now());
insert into public.resumes (user_id, title, content) values
  ('a1000000-0000-0000-0000-000000000001', 'Mine', '{"headline":"Analyst","contact":{"fullName":"One","email":"private@example.com"},"summary":"a long text"}'),
  ('a1000000-0000-0000-0000-000000000002', 'Theirs', '{"headline":"Secret"}');
insert into public.interview_sessions (user_id, role_title, questions, job_id) values
  ('a1000000-0000-0000-0000-000000000001', 'Analyst', '[{"text":"Q1"},{"text":"Q2"}]', 'b1000000-0000-0000-0000-000000000001'),
  ('a1000000-0000-0000-0000-000000000002', 'Secret role', '[{"text":"Q1"}]', null);
insert into public.skill_sprints (user_id, skill_id, level, minutes) select u, (select id from public.skills where slug = 'sql'), 0, 10
  from unnest(array['a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002']::uuid[]) u;
insert into public.skill_badges (user_id, skill_id, quiz_score) select 'a1000000-0000-0000-0000-000000000001', id, 90 from public.skills where slug = 'sql';
insert into public.banners (kind, title, active) values ('offer', 'On', true), ('ad', 'Off', false);

set role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000001', false);
do $$
declare
  s jsonb := public.my_screen('{goal,fit,jobs,resumes,streak,gaps,badges,sprints,interviews,interviewsLeft,banners,catalog,somethingNewer}');
begin
  assert (select array_agg(k order by k) from jsonb_object_keys(s) k)
       = '{badges,banners,catalog,fit,gaps,goal,interviews,interviewsLeft,jobs,resumes,sprints,streak}', 'every known part and nothing else: ' || s::text;
  assert (s #>> '{goal,daily_minutes}')::int = 10
    and s #>> '{goal,roles,title}' = (select title from public.roles where id = s #>> '{goal,target_role_id}'), 'goal part: ' || (s -> 'goal')::text;
  assert s #>> '{fit,answers,riasec_scores,I}' = '0.9' and s #> '{fit,skills}' = '[{"skills": {"slug": "sql"}}]', 'fit part: ' || (s -> 'fit')::text;
  assert jsonb_path_query_array(s, '$.jobs[*].jobs.title') = '["Newer job","Older job"]', 'jobs: own, newest first: ' || (s -> 'jobs')::text;
  assert s #>> '{jobs,1,fit_version}' = '3' and s #> '{jobs,0,fit_score}' = 'null', 'jobs: fit';
  assert s #> '{jobs,0,interview_dates}' = '[]' and s #> '{jobs,0}' ? 'applied_resume_id', 'jobs: tracker fields';
  assert jsonb_array_length(s -> 'resumes') = 1 and s #>> '{resumes,0,headline}' = 'Analyst' and s #>> '{resumes,0,full_name}' = 'One', 'resumes part';
  assert not (s #> '{resumes,0}') ? 'content' and s::text not like '%a long text%', 'a list must not carry whole résumés';
  assert jsonb_array_length(s -> 'interviews') = 1 and s #>> '{interviews,0,role_title}' = 'Analyst' and not (s #> '{interviews,0}') ? 'questions', 'interviews part';
  assert (s ->> 'interviewsLeft')::int = 0, 'rounds left: the free plan has 1 a month, and it is used';
  assert s #>> '{sprints,0,skills,name}' = 'SQL' and s #>> '{badges,0,skills,name}' = 'SQL', 'names of skills';
  assert jsonb_path_query_array(s, '$.banners[*].title') = '["On"]', 'only running banners';
  assert s #>> '{catalog,roles}' is not null and s #>> '{catalog,skills}' is not null, 'catalogue versions';
  assert s::text not like '%Secret%', 'BROKEN: my_screen shows someone else''s data';
  assert public.my_screen('{streak}') = jsonb_build_object('streak', public.my_streak()), 'only what was asked for';
  assert public.my_screen('{}') = '{}', 'nothing asked, nothing answered';
end $$;
-- Someone with nothing yet gets empty lists, never null.
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000003', false);
do $$
declare
  s jsonb := public.my_screen('{goal,fit,jobs,resumes,gaps,badges,sprints,interviews}');
begin
  assert s = '{"goal":null,"fit":{"answers":null,"skills":[]},"jobs":[],"resumes":[],"gaps":[],"badges":[],"sprints":[],"interviews":[]}', 'a new person: ' || s::text;
end $$;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  begin perform public.my_screen('{jobs}'); raise exception 'BROKEN: my_screen without a person';
  exception when insufficient_privilege then null; end;
end $$;
set role anon;
do $$ begin
  begin perform public.my_screen('{jobs}'); raise exception 'BROKEN: a signed-out visitor can call my_screen';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Catalogue versions: only what everyone sees counts as a change.
-- ---------------------------------------------------------------------------
create function pg_temp.moves(q text) returns text[] language plpgsql as $$
declare
  res text[];
begin
  update public.catalog_versions set changed_at = '2000-01-01';
  execute q;
  select coalesce(array_agg(name order by name), '{}') into res from public.catalog_versions where changed_at <> '2000-01-01';
  return res;
end $$;
do $$ begin
  assert pg_temp.moves($q$insert into public.skills (name, slug, source, approved, created_by) values ('Mine', 'mine~1', 'custom', false, 'a1000000-0000-0000-0000-000000000001')$q$) = '{}', 'a private skill changes nothing for others';
  assert pg_temp.moves($q$update public.skills set name = 'Mine 2' where slug = 'mine~1'$q$) = '{}', 'nor does renaming it';
  assert pg_temp.moves($q$update public.skills set approved = true, slug = 'mine' where slug = 'mine~1'$q$) = '{skills}', 'approving one does';
  assert pg_temp.moves($q$update public.skills set aliases = '{x1,x2}' where slug = 'mine'$q$) = '{skills}', 'so do its aliases';
  assert pg_temp.moves($q$update public.skills set aliases = aliases where approved$q$) = '{}', 'saving it unchanged does not';
  assert pg_temp.moves($q$update public.skills set name = 'Mine 3' where slug = 'mine'$q$) = '{roles,skills}', 'careers show skill names';
  assert pg_temp.moves($q$delete from public.skills where slug = 'mine'$q$) = '{skills}', 'removing one does';
  assert pg_temp.moves($q$update public.roles set demand_index = demand_index where id = (select min(id) from public.roles)$q$) = '{roles}', 'careers';
  assert pg_temp.moves($q$update public.role_skills set importance = importance where role_id = (select min(id) from public.roles)$q$) = '{roles}', 'the skills of a career';
end $$;
set role authenticated;
do $$ begin
  begin update public.catalog_versions set changed_at = now(); raise exception 'BROKEN: the app can change catalogue versions';
  exception when insufficient_privilege then null; end;
end $$;
set role anon;
do $$ begin
  assert (select count(*) from public.catalog_versions) = 2, 'signed-out visitors read the versions (the lists are public)';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Adding skills: same rules and error codes as before.
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000001', false);
do $$
declare
  js uuid := (select id from public.skills where slug = 'javascript');
  own uuid;
begin
  assert public.add_skill('  JavaScript ') = js and public.add_skill('js') = js, 'a standard skill by name or alias';
  own := public.add_skill('Kolam Art', 3::smallint);
  assert own = public.add_skill('kolam   art'), 'the same own skill, not a second one';
  assert (select count(*) from public.user_skills where skill_id = own) = 1, 'on the profile once';
  begin perform public.add_skill('हिन्दी'); raise exception 'BROKEN: a name without a slug';
  exception when invalid_parameter_value then null; end;
  begin perform public.resolve_skill(auth.uid(), 'x'); raise exception 'BROKEN: the app can call resolve_skill';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into public.skills (name, slug, source, approved, created_by)
  select 'Filler ' || g, 'filler-' || g || '~a1000000-0000-0000-0000-000000000001', 'custom', false, 'a1000000-0000-0000-0000-000000000001' from generate_series(1, 99) g;
set role authenticated;
do $$ begin
  -- At the limit of 100 own skills: no new one, but standard ones and those already made still work.
  begin perform public.add_skill('One Too Many'); raise exception 'BROKEN: more than 100 own skills';
  exception when program_limit_exceeded then null; end;
  perform public.add_skill('SQL');
  perform public.add_skill('Filler 7');
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Left-overs: a job post goes with the last thing that needs it, and not before.
-- ---------------------------------------------------------------------------
create function pg_temp.has_job(n int) returns boolean language sql as $$
  select exists (select 1 from public.jobs where id = ('b1000000-0000-0000-0000-00000000000' || n)::uuid);
$$;
insert into public.jobs (id, source, title, organization_id) select 'b1000000-0000-0000-0000-000000000004', 'user_manual', 'Shared', null;
insert into public.user_jobs (user_id, job_id) select u, 'b1000000-0000-0000-0000-000000000004'
  from unnest(array['a1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002']::uuid[]) u;
insert into public.resumes (user_id, title, content, target_job_id) values ('a1000000-0000-0000-0000-000000000001', 'Tailored', '{}', 'b1000000-0000-0000-0000-000000000002');
set role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000001', false);
delete from public.user_jobs;  -- the person removes all their jobs
reset role;
do $$ begin
  assert pg_temp.has_job(1), 'kept: a practice round belongs to it';
  assert pg_temp.has_job(2), 'kept: a tailored résumé belongs to it';
  assert pg_temp.has_job(3) and pg_temp.has_job(4), 'BROKEN: removed a job somebody else has';
end $$;
delete from public.interview_sessions where job_id = 'b1000000-0000-0000-0000-000000000001';
update public.resumes set target_job_id = null where target_job_id = 'b1000000-0000-0000-0000-000000000002';
do $$ begin
  assert not pg_temp.has_job(1) and not pg_temp.has_job(2), 'gone with the last thing that needed them';
end $$;
delete from auth.users where id = 'a1000000-0000-0000-0000-000000000002';
do $$ begin
  assert not pg_temp.has_job(3) and not pg_temp.has_job(4), 'BROKEN: a deleted account left its job posts behind';
end $$;
insert into public.organizations (id, name, website_domain) values ('c1000000-0000-0000-0000-000000000001', 'Acme', 'acme-scale.example');
insert into public.jobs (id, source, title, organization_id) values ('b1000000-0000-0000-0000-000000000005', 'employer_posted', 'Employer job', 'c1000000-0000-0000-0000-000000000001');
insert into public.user_jobs (user_id, job_id) values ('a1000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000005');
delete from auth.users where id = 'a1000000-0000-0000-0000-000000000001';
do $$ begin
  assert pg_temp.has_job(5), 'BROKEN: deleting an account removed an employer''s job';
  assert (select count(*) from public.skills where source = 'custom' and not approved and created_by is null) = 0, 'BROKEN: a deleted account left its private skills behind';
  assert (select count(*) from public.skills where slug like '%~a1000000%') = 0, 'own skills go with the account';
end $$;
delete from public.organizations where id = 'c1000000-0000-0000-0000-000000000001';

-- ---------------------------------------------------------------------------
-- The AI log: adding up a finished day changes no number, and nothing goes before it is added up.
-- ---------------------------------------------------------------------------
delete from public.ai_calls;
insert into public.ai_calls (created_at, user_id, call_id, prompt_version, feature, requested_model, served_model, outcome, fell_back, input_tokens, output_tokens, cost_usd_micros, latency_ms)
  select ((now() at time zone 'utc')::date - d)::timestamp at time zone 'utc' + make_interval(hours => k % 24),
         'a1000000-0000-0000-0000-000000000003', gen_random_uuid(), 'v1', (array['resume_rewrite', 'job_screenshot'])[1 + k % 2], 'a', case when k % 5 = 0 then 'b' end,
         case when k % 7 = 0 then 'provider_error' else 'ok' end, k % 5 = 0, k * 10, k * 3, case when k % 9 = 0 then null else k * 1000 end, k * 17 % 5000
    from unnest(array[0, 1, 2, 5, 89, 95, 120]) d, generate_series(1, 60) k;
insert into public.ai_feedback (created_at, user_id, call_id, feature, verdict)
  select created_at, user_id, call_id, feature, 'thumbs_up' from public.ai_calls where latency_ms < 500 and feature = 'resume_rewrite';
create temp table cost_before as select * from public.ai_cost_daily;
create temp table quality_before as select * from public.ai_quality_weekly where week > current_date - 80;
do $$
declare
  first jsonb;
  old_calls int := (select count(*) from public.ai_calls where created_at < now() - interval '90 days');
begin
  assert old_calls = 120, 'two old days in the test data, not ' || old_calls;
  first := public.run_upkeep(50);
  assert (first ->> 'calls_deleted')::int = 50, 'no more than one batch at a time: ' || first::text;
  assert (first ->> 'days_added_up')::int between 59 and 60, 'days added up, at most 60 a run: ' || first::text;
  perform public.run_upkeep(50);
  perform public.run_upkeep(50);
  assert (select count(*) from public.ai_calls where created_at < now() - interval '90 days') = 0, 'old requests deleted';
  assert (select count(*) from public.ai_calls) = 300, 'recent requests kept';
  assert (select count(*) from public.ai_feedback where created_at < now() - interval '91 days') = 0, 'old ratings deleted';
  assert (select max(day) from public.ai_cost_history) < (now() at time zone 'utc')::date, 'today is not added up yet';
  assert not exists ((table public.ai_cost_daily except table cost_before) union all (table cost_before except table public.ai_cost_daily)), 'BROKEN: adding up changed the cost numbers';
  assert not exists (select * from quality_before except select * from public.ai_quality_weekly), 'recent quality numbers unchanged';
  assert (public.run_upkeep() ->> 'calls_deleted')::int = 0, 'nothing left to do';
  assert not exists ((table public.ai_cost_daily except table cost_before) union all (table cost_before except table public.ai_cost_daily)), 'running it again changes nothing';
end $$;

-- A person's first request of the day clears their counters from more than 60 days ago, nobody else's.
insert into auth.users (id, email) values ('a1000000-0000-0000-0000-000000000004', 'four@example.com');
insert into public.ai_usage (user_id, feature, used_on, count)
  select u, 'resume_rewrite', current_date - d, 1 from unnest(array['a1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000004']::uuid[]) u, unnest(array[1, 30, 70, 200]) d;
do $$ begin
  assert public.consume_ai_quota('a1000000-0000-0000-0000-000000000003', 'job_screenshot'), 'within the limit';
  assert (select count(*) from public.ai_usage where user_id = 'a1000000-0000-0000-0000-000000000003') = 3, 'two recent days and today';
  assert (select count(*) from public.ai_usage where user_id = 'a1000000-0000-0000-0000-000000000004') = 4, 'others untouched';
  assert public.consume_ai_quota('a1000000-0000-0000-0000-000000000003', 'job_screenshot') and public.consume_ai_quota('a1000000-0000-0000-0000-000000000003', 'job_screenshot'), 'three a day';
  assert not public.consume_ai_quota('a1000000-0000-0000-0000-000000000003', 'job_screenshot'), 'BROKEN: a fourth scan on the free plan';
end $$;

-- ---------------------------------------------------------------------------
-- AI leases
-- ---------------------------------------------------------------------------
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
begin
  assert public.claim_ai_lease('k', a, 60), 'free: taken';
  assert not public.claim_ai_lease('k', b, 60), 'BROKEN: two holders';
  assert public.claim_ai_lease('other', b, 60), 'another key is separate';
  perform public.release_ai_lease('k', b);
  assert not public.claim_ai_lease('k', b, 60), 'only the holder can release it';
  perform public.release_ai_lease('k', a);
  assert public.claim_ai_lease('k', b, 60), 'released: taken by the next';
  update public.ai_leases set expires_at = now() - interval '1 second' where key = 'k';
  assert public.claim_ai_lease('k', a, 60), 'a holder that died is replaced';
  perform public.release_ai_lease('k', b);
  assert not public.claim_ai_lease('k', b, 60), 'BROKEN: a late release from the old holder freed the new one''s lease';
  update public.ai_leases set expires_at = now() - interval '2 hours';
  perform public.run_upkeep();
  assert (select count(*) from public.ai_leases) = 0, 'forgotten leases are cleaned up';
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', 'a1000000-0000-0000-0000-000000000003', false);
do $$ begin
  begin perform public.claim_ai_lease('k', gen_random_uuid(), 60); raise exception 'BROKEN: the app can claim AI leases';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.ai_leases; raise exception 'BROKEN: the app can read AI leases';
  exception when insufficient_privilege then null; end;
  begin perform public.run_upkeep(); raise exception 'BROKEN: the app can run upkeep';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.ai_cost_history; raise exception 'BROKEN: the app can read AI costs';
  exception when insufficient_privilege then null; end;
  begin perform public.drop_unused_job(gen_random_uuid()); raise exception 'BROKEN: the app can call drop_unused_job';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
delete from auth.users where id in ('a1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000004');
delete from public.ai_calls;
delete from public.ai_cost_history;
delete from public.banners;
\o
\echo ALL_SCALE_TESTS_PASSED
