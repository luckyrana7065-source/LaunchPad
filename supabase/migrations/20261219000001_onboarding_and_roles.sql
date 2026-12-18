-- Week 2: onboarding answers, career roles and role skills.
-- Seed data for skills and roles lives in later migrations.

-- ---------------------------------------------------------------------------
-- Onboarding answers: one row per user, written by the onboarding quiz.
-- ---------------------------------------------------------------------------
create type public.current_status as enum
  ('school_student', 'college_student', 'recent_graduate', 'working_switching', 'job_seeking');
create type public.experience_level as enum ('none', 'internship', 'lt_1', 'y1_3', 'y3_plus');
create type public.resume_source as enum ('upload', 'rough_notes', 'build_with_me', 'skip');

create table public.onboarding_profiles (
  user_id               uuid primary key references auth.users (id) on delete cascade,
  current_status        public.current_status,
  -- 1 school (10th/12th), 2 diploma, 3 bachelor's, 4 master's, 5 doctorate
  education_level       smallint check (education_level between 1 and 5),
  field_of_study        text check (char_length(field_of_study) <= 120),
  graduation_year       smallint check (graduation_year between 1970 and 2040),
  experience_level      public.experience_level,
  -- Interest swipes: card id -> 0 dislike, 1 like, 2 love
  riasec_swipes         jsonb not null default '{}'::jsonb,
  -- Normalized 0..1 per letter: {"R":0.2,"I":0.9,"A":0.4,"S":0.1,"E":0.5,"C":0.3}
  riasec_scores         jsonb,
  -- Top 3 work values, most important first (see WORK_VALUES in the app)
  work_values           text[] not null default '{}' check (cardinality(work_values) <= 3),
  interested_role_ids   text[] not null default '{}' check (cardinality(interested_role_ids) <= 10),
  preferred_city        text check (char_length(preferred_city) <= 120),
  country_code          char(2),
  open_to_relocate      boolean,
  remote_preferred      boolean,
  expected_salary       numeric(12,2) check (expected_salary >= 0),
  salary_currency       char(3) not null default 'INR',
  interview_confidence  smallint check (interview_confidence between 1 and 5),
  daily_minutes         smallint check (daily_minutes in (5, 10, 20)),
  resume_source         public.resume_source,
  target_role_id        text,
  completed_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create trigger onboarding_profiles_touch before update on public.onboarding_profiles
  for each row execute function public.touch_updated_at();

alter table public.onboarding_profiles enable row level security;
create policy "onboarding: own row" on public.onboarding_profiles
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.onboarding_profiles to authenticated;
grant all on public.onboarding_profiles to service_role;

-- ---------------------------------------------------------------------------
-- Roles: careers the Career Path Finder can suggest. Reference data, read-only
-- for the app. Interest profiles follow Holland's RIASEC model as used by
-- O*NET; data_source records where each row's numbers came from.
-- ---------------------------------------------------------------------------
create table public.roles (
  id                text primary key check (id ~ '^[a-z0-9-]+$'),
  title             text not null,
  family            text not null,          -- e.g. 'software', 'data', 'ai', 'design', 'business'
  onet_soc_code     text,                   -- closest O*NET occupation, e.g. '15-1252.00'
  summary           text not null check (char_length(summary) <= 400),
  riasec            jsonb not null,         -- {"R":0..1, "I":..., "A":..., "S":..., "E":..., "C":...}
  work_values       text[] not null default '{}',  -- app WORK_VALUES ids this role offers most
  min_education     smallint not null check (min_education between 1 and 5),
  entry_experience  public.experience_level not null default 'none',
  demand_index      numeric(3,2) not null check (demand_index between 0 and 1),
  salary_min_inr    integer check (salary_min_inr >= 0),   -- entry-level yearly CTC, indicative
  salary_max_inr    integer check (salary_max_inr >= salary_min_inr),
  data_source       text not null,          -- e.g. 'onet-approx-2026', 'estimate-needs-verification'
  active            boolean not null default true
);

create table public.role_skills (
  role_id     text not null references public.roles (id) on delete cascade,
  skill_slug  text not null,                -- matches public.skills.slug (checked by tests)
  importance  numeric(3,2) not null check (importance > 0 and importance <= 1),
  required    boolean not null default true,
  primary key (role_id, skill_slug)
);

alter table public.roles enable row level security;
alter table public.role_skills enable row level security;
create policy "roles: readable" on public.roles for select using (active);
create policy "role_skills: readable" on public.role_skills for select using (true);
grant select on public.roles, public.role_skills to anon, authenticated;
grant all on public.roles, public.role_skills to service_role;

alter table public.onboarding_profiles
  add constraint onboarding_target_role_fk foreign key (target_role_id) references public.roles (id) on delete set null;

-- Skills catalog: categories for browsing, readable by everyone.
grant select on public.skills to anon;
