-- Explicit privileges for the API roles.
-- Newer Supabase projects don't grant table access to `anon` / `authenticated`
-- automatically. Privileges say WHICH operations a role may attempt; the RLS
-- policies in the first migration still decide WHICH ROWS. Anything not
-- granted here is impossible from the app, whatever the policies say.

grant usage on schema public to anon, authenticated, service_role;

-- Edge Functions use service_role (bypasses RLS, server-side only).
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Public reference data (prices on the paywall, feature switches).
grant select on public.plans, public.feature_flags to anon, authenticated;

-- Signed-in users: read what RLS lets them see.
grant select on
  public.profiles,
  public.skills,
  public.user_skills,
  public.jobs,
  public.user_jobs,
  public.candidate_consents,
  public.subscriptions,
  public.organizations,
  public.org_members
to authenticated;

-- Profiles: only these columns are editable (email/phone/verified flags are
-- managed by Supabase Auth and synced by trigger).
grant update (full_name, age_confirmed_16_plus, onboarding_completed_at) on public.profiles to authenticated;

-- Skills on your own profile (new skills are added through add_skill()).
grant insert, update, delete on public.user_skills to authenticated;

-- Tracker: change status/notes or remove a job; fit scores are server-only.
grant update (tracker_status, applied_at, next_followup_at, notes) on public.user_jobs to authenticated;
grant delete on public.user_jobs to authenticated;

-- Consents: users grant and revoke their own.
grant insert, update, delete on public.candidate_consents to authenticated;

-- Functions the app calls directly, or that RLS policies call.
grant execute on function public.add_skill(text, smallint) to authenticated;
grant execute on function public.is_pro(uuid) to authenticated;
grant execute on function public.is_feature_enabled(text) to anon, authenticated;
grant execute on function public.is_org_member(uuid) to authenticated;

-- Helpers that must never be called from the app.
revoke execute on function public.sync_profile_from_auth() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.skill_slug(text) from public, anon;
