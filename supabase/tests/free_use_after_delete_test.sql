-- Free uses still count for 30 days after "Delete my account" (20270116000001_free_use_after_delete.sql).
-- Run by run.sh as the superuser, as Supabase's sign-in service deletes and creates accounts.

-- Earlier tests deleted accounts that had used AI this month, so records of theirs are kept now:
-- start from none, so the counts below are this test's own.
delete from public.free_use_holds;

-- Only the exact same email: dots and +tags make another address; capital letters and spaces don't.
do $$ begin
  assert public.free_use_email('j.smith+jobs@gmail.com') = 'j.smith+jobs@gmail.com', 'kept as it is';
  assert public.free_use_email('  J.Smith+Jobs@GMail.com ') = 'j.smith+jobs@gmail.com', 'case and spaces';
  assert public.free_use_keys('jsmith@gmail.com', null) <> public.free_use_keys('j.smith@gmail.com', null), 'BROKEN: Gmail dots ignored';
  assert public.free_use_keys('jsmith@gmail.com', null) <> public.free_use_keys('jsmith+jobs@gmail.com', null), 'BROKEN: +tag ignored';
  assert public.free_use_keys('jsmith@gmail.com', null) <> public.free_use_keys('jsmith@googlemail.com', null), 'BROKEN: googlemail taken for gmail';
  assert public.free_use_keys('JSmith@Gmail.com', null) = public.free_use_keys('jsmith@gmail.com', null), 'capital letters are the same address';
  assert public.free_use_email('not-an-email') is null, 'not an email';
  assert public.free_use_email('') is null and public.free_use_email(null) is null, 'empty';
  assert cardinality(public.free_use_keys(null, null)) = 0, 'no address, no key';
  assert cardinality(public.free_use_keys('a@example.com', '+91 98765 43210')) = 2, 'email and phone: two keys';
  assert public.free_use_keys(null, '+91 98765 43210') = public.free_use_keys(null, '919876543210'), 'a phone number by its digits';
  -- A keyed hash: not the plain SHA-256 anyone could work out from a list of addresses.
  assert public.free_use_keys('a@example.com', null) <> array[sha256(convert_to('email:a@example.com', 'UTF8'))], 'BROKEN: key made without the secret';
  assert (select length(key) from public.free_use_secret) = 32, 'a 32-byte secret';
end $$;

-- Asha uses her free allowance this month, then deletes her account.
insert into auth.users (id, email) values ('fd000000-0000-0000-0000-0000000000a1', 'asha.k@gmail.com');
do $$
declare
  asha uuid := 'fd000000-0000-0000-0000-0000000000a1';
begin
  for i in 1..3 loop
    assert public.consume_ai_quota(asha, 'job_screenshot'), format('Job Fit check %s of 3', i);
  end loop;
  assert not public.consume_ai_quota(asha, 'job_screenshot'), 'free Job Fit checks used up';
  assert public.consume_ai_quota(asha, 'resume_structure'), 'one résumé read';
  insert into public.interview_sessions (user_id, role_title, questions)
  values (asha, 'Data Analyst', '[{"category":"hr","text":"Tell me about yourself","lookingFor":"x"}]');
  insert into public.ai_calls (user_id, feature, requested_model, outcome, latency_ms, cost_usd_micros)
  values (asha, 'job_screenshot', 'm', 'ok', 1, 100000);
end $$;

delete from auth.users where id = 'fd000000-0000-0000-0000-0000000000a1';
do $$
declare
  h public.free_use_holds;
