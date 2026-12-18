-- LaunchPad: initial schema
-- Every table has Row Level Security (RLS) enabled. Users can only ever read or
-- change their own rows; anything privileged goes through SECURITY DEFINER
-- functions or the service role (Edge Functions), never the mobile client.

create extension if not exists citext;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Feature flags: lets us ship code switched off (employer portal) and turn it
-- on later without an app release.
-- ---------------------------------------------------------------------------
create table public.feature_flags (
  key         text primary key,
  enabled     boolean not null default false,
  description text,
  updated_at  timestamptz not null default now()
);

insert into public.feature_flags (key, enabled, description) values
  ('phone_otp',            true,  'Sign in / verify phone with SMS OTP'),
  ('email_password',       true,  'Sign in with email + password'),
  ('google_login',         true,  'Continue with Google'),
  ('apple_login',          true,  'Sign in with Apple'),
  ('ads',                  true,  'Show ads to free-plan users'),
  ('employer_portal',      false, 'Employers can verify, post jobs and see opted-in candidates'),
  ('employer_job_review',  true,  'New employer jobs need manual approval before going live');

create or replace function public.is_feature_enabled(flag text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select enabled from public.feature_flags where key = flag), false);
$$;

-- ---------------------------------------------------------------------------
-- Profiles: one per auth user. Email and phone are mirrored from auth.users by
-- trigger, so the client can never set "verified" flags itself.
-- ---------------------------------------------------------------------------
create type public.account_type as enum ('candidate', 'employer');

create table public.profiles (
  id                      uuid primary key references auth.users (id) on delete cascade,
  account_type            public.account_type not null default 'candidate',
  full_name               text check (char_length(full_name) between 1 and 80),
  email                   citext,
  email_verified          boolean not null default false,
  phone                   text check (phone ~ '^\+[1-9][0-9]{7,14}$'),  -- E.164
  phone_verified          boolean not null default false,
  auth_providers          text[] not null default '{}',
  age_confirmed_16_plus   boolean not null default false,
  onboarding_completed_at timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create unique index profiles_phone_unique on public.profiles (phone) where phone is not null;
create unique index profiles_email_unique on public.profiles (email) where email is not null;

create or replace function public.sync_profile_from_auth()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  providers text[];
begin
  select coalesce(array_agg(distinct p), '{}')
    into providers
    from jsonb_array_elements_text(coalesce(new.raw_app_meta_data -> 'providers', '[]'::jsonb)) as p;

  insert into public.profiles as pr (id, email, email_verified, phone, phone_verified, auth_providers, full_name)
  values (
    new.id,
    nullif(new.email, ''),
    new.email_confirmed_at is not null,
    case when coalesce(new.phone, '') = '' then null
         when left(new.phone, 1) = '+' then new.phone
         else '+' || new.phone end,
    new.phone_confirmed_at is not null,
    providers,
    left(nullif(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), ''), 80)
  )
  on conflict (id) do update set
    email          = excluded.email,
    email_verified = excluded.email_verified,
    phone          = excluded.phone,
    phone_verified = excluded.phone_verified,
    auth_providers = excluded.auth_providers,
    full_name      = coalesce(pr.full_name, excluded.full_name),
    updated_at     = now();
  return new;
end;
$$;

create trigger on_auth_user_changed
  after insert or update of email, email_confirmed_at, phone, phone_confirmed_at, raw_app_meta_data
  on auth.users
  for each row execute function public.sync_profile_from_auth();

alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select using (id = auth.uid());

create policy "profiles: update own" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- Clients may only change these columns. Email, phone and verified flags are
-- changed through Supabase Auth (which verifies them) and synced by trigger.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, age_confirmed_16_plus, onboarding_completed_at) on public.profiles to authenticated;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Skills: a standard list plus user-added custom skills.
-- ---------------------------------------------------------------------------
create type public.skill_source as enum ('standard', 'custom');

create table public.skills (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  slug        text not null unique,             -- normalized name, used for de-duplication
  category    text,
  source      public.skill_source not null default 'standard',
  approved    boolean not null default true,     -- custom skills start unapproved (private to creators)
  aliases     text[] not null default '{}',      -- e.g. {js, javascript es6}
  mapped_to   uuid references public.skills (id),-- custom skill -> closest standard skill
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index skills_aliases_idx on public.skills using gin (aliases);

create table public.user_skills (
  user_id     uuid not null references auth.users (id) on delete cascade,
  skill_id    uuid not null references public.skills (id) on delete cascade,
  proficiency smallint check (proficiency between 1 and 5),
  added_at    timestamptz not null default now(),
  primary key (user_id, skill_id)
);

alter table public.skills enable row level security;
alter table public.user_skills enable row level security;

create policy "skills: read approved or own custom" on public.skills
  for select using (approved or created_by = auth.uid());

create policy "user_skills: own rows" on public.user_skills
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke insert, update, delete on public.skills from anon, authenticated;

create or replace function public.skill_slug(raw text)
returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(lower(trim(raw)), '[^a-z0-9+#.]+', '-', 'g'));
$$;

