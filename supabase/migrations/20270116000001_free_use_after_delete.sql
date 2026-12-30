-- ---------------------------------------------------------------------------
-- Free uses still count for 30 days after "Delete my account" (owner, 2026-12-30).
--
-- Deleting an account erased the record of the free uses it had spent this month (ai_usage, the
-- interview rounds, the AI spend), so signing up again with the same email gave every free use
-- back. Now, when an account is deleted, this keeps only:
--   - a key made from the email (and phone number, if any): a SHA-256 of a random secret and the
--     address, so it can't be turned back into the address, and
--   - how many free uses were spent this month (India time): the counts per feature and day, the
--     interview rounds and the AI spend,
-- for 30 days. Résumés, interviews, jobs and everything else are erased at once, as before. An
-- account that signs up (or changes its email) to an address with such a record within those
-- 30 days starts with those uses spent: the limits are what they would have been had it never been
-- deleted. The record is deleted then, or after 30 days.
--
-- Emails are compared without case, without a "+tag", and for Gmail without dots
-- (J.Smith+jobs@GMail.com is jsmith@gmail.com), the ways one inbox gets several addresses.
-- ---------------------------------------------------------------------------

-- The secret, made here once at random. Only the functions below read it.
create table if not exists public.free_use_secret (
  id  boolean primary key default true check (id),
  key bytea not null
);
insert into public.free_use_secret (key)
select decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex')
on conflict (id) do nothing;
alter table public.free_use_secret enable row level security;
-- No policies, no grants to the app. (The server's own role reaches every table, as rls_test checks.)
revoke all on public.free_use_secret from anon, authenticated;

comment on table public.free_use_secret is
  'Random secret for free_use_keys(): makes the keys in free_use_holds impossible to turn back into an email.';

-- What a deleted account had spent this month, under each of its keys, for 30 days.
create table if not exists public.free_use_holds (
  key                 bytea primary key,
  hold                uuid not null,
  month               date not null,
  ai_usage            jsonb not null default '[]'::jsonb,
  interview_rounds    integer not null default 0 check (interview_rounds >= 0),
  ai_spend_usd_micros bigint not null default 0 check (ai_spend_usd_micros >= 0),
  expires_at          timestamptz not null
);
create index if not exists free_use_holds_hold_idx on public.free_use_holds (hold);
create index if not exists free_use_holds_expires_idx on public.free_use_holds (expires_at);
alter table public.free_use_holds enable row level security;
-- No policies: the app can neither read nor write it.
revoke all on public.free_use_holds from anon, authenticated;

comment on table public.free_use_holds is
  'Free uses a deleted account spent in its last month, for 30 days, under keys made from its email or phone (never the address). Picked up by an account signing up with the same address.';

-- What an account picked up from a deleted one, for the counts that aren't in ai_usage.
create table if not exists public.free_use_carried (
  user_id             uuid not null references auth.users (id) on delete cascade,
  month               date not null,
  interview_rounds    integer not null default 0 check (interview_rounds >= 0),
  ai_spend_usd_micros bigint not null default 0 check (ai_spend_usd_micros >= 0),
  primary key (user_id, month)
);
alter table public.free_use_carried enable row level security;
revoke all on public.free_use_carried from anon, authenticated;

-- The month now, in India time (the limits' month).
create or replace function public.free_use_month()
returns date language sql stable set search_path = public as $$
  select date_trunc('month', now() at time zone 'Asia/Kolkata')::date
$$;

-- One inbox, one address: lower case, no "+tag", and for Gmail no dots. Null if it isn't an email.
create or replace function public.free_use_email(email text)
returns text language sql immutable set search_path = public as $$
  with a as (select lower(btrim(email)) as e),
       p as (select split_part(split_part(e, '@', 1), '+', 1) as local, split_part(e, '@', 2) as domain from a
              where e ~ '^[^@\s]+@[^@\s]+$')
  select case when domain in ('gmail.com', 'googlemail.com') then replace(local, '.', '') || '@gmail.com'
              else local || '@' || domain end
    from p where local <> ''
$$;

-- The keys for an email and a phone number (digits only). None for neither.
create or replace function public.free_use_keys(email text, phone text)
returns bytea[] language sql stable security definer set search_path = public as $$
  select array_remove(array[
           case when public.free_use_email(email) is not null
                then sha256(s.key || convert_to('email:' || public.free_use_email(email), 'UTF8')) end,
           case when nullif(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), '') is not null
                then sha256(s.key || convert_to('phone:' || regexp_replace(phone, '\D', '', 'g'), 'UTF8')) end
         ], null)
    from public.free_use_secret s
$$;

-- Before an account goes (its usage rows go with it): keep what it spent this month.
create or replace function public.hold_free_use()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  this_month date := public.free_use_month();
  since timestamptz := this_month::timestamp at time zone 'Asia/Kolkata';
  keys bytea[] := public.free_use_keys(old.email, old.phone);
  usage jsonb;
  rounds int;
  spend bigint;
begin
  delete from public.free_use_holds where expires_at < now();
  if coalesce(cardinality(keys), 0) = 0 then
    return old;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('feature', u.feature, 'used_on', u.used_on, 'count', u.count) order by u.used_on, u.feature), '[]'::jsonb)
    into usage
    from public.ai_usage u
   where u.user_id = old.id and u.used_on >= this_month and u.count > 0;
  -- With what it picked up itself from an account deleted earlier this month.
  select (select count(*)::int from public.interview_sessions s where s.user_id = old.id and s.created_at >= since)
         + coalesce((select c.interview_rounds from public.free_use_carried c where c.user_id = old.id and c.month = this_month), 0),
         (select coalesce(sum(a.cost_usd_micros), 0)::bigint from public.ai_calls a where a.user_id = old.id and a.created_at >= since)
         + coalesce((select c.ai_spend_usd_micros from public.free_use_carried c where c.user_id = old.id and c.month = this_month), 0)
    into rounds, spend;

  if usage = '[]'::jsonb and rounds = 0 and spend = 0 then
    return old;
  end if;
  insert into public.free_use_holds (key, hold, month, ai_usage, interview_rounds, ai_spend_usd_micros, expires_at)
  select k, h, this_month, usage, rounds, spend, now() + interval '30 days'
    from unnest(keys) k, (select gen_random_uuid() as h) g
  on conflict (key) do update set
    hold = excluded.hold, month = excluded.month, ai_usage = excluded.ai_usage, interview_rounds = excluded.interview_rounds,
    ai_spend_usd_micros = excluded.ai_spend_usd_micros, expires_at = excluded.expires_at;
  return old;