begin
  assert (select count(*) from public.free_use_holds) = 1, 'one record kept, under the email';
  select * into h from public.free_use_holds;
  assert h.key = (public.free_use_keys('asha.k@gmail.com', null))[1], 'kept under the key of her email';
  assert h.month = public.free_use_month(), 'this month';
  assert h.expires_at between now() + interval '29 days 23 hours' and now() + interval '30 days 1 minute', 'for 30 days';
  assert h.interview_rounds = 1 and h.ai_spend_usd_micros = 100000, 'interview round and AI spend kept';
  assert (select sum((e ->> 'count')::int) from jsonb_array_elements(h.ai_usage) e where e ->> 'feature' = 'job_screenshot') = 3, 'Job Fit checks kept';
  assert to_jsonb(h)::text not ilike '%asha%' and to_jsonb(h)::text not ilike '%gmail%', 'BROKEN: the address is kept';
  -- Everything else went with the account, as before.
  assert not exists (select 1 from public.ai_usage where user_id = 'fd000000-0000-0000-0000-0000000000a1'), 'usage rows deleted';
  assert not exists (select 1 from public.interview_sessions where user_id = 'fd000000-0000-0000-0000-0000000000a1'), 'interviews deleted';
end $$;

-- Another address, even one Gmail delivers to the same inbox, is another person: it starts fresh,
-- and doesn't use up her record.
insert into auth.users (id, email) values
  ('fd000000-0000-0000-0000-0000000000a2', 'ashak@gmail.com'),
  ('fd000000-0000-0000-0000-0000000000a3', 'asha.k+jobs@gmail.com');
do $$ begin
  assert public.consume_ai_quota('fd000000-0000-0000-0000-0000000000a2', 'job_screenshot'), 'BROKEN: an address without the dot counted as hers';
  assert public.consume_ai_quota('fd000000-0000-0000-0000-0000000000a3', 'job_screenshot'), 'BROKEN: an address with a +tag counted as hers';
  assert (select count(*) from public.free_use_holds) = 1, 'BROKEN: her record picked up by another address';
end $$;
delete from public.ai_usage where user_id in ('fd000000-0000-0000-0000-0000000000a2', 'fd000000-0000-0000-0000-0000000000a3');
delete from auth.users where id in ('fd000000-0000-0000-0000-0000000000a2', 'fd000000-0000-0000-0000-0000000000a3');

-- She signs up again with the same email: the month's free uses are spent.
insert into auth.users (id, email) values ('fd000000-0000-0000-0000-0000000000b1', 'Asha.K@gmail.com');
do $$
declare
  again uuid := 'fd000000-0000-0000-0000-0000000000b1';
begin
  assert not exists (select 1 from public.free_use_holds), 'the record goes once picked up';
  assert not public.consume_ai_quota(again, 'job_screenshot'), 'BROKEN: free Job Fit checks given again after deleting the account';
  assert not public.consume_ai_quota(again, 'resume_structure'), 'BROKEN: a free résumé read given again';
  assert public.consume_ai_quota(again, 'resume_rewrite'), 'what she hadn''t used is still there';
  assert public.interview_sessions_left(again) = 0, 'BROKEN: a free interview round given again';
  begin
    insert into public.interview_sessions (user_id, role_title, questions)
    values (again, 'Data Analyst', '[{"category":"hr","text":"Q","lookingFor":"x"}]');
    raise exception 'BROKEN: an interview round started again';
  exception when raise_exception then
    assert sqlerrm = 'interview_limit', 'unexpected error: ' || sqlerrm;
  end;
  -- Her AI spend counts with the new account's.
  assert public.ai_spend_ok(again), 'under the cap so far';
  insert into public.ai_calls (user_id, feature, requested_model, outcome, latency_ms, cost_usd_micros)
  values (again, 'resume_rewrite', 'm', 'ok', 1, 70000);
  assert not public.ai_spend_ok(again), 'BROKEN: AI spend from before deleting the account not counted';
end $$;

