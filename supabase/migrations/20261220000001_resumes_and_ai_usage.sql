-- Week 3: résumés and AI usage metering.
-- Product decision: no ads on the free plan, so the unused ads flag is removed.
delete from public.feature_flags where key = 'ads';

-- Screenshots and uploaded PDFs are never stored: the app sends them straight to an
-- Edge Function, which reads them once and keeps only the extracted job/résumé data.

-- ---------------------------------------------------------------------------
-- Résumés
-- ---------------------------------------------------------------------------
create table public.resumes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title          text not null default 'My résumé' check (char_length(title) between 1 and 80),
  template       text not null default 'classic' check (template in ('classic', 'modern', 'compact')),
  content        jsonb not null check (jsonb_typeof(content) = 'object' and pg_column_size(content) <= 100000),
  target_role_id text references public.roles (id) on delete set null,
  target_job_id  uuid references public.jobs (id) on delete set null,
  ats_score      smallint check (ats_score between 0 and 100),
  is_primary     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index resumes_user_idx on public.resumes (user_id, updated_at desc);
-- At most one primary résumé per user.
create unique index resumes_one_primary on public.resumes (user_id) where is_primary;

create trigger resumes_touch before update on public.resumes
  for each row execute function public.touch_updated_at();

-- Cap how many résumés one account can keep (free 3, Pro 20).
create or replace function public.enforce_resume_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  n int;
  cap int := case when public.is_pro(new.user_id) then 20 else 3 end;
begin
  select count(*) into n from public.resumes where user_id = new.user_id;
  if n >= cap then
    raise exception 'resume limit reached' using errcode = 'P0001', hint = 'resume_limit';
  end if;
  return new;
end $$;

create trigger resumes_limit before insert on public.resumes
  for each row execute function public.enforce_resume_limit();

alter table public.resumes enable row level security;
create policy "resumes: own rows" on public.resumes
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.resumes to authenticated;
revoke all on public.resumes from anon;

-- ---------------------------------------------------------------------------
-- AI usage metering. Only Edge Functions (service role) read or write these.
-- ---------------------------------------------------------------------------
create table public.ai_quota_limits (
  feature     text not null check (feature in ('resume_structure', 'resume_rewrite', 'resume_summary', 'job_screenshot')),
  tier        text not null check (tier in ('free', 'pro')),
  daily_limit integer not null check (daily_limit >= 0),
  primary key (feature, tier)
);

-- Pro is "unlimited" for normal use; the cap only stops abuse and runaway scripts.
insert into public.ai_quota_limits (feature, tier, daily_limit) values
  ('resume_structure', 'free', 3),  ('resume_structure', 'pro', 30),
  ('resume_rewrite',   'free', 10), ('resume_rewrite',   'pro', 200),
  ('resume_summary',   'free', 5),  ('resume_summary',   'pro', 50),
  ('job_screenshot',   'free', 3),  ('job_screenshot',   'pro', 50);

create table public.ai_usage (
  user_id  uuid not null references auth.users (id) on delete cascade,
  feature  text not null,
  used_on  date not null default (now() at time zone 'Asia/Kolkata')::date,
  count    integer not null default 0 check (count >= 0),
  primary key (user_id, feature, used_on)
);

alter table public.ai_quota_limits enable row level security;
alter table public.ai_usage enable row level security;
-- No policies: clients can't read or write either table.
revoke all on public.ai_quota_limits, public.ai_usage from anon, authenticated;
grant select on public.ai_quota_limits to service_role;
grant select, insert, update, delete on public.ai_usage to service_role;

-- Atomically takes one unit of quota. Returns false when the daily limit is reached.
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

  return used is not null and used <= lim;
end $$;

-- Gives a unit back when the AI call failed through no fault of the user.
create or replace function public.refund_ai_quota(uid uuid, feat text)
returns void language sql security definer set search_path = public as $$
  update public.ai_usage set count = greatest(count - 1, 0)
   where user_id = uid and feature = feat and used_on = (now() at time zone 'Asia/Kolkata')::date;
$$;

revoke execute on function public.consume_ai_quota(uuid, text) from public, anon, authenticated;
revoke execute on function public.refund_ai_quota(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, text) to service_role;
grant execute on function public.refund_ai_quota(uuid, text) to service_role;
revoke execute on function public.enforce_resume_limit() from public, anon, authenticated;
