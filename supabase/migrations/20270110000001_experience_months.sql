-- Work experience as an exact amount. The quiz now asks for years and months instead of five ranges,
-- and stores the total in months. experience_level stays, set by the app from the same answer, because
-- role entry levels and Career Fit compare levels; Job Fit reads the exact years.
alter table public.onboarding_profiles
  add column if not exists experience_months smallint check (experience_months between 0 and 600);

comment on column public.onboarding_profiles.experience_months is
  'Total work experience in months (internships, part-time and freelance count), 0 to 50 years. Null: answered before it was asked exactly.';