-- The app shows the same numbers, and they are in Download my data.
set role authenticated;
select set_config('request.jwt.claim.sub', 'fd000000-0000-0000-0000-0000000000b1', false);
do $$ begin
  assert (select used from public.my_fit_checks()) = 3, 'Job Fit checks shown as used';
  assert public.my_interview_sessions_left() = 0, 'interview rounds shown as used';
  assert (public.export_my_data() -> 'free_uses_carried') @> '[{"interview_rounds":1,"ai_spend_usd_micros":100000}]', 'carried counts missing from the data download';
  begin perform count(*) from public.free_use_holds; raise exception 'BROKEN: the app can read free_use_holds';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.free_use_secret; raise exception 'BROKEN: the app can read the secret';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.free_use_carried; raise exception 'BROKEN: the app can read free_use_carried';
  exception when insufficient_privilege then null; end;
  begin perform public.free_use_keys('a@example.com', null); raise exception 'BROKEN: the app can make keys';
  exception when insufficient_privilege then null; end;
  begin perform public.purge_free_use(); raise exception 'BROKEN: the app can purge';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
do $$ begin
  begin perform count(*) from public.free_use_holds; raise exception 'BROKEN: anon can read free_use_holds';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Deleted a second time: what both accounts used is kept, so a third sign-up is no way round it either.
delete from auth.users where id = 'fd000000-0000-0000-0000-0000000000b1';
insert into auth.users (id, email) values ('fd000000-0000-0000-0000-0000000000c1', 'asha.k@gmail.com');
do $$
declare
  third uuid := 'fd000000-0000-0000-0000-0000000000c1';
begin
  assert not public.consume_ai_quota(third, 'job_screenshot'), 'BROKEN: free Job Fit checks after a second delete';
  assert public.interview_sessions_left(third) = 0, 'BROKEN: interview round after a second delete';
  assert not public.ai_spend_ok(third), 'BROKEN: both accounts'' AI spend not counted';
  -- 1 rewrite by the second account, so 4 of 5 are left.
  for i in 1..4 loop
    assert public.consume_ai_quota(third, 'resume_rewrite'), format('rewrite %s of the 4 left', i);
  end loop;
  assert not public.consume_ai_quota(third, 'resume_rewrite'), 'BROKEN: rewrites of both accounts not added up';
end $$;
delete from auth.users where id = 'fd000000-0000-0000-0000-0000000000c1';
delete from public.free_use_holds;

-- Changing a new account's email to a deleted one's picks the record up too.
insert into auth.users (id, email) values ('fd000000-0000-0000-0000-0000000000d1', 'ravi.m@example.com');
select public.consume_ai_quota('fd000000-0000-0000-0000-0000000000d1', 'resume_structure');
delete from auth.users where id = 'fd000000-0000-0000-0000-0000000000d1';
insert into auth.users (id, email) values ('fd000000-0000-0000-0000-0000000000d2', 'other@example.com');
do $$ begin
  assert public.consume_ai_quota('fd000000-0000-0000-0000-0000000000d2', 'skill_check'), 'a new email starts fresh';
end $$;
update auth.users set email = 'Ravi.M@Example.com' where id = 'fd000000-0000-0000-0000-0000000000d2';
do $$ begin
  assert not public.consume_ai_quota('fd000000-0000-0000-0000-0000000000d2', 'resume_structure'), 'BROKEN: email change gets round it';
  assert not exists (select 1 from public.free_use_holds), 'picked up by the email change';
end $$;
-- Updating something else on the account doesn't pick anything up twice.
update auth.users set email = 'Ravi.M@Example.com', raw_user_meta_data = '{"name":"Ravi"}' where id = 'fd000000-0000-0000-0000-0000000000d2';
do $$ begin
  assert (select sum(count) from public.ai_usage where user_id = 'fd000000-0000-0000-0000-0000000000d2' and feature = 'resume_structure') = 1, 'counted once';
end $$;
delete from auth.users where id = 'fd000000-0000-0000-0000-0000000000d2';
delete from public.free_use_holds;

-- A phone number, written differently, is the same number. One record with an email and a phone
-- number is picked up once.
insert into auth.users (id, email, phone) values ('fd000000-0000-0000-0000-0000000000e1', 'meena@example.com', '+919876543210');
select public.consume_ai_quota('fd000000-0000-0000-0000-0000000000e1', 'resume_summary');
delete from auth.users where id = 'fd000000-0000-0000-0000-0000000000e1';
do $$ begin
  assert (select count(*) from public.free_use_holds) = 2 and (select count(distinct hold) from public.free_use_holds) = 1, 'one record, two keys';
