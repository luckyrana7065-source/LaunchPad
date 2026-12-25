-- Pro passes bought on the website: only record_payment turns Pro on, once per payment, adding
-- time to Pro already held; a full refund takes it back. Run after the migrations.
\set ON_ERROR_STOP 1

insert into auth.users (id, email, email_confirmed_at) values
  ('9a000000-0000-0000-0000-0000000000a1', 'payer@example.com', now()),
  ('9a000000-0000-0000-0000-0000000000a2', 'other@example.com', now());
insert into public.payments (user_id, plan_id, amount_paise, gateway_order_id) values
  ('9a000000-0000-0000-0000-0000000000a1', 'pro_monthly', 49900, 'order_T1'),
  ('9a000000-0000-0000-0000-0000000000a1', 'pro_6_months', 249900, 'order_T2'),
  ('9a000000-0000-0000-0000-0000000000a2', 'pro_monthly', 49900, 'order_T3');

-- Nobody signed in can write a payment, change one or call the functions that give Pro.
set role authenticated;
select set_config('request.jwt.claim.sub', '9a000000-0000-0000-0000-0000000000a1', false);
do $$ begin
  assert (select count(*) from public.payments) = 2, 'a person sees payments that aren''t theirs';
  begin perform public.record_payment('order_T1', 'pay_X', 49900); raise exception 'BROKEN: a person gave themselves Pro';
  exception when insufficient_privilege then null; end;
  begin update public.payments set status = 'paid'; raise exception 'BROKEN: a person marked a payment paid';
  exception when insufficient_privilege then null; end;
  begin insert into public.payments (user_id, plan_id, amount_paise, gateway_order_id) values (auth.uid(), 'pro_monthly', 100, 'order_F');
    raise exception 'BROKEN: a person made a payment row';
  exception when insufficient_privilege then null; end;
  assert not (select pro from public.my_plan()), 'Pro before paying';
end $$;
reset role;

do $$
declare first_until timestamptz; second_until timestamptz;
begin
  assert public.record_payment('order_T1', 'pay_T1', 100) is null, 'Pro given for the wrong amount';
  assert public.record_payment('order_NONE', 'pay_N', 49900) is null, 'Pro given for an unknown order';
  first_until := public.record_payment('order_T1', 'pay_T1', 49900);
  assert first_until between now() + interval '1 month' - interval '1 minute' and now() + interval '1 month', 'a month pass isn''t a month';
  assert public.record_payment('order_T1', 'pay_T1', 49900) = first_until, 'the same payment gave Pro twice';
  assert public.is_pro('9a000000-0000-0000-0000-0000000000a1'), 'no Pro after paying';
  -- A second pass starts when the first ends.
  second_until := public.record_payment('order_T2', 'pay_T2', 249900);
  assert second_until = first_until + interval '6 months', 'a new pass didn''t add on to the one held';
  assert (select expires_at from public.subscriptions where user_id = '9a000000-0000-0000-0000-0000000000a1') = second_until, 'Pro end date not saved';
  -- A part refund changes nothing; a full one takes back that pass only.
  perform public.record_refund('pay_T2', 1000);
  assert (select status from public.payments where gateway_order_id = 'order_T2') = 'paid', 'a part refund marked the payment refunded';
  perform public.record_refund('pay_T2', 249900);
  assert (select expires_at from public.subscriptions where user_id = '9a000000-0000-0000-0000-0000000000a1') = first_until, 'a refund didn''t take back its pass';
  assert public.is_pro('9a000000-0000-0000-0000-0000000000a1'), 'a refund took back another pass too';
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '9a000000-0000-0000-0000-0000000000a1', false);
do $$ begin
  assert (select pro and pro_until is not null and store = 'web' from public.my_plan()), 'my_plan doesn''t show Pro';
end $$;
reset role;

-- A deleted account's payments are kept without who paid; one paid after deletion gives no Pro.
delete from auth.users where id = '9a000000-0000-0000-0000-0000000000a2';
do $$ begin
  assert (select user_id from public.payments where gateway_order_id = 'order_T3') is null, 'a deleted account still linked to its payment';
  assert public.record_payment('order_T3', 'pay_T3', 49900) is null, 'Pro given to a deleted account';
  assert (select status from public.payments where gateway_order_id = 'order_T3') = 'paid', 'a payment after deletion not recorded';
end $$;

delete from public.payments where gateway_order_id like 'order_T%';
delete from auth.users where id = '9a000000-0000-0000-0000-0000000000a1';
\echo ALL_PAYMENTS_TESTS_PASSED
