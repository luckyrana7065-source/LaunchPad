-- Pro, paid on the website (owner, 2026-12-25). docs/payments.md has the setup.
--
-- Pro is a pass: 1 month (₹499) or 6 months (₹2,499), paid once on naukriswitch.com/pro through
-- the payment gateway (Razorpay). It doesn't renew by itself; buying again adds the time on. The
-- payments Edge Function makes the order, checks the gateway's signature (on the person's return
-- and on the gateway's webhook) and calls record_payment, which is the only way to turn Pro on.
-- The app only shows Pro: it sells nothing (store rules).

-- Off until the owner switches it on (after the gateway account is live).
insert into public.feature_flags (key, enabled, description)
values ('web_payments', false, 'Pro can be bought on naukriswitch.com/pro')
on conflict (key) do nothing;

alter table public.subscriptions drop constraint if exists subscriptions_store_check;
alter table public.subscriptions add constraint subscriptions_store_check
  check (store in ('app_store', 'play_store', 'promotional', 'web'));

-- One row per checkout. Kept when the account is deleted, without who paid (tax records): the
-- gateway's own record has the rest.
create table public.payments (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid references auth.users (id) on delete set null,
  plan_id             text not null references public.plans (id),
  amount_paise        integer not null check (amount_paise > 0),
  gateway             text not null default 'cashfree' check (gateway in ('cashfree', 'razorpay')),
  gateway_order_id    text not null unique check (char_length(gateway_order_id) <= 64),
  gateway_payment_id  text unique check (char_length(gateway_payment_id) <= 64),
  status              text not null default 'created' check (status in ('created', 'paid', 'refunded')),
  -- The Pro the payment gave: from when, until when.
  pro_from            timestamptz,
  pro_until           timestamptz,
  created_at          timestamptz not null default now(),
  paid_at             timestamptz,
  check (plan_id <> 'free')
);
create index payments_user_idx on public.payments (user_id, created_at desc) where user_id is not null;
create index payments_plan_idx on public.payments (plan_id);

alter table public.payments enable row level security;
create policy "payments: read own" on public.payments for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
grant select, insert, update, delete on public.payments to service_role;

-- How long a pass lasts.
create or replace function public.pass_length(plan text)
returns interval language sql immutable as $$
  select case plan when 'pro_monthly' then interval '1 month' when 'pro_6_months' then interval '6 months' end
$$;

-- A payment the gateway confirmed (its signature checked by the caller): marks it paid and turns Pro
-- on, or adds the time on to the Pro the person already has. Safe to call twice for the same payment
-- (the person's return and the webhook both do): only the first call gives Pro. Returns the Pro end
-- date, or null when the order is unknown or the amount isn't the order's.
create or replace function public.record_payment(order_id text, payment_id text, paid_paise integer)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  p public.payments%rowtype;
  current_until timestamptz;
  starts timestamptz;
begin
  select * into p from public.payments where gateway_order_id = order_id for update;
  if not found or p.amount_paise <> paid_paise then return null; end if;
  if p.status <> 'created' then return p.pro_until; end if;  -- already recorded
  if p.user_id is null then  -- the account was deleted before the payment came in
    update public.payments set status = 'paid', gateway_payment_id = payment_id, paid_at = now() where id = p.id;
    return null;
  end if;

  -- Pro left on a pass (or a promotion) carries on; the new pass starts when it ends.
  select expires_at into current_until from public.subscriptions
   where user_id = p.user_id and plan_id <> 'free' and status in ('active', 'grace_period') and expires_at > now()
   for update;
  starts := greatest(now(), coalesce(current_until, now()));

  update public.payments
     set status = 'paid', gateway_payment_id = payment_id, paid_at = now(),
         pro_from = starts, pro_until = starts + public.pass_length(p.plan_id)
   where id = p.id
   returning * into p;

  insert into public.subscriptions as s (user_id, plan_id, status, store, expires_at, updated_at)
  values (p.user_id, p.plan_id, 'active', 'web', p.pro_until, now())
  on conflict (user_id) do update
    set plan_id = excluded.plan_id, status = 'active', store = 'web', expires_at = excluded.expires_at, updated_at = now();
  return p.pro_until;
end;
$$;
revoke all on function public.record_payment(text, text, integer) from public, anon, authenticated;
grant execute on function public.record_payment(text, text, integer) to service_role;

-- A payment refunded in full: marked, and the Pro it gave is taken back (the rest of any other pass
-- stays). A part refund changes nothing here.
create or replace function public.record_refund(payment_id text, refunded_paise integer)
returns void language plpgsql security definer set search_path = public as $$
declare p public.payments%rowtype;
begin
  update public.payments set status = 'refunded'
   where gateway_payment_id = payment_id and status = 'paid' and amount_paise = refunded_paise
  returning * into p;
  if not found or p.user_id is null then return; end if;
  update public.subscriptions
     set expires_at = expires_at - (p.pro_until - p.pro_from), updated_at = now()
   where user_id = p.user_id and store = 'web' and expires_at is not null;
end;
$$;
revoke all on function public.record_refund(text, integer) from public, anon, authenticated;
grant execute on function public.record_refund(text, integer) to service_role;

-- What the app and the website show: Pro or not, and until when.
create or replace function public.my_plan()
returns table (plan_id text, pro boolean, pro_until timestamptz, store text)
language sql stable security definer set search_path = public as $$
  select coalesce(s.plan_id, 'free'), public.is_pro(auth.uid()), case when public.is_pro(auth.uid()) then s.expires_at end, s.store
    from (select auth.uid() as uid) me
    left join public.subscriptions s on s.user_id = me.uid
$$;
revoke all on function public.my_plan() from public, anon;
grant execute on function public.my_plan() to authenticated;

-- The terms now say how Pro is paid for (on the website, no auto-renewal) and refunded: everyone
-- is asked to agree again. Keep in step with src/features/legal/version.ts.
create or replace function public.current_policy_version()
returns text language sql immutable as $$ select '2026-12-26' $$;
