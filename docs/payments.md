# Pro payments (website, Cashfree)

Pro is a **pass**: ₹499 for 1 month or ₹2,499 for 6 months, paid once on
`naukriswitch.com/pro`. It never renews by itself, and buying again adds the time on after the
current Pro ends. **Payments are final**: the policy at `/refunds` says no refunds, and that a
failed payment that took money is returned by the bank on its own.

The app **shows** Pro (Settings > Plan, and the higher limits) but never sells it or links to buying
it. Google Play and the App Store don't allow pointing people to another way to pay for digital
features. Before an App Store release, Pro must also be sold as an in-app purchase (guideline
3.1.1); TestFlight testing doesn't need it.

## Which gateway

**Cashfree Payments** is the default, chosen on 26 December 2026:

- It holds the RBI's final payment aggregator licence (December 2023, the same day as
  Razorpay's).
- Its UPI success rate is comparable to Razorpay's: published estimates put both at about 90–95%.
  No independent figures exist, and the payer's bank decides most failures.
- It's cheaper at the start: no platform fee on the first ₹20 lakh until 31 March 2027, against
  Razorpay's 90 days and ₹5 lakh.

**Razorpay** stays built in as a backup. If Cashfree turns down your KYC, or its success rate in
its dashboard runs clearly below what you expect, set Razorpay's secrets and
`PAYMENTS_GATEWAY=razorpay` (Supabase → Edge Functions → Secrets). New orders then go to Razorpay,
and orders already made still finish on Cashfree. Also tell Claude, so the website and privacy
notice name Razorpay.

## How it works

1. `/pro` signs the person in with an email code. Only existing app accounts can sign in there
   (`shouldCreateUser: false`).
2. They pick a pass and type a mobile number. Cashfree needs one for each payment; it isn't stored.
   "Pay" asks the `payments` Edge Function for an order. The function reads the price from
   `public.plans`, creates the Cashfree order, and saves a `payments` row.
3. Cashfree's checkout (cashfree.js, a pop-up) takes UPI, card or net banking.
4. The page then asks the function to confirm. The function asks **Cashfree's server** whether the
   order is `PAID`; nothing the browser says counts. It then calls `record_payment`, which turns Pro
   on or adds the time on. Calling it twice changes nothing.
5. Cashfree's **webhook** (`…/functions/v1/payments/webhook`, signed with your secret key) does
   the same for anyone who closed the page before step 4. If you ever refund someone yourself in
   the Cashfree dashboard, the webhook ends the Pro from that payment.

Nothing on the website or in Vercel holds a secret. The browser only gets a one-time payment
session id. The keys live only in Supabase.

## Setup (owner): `docs/launch-checklist.md`, Stage 6

The short version:

1. merchant.cashfree.com → sign up. Business type **Individual / Unregistered**: PAN, bank account,
   Aadhaar. Website `https://naukriswitch.com`.
2. **Test mode** → Developers → API Keys → generate. Then add these in Supabase → Edge Functions →
   Secrets:
   - `CASHFREE_APP_ID`
   - `CASHFREE_SECRET_KEY`
   - `CASHFREE_ENV` = `sandbox`
3. Payment Gateway → Developers → Webhooks → **Add Webhook Endpoint**:
   - URL: `https://trtxyknaszhrzqatddcr.supabase.co/functions/v1/payments/webhook`
   - Version: the newest offered
   - Events: payment success, and refund
4. Switch on: SQL `update public.feature_flags set enabled = true where key = 'web_payments';`
5. Test-pay at `/pro` with UPI ID `testsuccess@gocash`. Settings in the app shows *Pro until …*.
6. After KYC approval: switch the dashboard to live, generate **live** keys, add the same webhook
   in live mode, and set the secrets again with `CASHFREE_ENV` = `production`.

Switch Pro off at any time with the same SQL and `false`: `/pro` then says "Pro opens soon".

## Giving Pro by hand (a payment problem, a tester)

```sql
insert into public.subscriptions (user_id, plan_id, status, store, expires_at)
select id, 'pro_monthly', 'active', 'promotional', now() + interval '1 month' from auth.users where email = 'person@example.com'
on conflict (user_id) do update set plan_id = excluded.plan_id, status = 'active', store = 'promotional', expires_at = excluded.expires_at;
```

## Code

- `supabase/functions/payments/gateway.ts`: what a gateway must do.
- `cashfree.ts`: Cashfree's API, in the formats from its official SDK (`cashfree-pg` 6.x, API
  version 2026-01-01).
- `razorpay.ts`: the backup.
- `handler.ts`: the flow, the same for both.
- Website: `web/src/lib/pro.ts` (loads either checkout) and `web/src/components/pro-checkout.tsx`.
