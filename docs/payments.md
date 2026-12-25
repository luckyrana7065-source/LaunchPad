# Pro payments (website, Razorpay)

Pro is a **pass**: ₹499 for 1 month or ₹2,499 for 6 months, paid once on
`naukriswitch.com/pro`. It never renews by itself; buying again adds the time on after the
current Pro ends. Full refund if asked within 7 days (`/refunds`).

The app **shows** Pro (Settings > Plan, the higher limits) but never sells it or links to buying
it: Google Play and the App Store don't allow pointing people to another way to pay for digital
features. Before an App Store release, Pro must also be sold as an in-app purchase (guideline
3.1.1); TestFlight testing doesn't need it.

## How it works

1. `/pro` signs the person in with an email code (their app account only: `shouldCreateUser: false`).
2. "Pay" asks the `payments` Edge Function for an order (`action: 'order'`). The function reads
   the price from `public.plans`, creates a Razorpay order and saves a `payments` row.
3. Razorpay's checkout (checkout.js) takes UPI, card or net banking and returns
   `razorpay_payment_id` + `razorpay_signature`.
4. `action: 'confirm'` checks the signature (HMAC-SHA256 of `order_id|payment_id` with the key
   secret), fetches the payment, captures it if it was only authorized, and calls
   `record_payment`, which turns Pro on (or adds the time on). Calling it twice changes nothing.
5. Razorpay's **webhook** (`…/functions/v1/payments/webhook`, signed with the webhook secret) does
   the same for anyone who closed the page before step 4, and takes Pro back on a full refund.

Nothing on the website or in Vercel holds a secret: the key id reaches the browser in the order
answer. The secrets live only in Supabase.

## Setup (owner)

1. **Razorpay account** at dashboard.razorpay.com. Sign up as *Individual / Unregistered
   business* with your PAN and a savings account in your name. Website: `https://naukriswitch.com`.
   Razorpay checks that the site has: Terms (`/terms`), Privacy (`/privacy`), refunds and
   cancellation (`/refunds`), contact (`admin@naukriswitch.com` in the footer) and prices
   (`/pro`). If they ask for a phone number or address on the contact page, tell me.
2. **Test first** (works before KYC is approved): Dashboard > switch to *Test mode* >
   Account & Settings > API keys > *Generate test key*. Copy the Key ID (`rzp_test_…`) and the
   Key Secret into the commands below on your own computer, never into chat.
3. **Webhook**: Account & Settings > Webhooks > *Add new webhook*
   - URL: `https://trtxyknaszhrzqatddcr.supabase.co/functions/v1/payments/webhook`
   - Secret: a long random string (`openssl rand -hex 32`)
   - Events: `payment.captured`, `order.paid`, `refund.processed`
4. **Secrets in Supabase** (from the repository folder):
   ```
   npx supabase secrets set RAZORPAY_KEY_ID=rzp_test_... RAZORPAY_KEY_SECRET=... RAZORPAY_WEBHOOK_SECRET=...
   npx supabase db push
   npx supabase functions deploy payments --use-api
   ```
5. **Switch it on** (SQL editor): `update public.feature_flags set enabled = true where key = 'web_payments';`
6. **Try it**: open `/pro`, sign in with your app account's email, pay ₹499 with Razorpay's test
   UPI id `success@razorpay` (or test card 4111 1111 1111 1111, any future date, any CVV).
   Settings in the app should show *Pro until …*. Then refund it in the Razorpay dashboard: Pro
   from that payment ends.
7. **Go live** once KYC is approved: generate *live* keys (`rzp_live_…`), add the same webhook in
   live mode (it has its own secret), and run step 4 again with the live values.

Switch Pro off at any time with the same SQL and `false`: `/pro` then says "Pro opens soon".

## Giving Pro by hand (a refund dispute, a tester)

```sql
insert into public.subscriptions (user_id, plan_id, status, store, expires_at)
select id, 'pro_monthly', 'active', 'promotional', now() + interval '1 month' from auth.users where email = 'person@example.com'
on conflict (user_id) do update set plan_id = excluded.plan_id, status = 'active', store = 'promotional', expires_at = excluded.expires_at;
```

## Cheaper gateways

The code has one gateway file (`supabase/functions/payments/razorpay.ts`). Cashfree or PhonePe
would replace that file and the checkout script in `web/src/lib/pro.ts`; the database and the
rest stay.