end $$;

-- A new account (or a new email or phone on one) with a kept record: its uses count as spent.
create or replace function public.claim_free_use()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  this_month date := public.free_use_month();
  keys bytea[];
  h record;
begin
  if tg_op = 'UPDATE' and new.email is not distinct from old.email and new.phone is not distinct from old.phone then
    return new;
  end if;
  keys := public.free_use_keys(new.email, new.phone);
  if coalesce(cardinality(keys), 0) = 0 or not exists (select 1 from public.free_use_holds f where f.key = any (keys)) then
    return new;
  end if;
  -- One claim at a time, so an email and a phone number of the same record can't both pick it up.
  perform pg_advisory_xact_lock(hashtextextended('free_use_claim', 0));

  for h in
    select distinct on (f.hold) f.* from public.free_use_holds f
     where f.key = any (keys) and f.expires_at >= now()
     order by f.hold
  loop
    if h.month = this_month then
      insert into public.ai_usage as u (user_id, feature, used_on, count)
      select new.id, e ->> 'feature', (e ->> 'used_on')::date, (e ->> 'count')::int
        from jsonb_array_elements(h.ai_usage) e
       where (e ->> 'used_on')::date >= this_month
      on conflict (user_id, feature, used_on) do update set count = u.count + excluded.count;

      if h.interview_rounds > 0 or h.ai_spend_usd_micros > 0 then
        insert into public.free_use_carried as c (user_id, month, interview_rounds, ai_spend_usd_micros)
        values (new.id, this_month, h.interview_rounds, h.ai_spend_usd_micros)
        on conflict (user_id, month) do update set
          interview_rounds = c.interview_rounds + excluded.interview_rounds,
          ai_spend_usd_micros = c.ai_spend_usd_micros + excluded.ai_spend_usd_micros;
      end if;
    end if;
    -- Picked up (or from a month that is over): kept no longer.
    delete from public.free_use_holds where hold = h.hold;
  end loop;
  return new;
