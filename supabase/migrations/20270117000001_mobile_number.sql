-- ---------------------------------------------------------------------------
-- A mobile number, asked for once after sign-in, with Skip (owner, 2026-12-30). No SMS code checks
-- it (SMS comes back with MSG91 later), so it is kept apart from profiles.phone, which only ever
-- holds a number Supabase Auth has verified and is unique. Two people may type the same number.
-- Used only to contact the person about their account or a support request: never for marketing,
-- and never shared with employers.
--
-- mobile_asked_at: when the person saved a number or chose Skip, so the app asks only once (a number
-- can still be added, changed or removed in Settings). Null for everyone until then, existing
-- accounts included, so they are asked on their next open.
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists mobile text check (mobile ~ '^\+[1-9][0-9]{7,14}$'),
  add column if not exists mobile_asked_at timestamptz;

comment on column public.profiles.mobile is
  'Mobile number the person typed in, E.164. Not verified (no SMS code). For account and support contact only. See profiles.phone for a verified one.';
comment on column public.profiles.mobile_asked_at is
  'When the person saved a mobile number or skipped the question. Null: not asked yet.';

-- Saves the signed-in person's number (E.164, as the app sends it), or none: null on Skip, or to
-- remove it. Either way they have been asked. A number that isn't E.164 is refused by the check.
create or replace function public.save_my_mobile(p_mobile text default null)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  update public.profiles
     set mobile = nullif(btrim(p_mobile), ''),
         mobile_asked_at = now()
   where id = uid;
end $$;
revoke all on function public.save_my_mobile(text) from public, anon;
grant execute on function public.save_my_mobile(text) to authenticated;

-- The privacy notice now says a mobile number may be asked for, and what it is used for: everyone
-- is asked to agree again. Keep in step with src/features/legal/version.ts.
create or replace function public.current_policy_version()
returns text language sql immutable as $$ select '2026-12-30b' $$;
