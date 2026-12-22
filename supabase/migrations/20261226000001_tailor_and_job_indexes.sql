-- Phase 2.3: one-tap tailoring and job-match clean-up.

-- ---------------------------------------------------------------------------
-- resume_tailor: one AI call proposes a tailored summary and up to 6 bullets for a job.
-- Free gets 3 a day (the same as job scans, so every scanned job can be tailored).
-- ---------------------------------------------------------------------------
alter table public.ai_quota_limits drop constraint ai_quota_limits_feature_check;
alter table public.ai_quota_limits add constraint ai_quota_limits_feature_check
  check (feature in ('resume_structure', 'resume_rewrite', 'resume_summary', 'job_screenshot', 'resume_tailor'));

insert into public.ai_quota_limits (feature, tier, daily_limit) values
  ('resume_tailor', 'free', 3), ('resume_tailor', 'pro', 50)
on conflict (feature, tier) do update set daily_limit = excluded.daily_limit;

-- Tailoring answers can be rated like every other AI answer.
alter table public.ai_feedback drop constraint ai_feedback_feature_check;
alter table public.ai_feedback add constraint ai_feedback_feature_check
  check (feature in ('resume_structure', 'resume_rewrite', 'resume_summary', 'job_screenshot', 'resume_tailor'));

-- ---------------------------------------------------------------------------
-- Indexes and integrity
-- ---------------------------------------------------------------------------
-- The jobs list reads a user's jobs newest first.
create index if not exists user_jobs_user_created_idx on public.user_jobs (user_id, created_at desc);

-- "Tailor for this job" looks for the user's existing tailored copy first.
create index if not exists resumes_user_target_job_idx on public.resumes (user_id, target_job_id) where target_job_id is not null;

-- role_skills.skill_slug was only checked by tests and the seed; now the database enforces it.
alter table public.role_skills
  add constraint role_skills_skill_slug_fkey foreign key (skill_slug) references public.skills (slug) on update cascade;
