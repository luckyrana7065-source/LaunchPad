-- ---------------------------------------------------------------------------
-- Monthly AI limits (owner, 2026-12-26). A feature can now have a limit per calendar month (India
-- time, resetting on the 1st) as well as its daily one; a call needs room in both. The monthly
-- limit keeps what one account can cost in a month below what it brings in (docs/ai-at-scale.md).
--
-- Now:
--   * Skill tests: 15 a month on the free plan, 450 on Pro. The daily number is the same, so the
--     month is the only limit people meet. As before, only a test that needs a new question set
--     counts (a skill nobody has a test for yet, outside the person's own saved jobs, or a retake
--     once every saved set has been answered); the first test for a skill from a saved job, and
--     tests written ahead of a tap, never count.
--   * Bullet rewrites on Pro: 25 a day (was 200). Free stays at 10.
-- ---------------------------------------------------------------------------

alter table public.ai_quota_limits
  add column if not exists monthly_limit integer check (monthly_limit is null or monthly_limit >= 0);

comment on column public.ai_quota_limits.monthly_limit is
  'Most uses per calendar month in India time, on top of daily_limit. Null: no monthly limit.';

insert into public.ai_quota_limits (feature, tier, daily_limit, monthly_limit) values
  ('skill_check', 'free', 15, 15), ('skill_check', 'pro', 450, 450)
on conflict (feature, tier) do update set daily_limit = excluded.daily_limit, monthly_limit = excluded.monthly_limit;

update public.ai_quota_limits set daily_limit = 25 where feature = 'resume_rewrite' and tier = 'pro';

-- As in 20270105000001_scale.sql, plus the month. With a monthly limit, one request at a time per
-- person and feature counts the month, so two at once can't both take its last unit. A person's
-- first use of the day still clears their counters from more than 60 days ago (a month needs 31).
create or replace function public.consume_ai_quota(uid uuid, feat text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  lim int;
  month_lim int;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  used int;
begin
  select daily_limit, monthly_limit into lim, month_lim from public.ai_quota_limits
   where feature = feat and tier = case when public.is_pro(uid) then 'pro' else 'free' end;
  if lim is null then
    raise exception 'unknown ai feature %', feat using errcode = '22023';
  end if;

  if month_lim is not null then
    perform pg_advisory_xact_lock(hashtextextended('ai_quota:' || uid::text || ':' || feat, 0));
    if (select coalesce(sum(u.count), 0) from public.ai_usage u
         where u.user_id = uid and u.feature = feat and u.used_on >= date_trunc('month', today)::date) >= month_lim then
      return false;
    end if;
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

revoke execute on function public.consume_ai_quota(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, text) to service_role;