-- Adds a skill to the caller's profile. If it matches a standard skill (by slug
-- or alias) that skill is used; otherwise a private custom skill is created.
create or replace function public.add_skill(skill_name text, level smallint default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  clean text := regexp_replace(trim(coalesce(skill_name, '')), '\s+', ' ', 'g');
  s     text;
  sid   uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if char_length(clean) < 1 or char_length(clean) > 60
     or clean !~ '^[[:alnum:] +#./&()''-]+$' then
    raise exception 'invalid skill name' using errcode = '22023';
  end if;
  if (select count(*) from public.skills where created_by = auth.uid() and source = 'custom') >= 100 then
    raise exception 'custom skill limit reached' using errcode = '54000';
  end if;

  s := public.skill_slug(clean);

  select id into sid from public.skills
   where (slug = s or s = any (aliases) or slug = s || '~' || auth.uid()::text)
     and (approved or created_by = auth.uid())
   order by approved desc
   limit 1;

  if sid is null then
    insert into public.skills (name, slug, source, approved, created_by)
    values (clean, s || '~' || auth.uid()::text, 'custom', false, auth.uid())  -- per-user slug until approved
    returning id into sid;
  end if;

  insert into public.user_skills (user_id, skill_id, proficiency)
  values (auth.uid(), sid, level)
  on conflict (user_id, skill_id) do update set proficiency = excluded.proficiency;

  return sid;
end;
$$;

revoke all on function public.add_skill(text, smallint) from public, anon;
grant execute on function public.add_skill(text, smallint) to authenticated;

-- ---------------------------------------------------------------------------
-- Organizations (employers). Built now, switched off by the employer_portal flag.
-- ---------------------------------------------------------------------------
create type public.org_role as enum ('owner', 'recruiter');

create table public.organizations (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (char_length(name) between 2 and 120),
  website_domain      citext not null unique,
  verified_at         timestamptz,
  verification_method text check (verification_method in ('email_otp', 'manual')),
  jobs_need_review    boolean not null default true,
  created_by          uuid references auth.users (id) on delete set null,
  created_at          timestamptz not null default now()
);

create table public.org_members (
  org_id     uuid not null references public.organizations (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.org_role not null default 'recruiter',
  work_email citext not null,
  joined_at  timestamptz not null default now(),
  primary key (org_id, user_id)
);

-- Free / disposable providers can't verify a company.
create table public.blocked_email_domains (
  domain citext primary key
);

insert into public.blocked_email_domains (domain) values
  ('gmail.com'), ('googlemail.com'), ('yahoo.com'), ('yahoo.co.in'), ('outlook.com'),
  ('hotmail.com'), ('live.com'), ('msn.com'), ('icloud.com'), ('me.com'), ('aol.com'),
  ('proton.me'), ('protonmail.com'), ('zoho.com'), ('rediffmail.com'), ('gmx.com'),
  ('mail.com'), ('yandex.com'), ('mailinator.com'), ('guerrillamail.com'),
  ('10minutemail.com'), ('tempmail.com'), ('temp-mail.org'), ('trashmail.com');

-- Email OTP challenges for employer verification. Only the HMAC of the code is
-- stored; rows are written exclusively by the employer-verify-email function.
create table public.employer_email_verifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  work_email  citext not null,
  domain      citext not null,
  org_name    text not null,
  code_hash   text not null,
  attempts    smallint not null default 0,
  expires_at  timestamptz not null,
  consumed_at timestamptz,
  created_at  timestamptz not null default now()
);

create index employer_verif_user_idx on public.employer_email_verifications (user_id, created_at desc);

create or replace function public.is_org_member(org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_members where org_id = org and user_id = auth.uid());
$$;

alter table public.organizations enable row level security;
alter table public.org_members enable row level security;
alter table public.blocked_email_domains enable row level security;
alter table public.employer_email_verifications enable row level security;
-- No policies on employer_email_verifications / blocked_email_domains: client has no access.

create policy "organizations: members read" on public.organizations
  for select using (public.is_feature_enabled('employer_portal') and public.is_org_member(id));

create policy "org_members: members read" on public.org_members
  for select using (public.is_feature_enabled('employer_portal') and public.is_org_member(org_id));

revoke insert, update, delete on public.organizations, public.org_members from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Jobs: one table for every source. Screenshot jobs are de-duplicated by a
-- fingerprint, and each user links to them through user_jobs.
-- The screenshot image itself is never stored, only the extracted fields.
-- ---------------------------------------------------------------------------
create type public.job_source as enum ('user_screenshot', 'user_link', 'user_manual', 'employer_posted');
create type public.job_status as enum ('active', 'pending_review', 'closed', 'removed');
create type public.work_mode  as enum ('onsite', 'remote', 'hybrid', 'unknown');

create table public.jobs (
  id               uuid primary key default gen_random_uuid(),
  source           public.job_source not null,
  status           public.job_status not null default 'active',
  is_public        boolean not null default false,  -- screenshot jobs stay private to linked users
  organization_id  uuid references public.organizations (id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 160),
  company_name     text check (char_length(company_name) <= 160),
  location         text check (char_length(location) <= 160),
  work_mode        public.work_mode not null default 'unknown',
  employment_type  text check (employment_type in ('full_time','part_time','internship','contract','temporary','unknown')),
  required_skills  text[] not null default '{}',
  preferred_skills text[] not null default '{}',
  experience_min   numeric(4,1) check (experience_min >= 0),
  experience_max   numeric(4,1) check (experience_max >= 0),
  education        text check (char_length(education) <= 200),
  salary_min       numeric(12,2) check (salary_min >= 0),
  salary_max       numeric(12,2) check (salary_max >= 0),
  salary_currency  char(3),
  salary_period    text check (salary_period in ('year','month','hour','unknown')),
  description_text text check (char_length(description_text) <= 20000),
  apply_url        text check (apply_url ~ '^https://'),
  deadline         date,
  fingerprint      text,
  submitted_by     uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (experience_max is null or experience_min is null or experience_max >= experience_min),
  check (salary_max is null or salary_min is null or salary_max >= salary_min),
  check (source <> 'employer_posted' or organization_id is not null)
);

create unique index jobs_fingerprint_unique on public.jobs (fingerprint)
  where fingerprint is not null and source <> 'employer_posted';

create trigger jobs_touch before update on public.jobs
  for each row execute function public.touch_updated_at();

create type public.tracker_status as enum ('saved', 'applied', 'assessment', 'interview', 'offer', 'rejected', 'withdrawn');

create table public.user_jobs (
  user_id          uuid not null references auth.users (id) on delete cascade,
  job_id           uuid not null references public.jobs (id) on delete cascade,
  fit_score        smallint check (fit_score between 0 and 100),
  fit_breakdown    jsonb,
  tracker_status   public.tracker_status not null default 'saved',
  applied_at       timestamptz,
  next_followup_at timestamptz,
  notes            text check (char_length(notes) <= 5000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  primary key (user_id, job_id)
);

create trigger user_jobs_touch before update on public.user_jobs
  for each row execute function public.touch_updated_at();

alter table public.jobs enable row level security;
alter table public.user_jobs enable row level security;

create policy "jobs: linked, public, or own org" on public.jobs
  for select using (
    exists (select 1 from public.user_jobs uj where uj.job_id = jobs.id and uj.user_id = auth.uid())
    or (is_public and status = 'active')
    or (organization_id is not null and public.is_feature_enabled('employer_portal') and public.is_org_member(organization_id))
  );

-- Jobs are created by the job-extraction Edge Function (service role) only.
revoke insert, update, delete on public.jobs from anon, authenticated;

create policy "user_jobs: own rows" on public.user_jobs
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Fit scores are computed server-side; clients only manage tracker fields.
revoke insert, update on public.user_jobs from anon, authenticated;
grant update (tracker_status, applied_at, next_followup_at, notes) on public.user_jobs to authenticated;

-- Candidates must opt in before any employer can see them (used later).
create table public.candidate_consents (
  user_id    uuid not null references auth.users (id) on delete cascade,
  scope      text not null check (scope in ('discoverable_by_employers', 'share_contact_on_apply', 'company_question_bank')),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (user_id, scope)
);

alter table public.candidate_consents enable row level security;
create policy "consents: own rows" on public.candidate_consents
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Plans and subscriptions. Subscriptions are written only by the RevenueCat
-- webhook (service role), so a client can never grant itself Pro.
-- ---------------------------------------------------------------------------
create table public.plans (
  id             text primary key,
  name           text not null,
  price_inr      integer not null check (price_inr >= 0),
  billing_period text not null check (billing_period in ('none', 'month', 'year'))
);

insert into public.plans (id, name, price_inr, billing_period) values
  ('free',        'Free',              0,    'none'),
  ('pro_monthly', 'Pro (monthly)',     199,  'month'),
  ('pro_yearly',  'Pro (yearly)',      1999, 'year');

create table public.subscriptions (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  plan_id    text not null references public.plans (id) default 'free',
  status     text not null default 'active' check (status in ('active', 'grace_period', 'expired', 'cancelled')),
  store      text check (store in ('app_store', 'play_store', 'promotional')),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;

create policy "plans: readable" on public.plans for select using (true);
create policy "subscriptions: read own" on public.subscriptions for select using (user_id = auth.uid());
revoke insert, update, delete on public.plans, public.subscriptions from anon, authenticated;

create or replace function public.is_pro(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.subscriptions
     where user_id = uid and plan_id <> 'free'
       and status in ('active', 'grace_period')
       and (expires_at is null or expires_at > now())
  );
$$;

alter table public.feature_flags enable row level security;
create policy "feature_flags: readable" on public.feature_flags for select using (true);
revoke insert, update, delete on public.feature_flags from anon, authenticated;
