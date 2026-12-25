# Launching NaukriSwitch: 50,000 active people, 7,500 on Pro

The steps in order. **You** marks what only you can do (your accounts, money, legal); **Claude** marks
code changes in this repository. Nothing has been switched on or paid for yet.

## Where things stand

| | Ready | Missing for this launch |
|---|---|---|
| Website and employer portal | Built, tested for 100,000 visitors at once | Hosting and domain (steps 9–12) |
| App features | Résumé, ATS, Job Fit, scans, tracker, interviews, sprints, Open jobs | — |
| Database and functions | Built, tested at 1 million accounts | Supabase Pro and set-up (steps 13–20) |
| **AI** | Runs through your own Claude plan on your computer, 3 calls at a time | **An API key and the API connection** (steps 7, 21): your plan can't serve other people |
| **Payments** | Plans and prices in the database (₹499 a month, ₹2,499 for 6 months) | **Razorpay, Google Play and Apple billing** (steps 4, 22): nobody can pay yet |
| Sign-in by SMS | Works with Twilio for testing | MSG91 with DLT (steps 6, 23) |
| Store builds | — | App id, build settings, store accounts (steps 3, 24) |

## How people will pay (Razorpay)

| Where | How | What you keep of ₹499 (₹423 after 18% GST) |
|---|---|---|
| **Website** naukriswitch.com/pro | Razorpay Subscriptions (UPI Autopay, cards) | about ₹410 (Razorpay 2% + about 1% for Subscriptions; check your rate card, and ask for a lower rate: you'll be above ₹5 lakh a month) |
| **Android app** | Google Play billing **and** Razorpay side by side; the person picks (Google's user choice billing, India) | Play: about ₹359 (15% fee). Razorpay: about ₹370 (Google still takes 11%, plus Razorpay's fee) |
| **iPhone app** | Apple In-App Purchase only (Apple's rule for digital subscriptions in India) | about ₹359 (15% in Apple's small business programme) |

Pro bought in one place works everywhere: all three write the same `subscriptions` table. The apps
may not tell people to go and buy on the website (both stores forbid it), so the website's Razorpay
checkout grows through your own marketing (Instagram, WhatsApp, colleges).

**Suggestion: launch on Android and the website first, iPhone a few weeks later.** Most job seekers in
India use Android, and it halves the payment work for launch day.

---

## Stage 0: start today (these take days or weeks)

1. **You. Company and GST.** A registered company (Private Limited or LLP) and GST registration:
   7,500 × ₹499 a month is about ₹4.5 crore a year, far above the GST threshold. Razorpay, the stores,
   MSG91's DLT and the legal pages all need the company's details.
2. **You. D-U-N-S number** for the company (free, from Dun & Bradstreet; can take a few weeks). Apple
   and Google need it for an organisation account.
3. **You. Store accounts as the company.** Google Play Console (one-off $25) and Apple Developer
   ($99 a year). An organisation account matters on Google Play: new personal accounts must first run
   a closed test with at least 12 testers for 14 days.
4. **You. Razorpay.** Sign up as the company, finish KYC, switch on **Subscriptions**, and add
   naukriswitch.com as the business website. Razorpay checks that the site shows prices, terms,
   privacy, a refund and cancellation policy and contact details (Claude adds the missing pages, step 22).
   Keep the Key ID and Key Secret for step 22; never paste them in chat.
5. **You. Google Play user choice billing (India).** In Play Console, enrol the app in the alternative
   billing programme for India (Policy → Payments). Read Google's current terms there: fees and
   reporting rules have changed before.
6. **You. MSG91 and DLT.** Register the company on a DLT portal (e.g. Jio or Airtel), get a sender ID
   and an OTP template approved, then link them in MSG91. Allow sending to India (+91) only.
7. **You. Anthropic API.** Make an account at console.anthropic.com as the company, add a card, set a
   **monthly spending limit** and an alert, and ask early for a higher usage tier: at 50,000 people the
   AI costs more than the lower tiers allow (see the cost table). Apply for start-up credits too
   (AWS Activate can pay for Claude through Amazon).
8. **You. Lawyer.** Fill in `src/features/legal/entity.ts` (company name, address, grievance officer,
   email, city, hosting region), then have a lawyer review the privacy notice, terms and the new refund
   policy.

## Stage 1: the website (one afternoon)

9. **You. Vercel Pro** (about $20 a month). Add New → Project → import the repository. Root Directory
   `web`; keep "Include files outside the root directory" on; production branch
   `claude/sharp-planck-1gaofn` (your main).
10. **You. Variables** in Vercel: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
    (Supabase → Project Settings → API). Deploy.
11. **You. Domain.** Vercel → Settings → Domains: `naukriswitch.com` and `www.naukriswitch.com`; add the
    records Vercel shows at your registrar. HTTPS is automatic.
12. **You. Check:** https://naukriswitch.com and https://naukriswitch.com/api/open-jobs/version/ open.

## Stage 2: the database and server (one evening)

13. **You. Supabase Pro** ($25 a month) and **Small compute** ($15): 50,000 accounts are about 1.2 GB.
    Pro includes 100,000 monthly active users. Turn on the spend cap only if you accept the app stopping
    at the limit; otherwise keep it off and set a billing alert.
14. **You. Database:** `npx supabase link --project-ref <your-ref>`, then `npx supabase db push`. Run
    `supabase/check-applied.sql` in the SQL editor: every row should say `true`.
15. **You. Integrations:** switch on **Cron** and **pg_net**. If `db push` printed "not scheduled",
    run those migrations' `do $$ … cron.schedule … $$` blocks again in the SQL editor.
16. **You. Secrets** (make two values with `openssl rand -hex 32`):
    - `npx supabase secrets set EMPLOYER_JOBS_CRON_SECRET=<first> EMPLOYER_OTP_SECRET=<second> RESEND_API_KEY=<from Resend> EMAIL_FROM="NaukriSwitch <employers@naukriswitch.com>"`
    - SQL editor: `select vault.create_secret('https://<your-ref>.supabase.co', 'project_url');` and
      `select vault.create_secret('<first>', 'employer_jobs_cron_secret');`
    - GitHub → Settings → Secrets and variables → Actions: secrets `EMPLOYER_JOBS_CRON_SECRET` and
      `SUPABASE_ACCESS_TOKEN`, variable `SUPABASE_PROJECT_REF`.
17. **You. Functions:** GitHub → Actions → "Deploy Edge Functions" → Run workflow.
18. **You. Email:** verify `naukriswitch.com` in Resend; Supabase → Auth → SMTP: Resend's details.
    Auth → Email Templates → Magic Link: add `<p>Your code: {{ .Token }}</p>`. Auth → URL Configuration:
    Site URL `https://naukriswitch.com`, redirect `https://naukriswitch.com/employer/`. Mailboxes
    `hello@` and `employers@`.
19. **You. Admin:** sign in once on naukriswitch.com/employer, then
    `insert into public.admins (user_id) select id from auth.users where email = '<your email>';`
20. **You. Security settings:** Auth → Signing keys: switch to asymmetric keys (fewer sign-in checks
    per AI call); Auth → Rate limits: keep the defaults.

## Stage 3: what Claude builds (in this order)

21. **Claude. AI through the API.** The API connection (`ClaudeTransport` in
    `supabase/functions/_shared/claude.ts`) with prompt caching, the API's errors turned into "busy,
    try again" or a retry, the cost of each call in `ai_calls`, a daily budget that stops AI before
    the spending limit, then the cheaper model first for each feature whose tests pass
    (`docs/ai-at-scale.md`, set-up C). **You:** `npx supabase secrets set ANTHROPIC_API_KEY=…` yourself.
22. **Claude. Payments.**
    - Website: a Pro page with Razorpay checkout (sign-in by phone, then pay), the refund and
      cancellation page, and a `razorpay-webhook` function that turns paid, renewed, failed and
      cancelled subscriptions into `subscriptions` rows (signature checked).
    - Android: Google Play billing with Razorpay as the user's choice, and the purchase checks and
      reports Google requires.
    - iPhone (if launched): Apple In-App Purchase.
    - In the app: the Pro screen, restore purchases, a grace period when a renewal fails, cancel
      anytime, no dark patterns.
    - **You:** put the Razorpay keys and webhook secret in Supabase secrets, and create the plans in
      Razorpay, Play Console and App Store Connect with the ids Claude gives you.
23. **Claude. SMS through MSG91** (Supabase's Send SMS hook), with the DLT template from step 6.
24. **Claude. Store builds.** The app id (`app.json` still says `launchpad`; pick one such as
    `com.naukriswitch.app`, it can't change after the first upload), `eas.json`, and the production
    settings, including `EXPO_PUBLIC_JOBS_FEED_URL=https://naukriswitch.com/api/open-jobs/`.
25. **Claude. Launch checks.** Security review (access rules, function sign-in, rate limits, secrets),
    start-up time on a low-end Android, accessibility, and a load test of the AI and payment paths at
    launch traffic.

## Stage 4: stores and launch

26. **You.** Sentry (crash reports) and PostHog (EU, usage) projects; give Claude the public keys.
27. **You. Store listings:** name, description, screenshots, the Data safety form (Google) and privacy
    labels (Apple); Claude drafts the text from the privacy notice.
28. **You.** Internal test with 5–10 people on real phones: sign up, scan a job, check a Job Fit,
    buy Pro with Razorpay and with Play, cancel, restore.
29. **You.** Submit for review. Release to 10% of people first, then 100% after two calm days.
30. **You.** Vercel variables `NEXT_PUBLIC_PLAY_STORE_URL` (and later `NEXT_PUBLIC_APP_STORE_URL`),
    then redeploy: the website's store badges become links.

## What it costs a month at 50,000 people and 7,500 on Pro

Assumes 70% of people use the AI (35,000, of whom 7,500 Pro), as in `docs/ai-at-scale.md`. $1 = ₹92.7.

| | A month |
|---|---|
| **AI, as it is set up today** | ₹4.5–10 lakh ($4,900–10,800) |
| **AI, with the cheaper model first (after its tests pass)** | **₹0.75–1.7 lakh ($810–1,800)** |
| Supabase Pro + Small compute | about ₹3,000–5,000 |
| Vercel Pro | about ₹1,900 |
| Sentry, PostHog, Resend | ₹0–15,000 (PostHog free if 1 phone in 10 sends) |
| SMS codes (MSG91) | about ₹11,000 once for 50,000 sign-ups, then a few thousand a month |
| Razorpay | about 3% of what's paid through Subscriptions (2% + about 1%), plus GST on the fee |
| Store fees | 15% of Play and Apple sales (11% on Razorpay in the Android app) |
| **Pro income after GST and fees** | **about ₹27–31 lakh** (7,500 × ₹359–410) |

## What runs by itself once live

| When | What |
|---|---|
| Every 5 minutes, at most | Website and app job lists refresh (Vercel cache) |
| Every hour | Waiting employer job links are published; any job still due its daily check is checked |
| 05:00–07:29 IST daily | Every live job's link is checked; gone, closed or expired jobs leave the app and the site |
| Daily | Jobs past their deadline close |
| Midnight IST | Each person's 3 free Job Fit checks (scans included) start again |