end $$;
insert into auth.users (id, phone) values ('fd000000-0000-0000-0000-0000000000e2', '919876543210');
insert into auth.users (id, email) values ('fd000000-0000-0000-0000-0000000000e3', 'meena@example.com');
do $$ begin
  assert not public.consume_ai_quota('fd000000-0000-0000-0000-0000000000e2', 'resume_summary'), 'BROKEN: phone sign-up gets round it';
  assert public.consume_ai_quota('fd000000-0000-0000-0000-0000000000e3', 'resume_summary'), 'BROKEN: one record picked up twice';
  assert not exists (select 1 from public.free_use_holds), 'both keys go together';
end $$;
delete from auth.users where id::text like 'fd000000-%';
delete from public.free_use_holds;

-- No use this month: nothing is kept.
insert into auth.users (id, email) values ('fd000000-0000-0000-0000-0000000000f1', 'quiet@example.com');
delete from auth.users where id = 'fd000000-0000-0000-0000-0000000000f1';
do $$ begin
  assert not exists (select 1 from public.free_use_holds), 'BROKEN: a record kept for an account that used nothing';
end $$;

-- After 30 days, or once its month is over, a record limits nothing and goes.
insert into auth.users (id, email) values ('fd000000-0000-0000-0000-0000000000f2', 'old@example.com'), ('fd000000-0000-0000-0000-0000000000f3', 'last@example.com');
select public.consume_ai_quota('fd000000-0000-0000-0000-0000000000f2', 'resume_structure');
select public.consume_ai_quota('fd000000-0000-0000-0000-0000000000f3', 'resume_structure');
delete from auth.users where id in ('fd000000-0000-0000-0000-0000000000f2', 'fd000000-0000-0000-0000-0000000000f3');
update public.free_use_holds set expires_at = now() - interval '1 minute' where key = (public.free_use_keys('old@example.com', null))[1];
update public.free_use_holds set month = (public.free_use_month() - interval '1 month')::date where key = (public.free_use_keys('last@example.com', null))[1];
insert into auth.users (id, email) values ('fd000000-0000-0000-0000-0000000000f4', 'old@example.com'), ('fd000000-0000-0000-0000-0000000000f5', 'last@example.com');
do $$ begin
  assert public.consume_ai_quota('fd000000-0000-0000-0000-0000000000f4', 'resume_structure'), 'BROKEN: a record past its 30 days still counts';
  assert public.consume_ai_quota('fd000000-0000-0000-0000-0000000000f5', 'resume_structure'), 'BROKEN: last month''s uses count this month';
  assert not exists (select 1 from public.free_use_holds where key = (public.free_use_keys('last@example.com', null))[1]), 'last month''s record deleted once seen';
end $$;

-- The daily purge: records past their 30 days, and carried counts of months that are over.
insert into public.free_use_holds (key, hold, month, expires_at) values
  ('\x01', gen_random_uuid(), public.free_use_month(), now() - interval '1 second'),
  ('\x02', gen_random_uuid(), public.free_use_month(), now() + interval '1 day');
insert into public.free_use_carried (user_id, month, interview_rounds) values
  ('fd000000-0000-0000-0000-0000000000f4', (public.free_use_month() - interval '1 month')::date, 1),
  ('fd000000-0000-0000-0000-0000000000f4', public.free_use_month(), 1);
select public.purge_free_use();
do $$ begin
  assert (select array_agg(key) from public.free_use_holds) = array['\x02'::bytea], 'BROKEN: purge kept an expired record or removed a live one';
  assert (select array_agg(month) from public.free_use_carried) = array[public.free_use_month()], 'BROKEN: purge of carried counts';
end $$;
delete from auth.users where id::text like 'fd000000-%';
delete from public.free_use_holds;

select 'ALL_FREE_USE_AFTER_DELETE_TESTS_PASSED';