end $$;

revoke execute on function public.free_use_keys(text, text), public.hold_free_use(), public.claim_free_use() from public, anon, authenticated;
revoke execute on function public.free_use_email(text), public.free_use_month() from public, anon, authenticated;

drop trigger if exists hold_free_use on auth.users;
create trigger hold_free_use before delete on auth.users
  for each row execute function public.hold_free_use();

drop trigger if exists claim_free_use on auth.users;
create trigger claim_free_use after insert or update of email, phone on auth.users
  for each row execute function public.claim_free_use();

-- ---------------------------------------------------------------------------
-- The interview rounds and the AI spend picked up count this month, on top of the account's own.
-- As in 20270111000001_monthly_ai_limits.sql, plus free_use_carried.
-- ---------------------------------------------------------------------------
create or replace function public.interview_sessions_left(uid uuid)
returns integer language sql stable security definer set search_path = public as $$
  select greatest(
    coalesce((select l.monthly_limit from public.ai_quota_limits l
               where l.feature = 'interview_questions' and l.tier = case when public.is_pro(uid) then 'pro' else 'free' end), 0)
      - (select count(*)::int from public.interview_sessions
          where user_id = uid
            and created_at >= (date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'))
      - coalesce((select c.interview_rounds from public.free_use_carried c where c.user_id = uid and c.month = public.free_use_month()), 0),
    0);
$$;

create or replace function public.ai_spend_ok(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select coalesce(sum(c.cost_usd_micros), 0)
           + coalesce((select fc.ai_spend_usd_micros from public.free_use_carried fc where fc.user_id = uid and fc.month = public.free_use_month()), 0)
           < round(cap.monthly_inr / cap.inr_per_usd * 1000000)
      from public.ai_spend_caps cap
      left join public.ai_calls c
        on c.user_id = uid
       and c.created_at >= (date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')
     where cap.tier = case when public.is_pro(uid) then 'pro' else 'free' end
     group by cap.monthly_inr, cap.inr_per_usd), true);
$$;
revoke all on function public.ai_spend_ok(uuid) from public, anon, authenticated;
grant execute on function public.ai_spend_ok(uuid) to service_role;

-- Every day: records past their 30 days, and what was picked up for a month that is over.
create or replace function public.purge_free_use()
returns void language sql security definer set search_path = public as $$
  delete from public.free_use_holds where expires_at < now();
  delete from public.free_use_carried where month < public.free_use_month();
$$;
revoke execute on function public.purge_free_use() from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('free-use-purge', '23 21 * * *', 'select public.purge_free_use()');
exception when others then
  raise notice 'Daily free-use purge not scheduled (%). Switch on Cron under Integrations in the Supabase dashboard, then run this block again.', sqlerrm;
end $$;

-- "Download my data" includes what was carried over from a deleted account (the counts carried into
-- ai_usage are in ai_usage already). As in 20270112000001_product_insights.sql, plus free_uses_carried.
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
        from public.skill_check_attempts t where t.user_id = uid), '[]'::jsonb),
    'usage_stats', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'event', d.event, 'count', d.count) order by d.day, d.event)
        from public.usage_days d where d.user_id = uid), '[]'::jsonb),
    'free_uses_carried', coalesce((
      select jsonb_agg(jsonb_build_object('month', c.month, 'interview_rounds', c.interview_rounds,
                                          'ai_spend_usd_micros', c.ai_spend_usd_micros) order by c.month)
        from public.free_use_carried c where c.user_id = uid), '[]'::jsonb)
  );
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- The privacy notice now says what is kept for 30 days after deleting an account: everyone is asked
-- to agree again. Keep in step with src/features/legal/version.ts.
create or replace function public.current_policy_version()
returns text language sql immutable as $$ select '2026-12-30' $$;
