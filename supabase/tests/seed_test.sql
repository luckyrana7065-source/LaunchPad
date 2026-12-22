-- Data tests for the skills and roles seeds. Run after auth_stub.sql + ALL migrations
-- (including the *_seed_*.sql ones). Each block raises an exception if a rule is broken.
\set ON_ERROR_STOP 1

-- ---------------------------------------------------------------- skills
do $$
declare bad text;
begin
  if (select count(*) from public.skills where source = 'standard' and approved) < 300 then
    raise exception 'expected >= 300 standard skills, found %',
      (select count(*) from public.skills where source = 'standard' and approved);
  end if;

  select string_agg(name, ', ') into bad from public.skills
   where source = 'standard' and slug <> public.skill_slug(name);
  if bad is not null then raise exception 'slug <> skill_slug(name) for: %', bad; end if;

  select string_agg(name, ', ') into bad from public.skills where source = 'standard' and category is null;
  if bad is not null then raise exception 'skills without category: %', bad; end if;

  select string_agg(s.name || ' -> ' || a, ', ') into bad
    from public.skills s, unnest(s.aliases) a
   where s.source = 'standard' and (a <> public.skill_slug(a) or a = '' or a = s.slug);
  if bad is not null then raise exception 'aliases not in skill_slug form (or equal own slug): %', bad; end if;

  -- Every slug and alias must point to exactly one skill.
  select string_agg(k, ', ') into bad from (
    select k from (
      select slug as k, id from public.skills where source = 'standard'
      union all
      select a, id from public.skills, unnest(aliases) a where source = 'standard'
    ) keys group by k having count(*) > 1
  ) dup;
  if bad is not null then raise exception 'slug/alias collisions: %', bad; end if;
end $$;

-- ---------------------------------------------------------------- roles
do $$
declare bad text;
begin
  if (select count(*) from public.roles) < 80 then
    raise exception 'expected >= 80 roles, found %', (select count(*) from public.roles);
  end if;

  select string_agg(rs.role_id || ':' || rs.skill_slug, ', ') into bad from public.role_skills rs
   where not exists (select 1 from public.skills s where s.slug = rs.skill_slug and s.source = 'standard' and s.approved);
  if bad is not null then raise exception 'role_skills reference unknown skills: %', bad; end if;

  select string_agg(r.id, ', ') into bad from public.roles r
   where (select count(*) from public.role_skills rs where rs.role_id = r.id) not between 6 and 12
      or (select count(*) from public.role_skills rs where rs.role_id = r.id and rs.required) < 3;
  if bad is not null then raise exception 'roles need 6-12 skills with >= 3 required: %', bad; end if;

  select string_agg(id, ', ') into bad from public.roles
   where jsonb_typeof(riasec) <> 'object'
      or (select array_agg(k order by k) from jsonb_object_keys(riasec) k) <> '{A,C,E,I,R,S}'::text[]
      or exists (select 1 from jsonb_each(riasec) e
                  where jsonb_typeof(e.value) <> 'number' or (e.value)::numeric not between 0 and 1);
  if bad is not null then raise exception 'riasec must have exactly R,I,A,S,E,C in [0,1]: %', bad; end if;

  select string_agg(id, ', ') into bad from public.roles
   where cardinality(work_values) not between 2 and 4
      or not work_values <@ '{salary,stability,creativity,helping,remote,growth,prestige}'::text[];
  if bad is not null then raise exception 'invalid work_values: %', bad; end if;

  select string_agg(id, ', ') into bad from public.roles
   where salary_min_inr is null or salary_max_inr is null or salary_min_inr > salary_max_inr
      or demand_index not between 0 and 1
      or family not in ('ai', 'software', 'data', 'design', 'business', 'marketing', 'finance', 'people', 'operations',
                        'engineering', 'healthcare', 'education', 'legal')
      or data_source not in ('onet-approx-2026', 'onet-derived-approx-2026', 'estimate-needs-verification')
      or onet_soc_code !~ '^\d{2}-\d{4}\.\d{2}$';
  if bad is not null then raise exception 'invalid salary/demand/family/data_source/onet code: %', bad; end if;

  select string_agg(t, ', ') into bad from unnest(array[
    'ai-agent-engineer', 'ml-engineer', 'llm-application-developer', 'data-scientist',
    'frontend-developer', 'backend-developer', 'full-stack-developer', 'mobile-app-developer',
    'qa-test-engineer', 'devops-cloud-engineer', 'cybersecurity-analyst', 'technical-support-engineer',
    'data-analyst', 'business-analyst', 'bi-developer', 'data-engineer',
    'ui-ux-designer', 'graphic-designer', 'video-editor-content-creator',
    'associate-product-manager', 'project-coordinator', 'operations-executive', 'hr-recruiter',
    'business-development-executive', 'digital-marketing-executive', 'seo-specialist',
    'content-writer', 'social-media-manager', 'customer-success-associate',
    'financial-analyst', 'accountant',
    'customer-support-executive', 'mis-executive', 'school-teacher', 'medical-coder',
    'mechanical-design-engineer', 'civil-site-engineer', 'legal-associate']) t
   where not exists (select 1 from public.roles where id = t and active);
  if bad is not null then raise exception 'required roles missing: %', bad; end if;

  -- The founder's priority tracks must carry their core skills.
  if (select count(*) from public.role_skills where role_id = 'ai-agent-engineer'
        and skill_slug in ('large-language-models', 'tool-use-and-function-calling', 'retrieval-augmented-generation',
                           'llm-evaluation', 'model-context-protocol', 'ai-guardrails')) < 6 then
    raise exception 'ai-agent-engineer is missing core agent skills';
  end if;
