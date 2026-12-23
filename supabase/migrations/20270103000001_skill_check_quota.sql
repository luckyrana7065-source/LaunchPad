-- Skill tests are now written ahead of a tap, for the missing skills a job shows (up to 3 a job),
-- so a free person viewing a few jobs would run out of the old 5 a day before taking a test.
-- Only a skill nobody has a test for yet uses one (about $0.02, then shared by everyone).
insert into public.ai_quota_limits (feature, tier, daily_limit) values
  ('skill_check', 'free', 15), ('skill_check', 'pro', 60)
on conflict (feature, tier) do update set daily_limit = excluded.daily_limit;
