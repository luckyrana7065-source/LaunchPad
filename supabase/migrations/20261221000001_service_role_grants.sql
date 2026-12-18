-- Edge Functions use the service_role key to read user data (RLS bypassed, every
-- query filters by user_id). Newer Supabase projects don't grant tables to
-- service_role automatically, and 20261218000002 only covered the tables that
-- existed then, so public.resumes (added later) was unreadable to job-from-screenshot
-- and job-rescore: every job match failed with a 500.

grant all on public.resumes, public.ai_quota_limits to service_role;

-- Every table and sequence created from now on in public (by the migration role)
-- is granted to service_role, so this can't happen again. anon / authenticated
-- still get nothing by default: each table grants them exactly what they need.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
