-- Pro pricing changed by the owner (2026-12-20): ₹499 a month or ₹2,499 for 6 months.
-- The yearly plan is replaced by a 6-month plan. Pro can't be bought yet, so no real
-- subscription uses pro_yearly; it is removed only if nothing references it.

alter table public.plans drop constraint if exists plans_billing_period_check;
alter table public.plans add constraint plans_billing_period_check
  check (billing_period in ('none', 'month', 'six_months', 'year'));

update public.plans set price_inr = 499 where id = 'pro_monthly';

insert into public.plans (id, name, price_inr, billing_period)
values ('pro_6_months', 'Pro (6 months)', 2499, 'six_months')
on conflict (id) do update set name = excluded.name, price_inr = excluded.price_inr, billing_period = excluded.billing_period;

delete from public.plans p
where p.id = 'pro_yearly'
  and not exists (select 1 from public.subscriptions s where s.plan_id = p.id);

-- The terms state the price, so they changed: everyone is asked to agree again.
-- Keep in step with src/features/legal/version.ts.
create or replace function public.current_policy_version()
returns text language sql immutable as $$ select '2026-12-25' $$;