end $$;

-- ---------------------------------------------------------------- app access
-- Logged-out visitors can browse roles and the catalog.
set role anon;
do $$ begin
  assert (select count(*) from public.roles) >= 80, 'anon cannot read roles';
  assert (select count(*) from public.role_skills) >= 200, 'anon cannot read role_skills';
  assert (select count(*) from public.skills) >= 300, 'anon cannot read skills';
end $$;
reset role;

-- add_skill() resolves user input to the seeded standard skills via slug/alias.
insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
values ('44444444-4444-4444-4444-444444444444', 'seed@example.com', now(), '{"providers":["google"]}', '{}');

set role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-4444-444444444444', false);
do $$ begin
  assert public.add_skill('JS') = (select id from public.skills where slug = 'javascript'), 'JS did not map to JavaScript';
  assert public.add_skill('  power   bi ') = (select id from public.skills where slug = 'power-bi'), 'power bi did not map';
  assert public.add_skill('Excel') = (select id from public.skills where slug = 'microsoft-excel'), 'Excel did not map';
  assert public.add_skill('MCP') = (select id from public.skills where slug = 'model-context-protocol'), 'MCP did not map';
  assert public.add_skill('RAG') = (select id from public.skills where slug = 'retrieval-augmented-generation'), 'RAG did not map';
  assert public.add_skill('C++') = (select id from public.skills where slug = 'c++'), 'C++ did not map';
  assert public.add_skill('FP&A') = (select id from public.skills where slug = 'financial-planning-and-analysis'), 'FP&A did not map';
  assert (select count(*) from public.user_skills) = 7, 'expected 7 user skills';
  assert (select count(*) from public.skills where source = 'custom') = 0, 'a known skill created a custom duplicate';
end $$;
reset role;


-- role_skills can only name a skill that exists.
do $$ begin
  begin
    insert into public.role_skills (role_id, skill_slug, importance) values ('ai-agent-engineer', 'no-such-skill-slug', 0.5);
    raise exception 'BROKEN: role_skills accepted an unknown skill';
  exception when foreign_key_violation then null; end;
end $$;

\echo ALL_SEED_TESTS_PASSED
