-- The stores' review account is admin@aspirole.com (20270122000001_review_account_admin.sql). The
-- admin dashboard leaves it out of its numbers, in any case, and still leaves out the old
-- review@naukriswitch.com. review@aspirole.com was never given to a store, so it is a person again.
-- Run after the migrations, inside a transaction that is rolled back.
\set ON_ERROR_STOP 1
begin;

do $$ begin
  assert pg_get_functiondef(to_regprocedure('public.admin_insights(integer)')) like '%''admin@aspirole.com''%', 'the dashboard doesn''t leave out admin@aspirole.com';
  assert pg_get_functiondef(to_regprocedure('public.admin_insights(integer)')) not like '%review@aspirole.com%', 'the dashboard still names review@aspirole.com';
  assert obj_description(to_regprocedure('public.admin_insights(integer)'), 'pg_proc') not ilike '%naukri%', 'the dashboard''s description names the old site';
end $$;

delete from auth.users;
insert into auth.users (id, email) values
  ('ae000000-0000-0000-0000-000000000001', 'asha@example.com'),
  ('ae000000-0000-0000-0000-000000000002', 'Admin@Aspirole.com'),           -- the review account
  ('ae000000-0000-0000-0000-000000000003', 'Review@NaukriSwitch.com'),      -- the old review account
  ('ae000000-0000-0000-0000-000000000004', 'review@aspirole.com'),          -- never the review account: a person
  ('ae000000-0000-0000-0000-000000000005', 'administrator@aspirole.com'),   -- a person, not the review account
  ('ae000000-0000-0000-0000-000000000006', 'boss@example.com');
insert into public.admins (user_id) values ('ae000000-0000-0000-0000-000000000006');

set role authenticated;
select set_config('request.jwt.claim.sub', 'ae000000-0000-0000-0000-000000000006', true);
do $$ declare d jsonb := public.admin_insights(30); begin
  assert d #>> '{people,total}' = '3', 'BROKEN: the review account counted, or a person didn''t: ' || (d ->> 'people');
  assert d #>> '{people,new}' = '3', 'BROKEN: new: ' || (d ->> 'people');
end $$;

-- Still only for admins: the review account itself, signed in, gets nothing.
select set_config('request.jwt.claim.sub', 'ae000000-0000-0000-0000-000000000002', true);
do $$ begin
  perform public.admin_insights(30);
  raise exception 'BROKEN: the review account read the dashboard';
exception when insufficient_privilege then null;
end $$;
reset role;

-- Running the migration again changes nothing.
\ir ../migrations/20270122000001_review_account_admin.sql
set role authenticated;
select set_config('request.jwt.claim.sub', 'ae000000-0000-0000-0000-000000000006', true);
do $$ begin
  assert public.admin_insights(30) #>> '{people,total}' = '3', 'BROKEN: a second run changed the count';
end $$;
reset role;
rollback;
\echo ALL_REVIEW_ACCOUNT_TESTS_PASSED
