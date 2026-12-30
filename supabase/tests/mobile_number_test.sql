-- The mobile number asked for after sign-in (20270117000001_mobile_number.sql): saved by its owner
-- only, in E.164, not verified and not unique, and kept apart from the verified profiles.phone.
-- Run after the migrations. Each block raises an exception if a rule is broken.
\set ON_ERROR_STOP 1

insert into auth.users (id, email, email_confirmed_at) values
  ('ab000000-0000-0000-0000-0000000000a1', 'mobile1@example.com', now()),
  ('ab000000-0000-0000-0000-0000000000a2', 'mobile2@example.com', now());

-- Not asked yet: everyone starts there, existing accounts included.
do $$ begin
  assert (select mobile is null and mobile_asked_at is null from public.profiles where id = 'ab000000-0000-0000-0000-0000000000a1'), 'a new account starts unasked';
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'ab000000-0000-0000-0000-0000000000a1', false);
do $$ begin
  -- Skip: asked, no number.
  perform public.save_my_mobile(null);
  assert (select mobile is null and mobile_asked_at is not null from public.profiles where id = auth.uid()), 'Skip is remembered';
  -- Saved later from Settings.
  perform public.save_my_mobile('+919876543210');
  assert (select mobile from public.profiles where id = auth.uid()) = '+919876543210', 'number saved';
  assert (select phone is null and not phone_verified from public.profiles where id = auth.uid()), 'BROKEN: a typed number counted as verified';
  -- Not E.164: refused, and the saved one kept.
  begin perform public.save_my_mobile('98765 43210'); raise exception 'BROKEN: a number without its country code saved';
  exception when check_violation then null; end;
  begin perform public.save_my_mobile('+91abc'); raise exception 'BROKEN: letters saved as a number';
  exception when check_violation then null; end;
  assert (select mobile from public.profiles where id = auth.uid()) = '+919876543210', 'the saved number is kept after a refusal';
  -- Removed: no number, still asked.
  perform public.save_my_mobile('  ');
  assert (select mobile is null and mobile_asked_at is not null from public.profiles where id = auth.uid()), 'removed, and not asked again';
  perform public.save_my_mobile('+919876543210');
  -- Only through save_my_mobile: the columns, and the verified phone, can't be written directly.
  begin update public.profiles set mobile = '+911234567890' where id = auth.uid(); raise exception 'BROKEN: mobile written directly';
  exception when insufficient_privilege then null; end;
  begin update public.profiles set mobile_asked_at = null where id = auth.uid(); raise exception 'BROKEN: mobile_asked_at written directly';
  exception when insufficient_privilege then null; end;
  begin update public.profiles set phone = '+911234567890' where id = auth.uid(); raise exception 'BROKEN: phone written directly';
  exception when insufficient_privilege then null; end;
  -- In Download my data.
  assert public.export_my_data() -> 'profile' ->> 'mobile' = '+919876543210', 'mobile missing from the data download';
end $$;

-- Someone else: can type the same number (nothing proves whose it is), and can't see or change the first person's.
select set_config('request.jwt.claim.sub', 'ab000000-0000-0000-0000-0000000000a2', false);
do $$ begin
  perform public.save_my_mobile('+919876543210');
  assert (select mobile from public.profiles where id = auth.uid()) = '+919876543210', 'the same number for a second account';
  assert (select count(*) from public.profiles where mobile is not null) = 1, 'BROKEN: another person''s number is readable';
end $$;
reset role;
do $$ begin
  assert (select mobile from public.profiles where id = 'ab000000-0000-0000-0000-0000000000a1') = '+919876543210', 'BROKEN: the first number changed';
end $$;

set role anon;
do $$ begin
  begin perform public.save_my_mobile('+919876543210'); raise exception 'BROKEN: anon saved a number';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Signed out (no user in the token): refused.
set role authenticated;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  begin perform public.save_my_mobile('+919876543210'); raise exception 'BROKEN: saved without a user';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Supabase Auth changing the account (a verified email, a new sign-in method) keeps the typed number.
update auth.users set email_confirmed_at = now(), raw_app_meta_data = '{"providers":["email","google"]}' where id = 'ab000000-0000-0000-0000-0000000000a1';
do $$ begin
  assert (select mobile from public.profiles where id = 'ab000000-0000-0000-0000-0000000000a1') = '+919876543210', 'BROKEN: an auth update wiped the number';
  assert public.current_policy_version() = '2026-12-30b', 'policy version';
end $$;

-- Deleted with the account, and never part of the 30-day free-use record (nothing checks it is theirs).
delete from public.free_use_holds;
select public.consume_ai_quota('ab000000-0000-0000-0000-0000000000a1', 'resume_structure');
delete from auth.users where id::text like 'ab000000-%';
do $$ begin
  assert not exists (select 1 from public.profiles where id::text like 'ab000000-%'), 'profiles deleted with the accounts';
  assert (select count(*) from public.free_use_holds) = 1, 'one record, under the email only';
end $$;
delete from public.free_use_holds;

select 'ALL_MOBILE_NUMBER_TESTS_PASSED';
