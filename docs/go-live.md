# Launching NaukriSwitch

In two parts, each in order. **You** marks what only you can do (your accounts, money, details);
**Claude** marks code changes in this repository. You are launching as an individual for now, not a
company: everything in Part 1 works that way.

- **Part 1: the website and the employer portal** (naukriswitch.com): about one weekend.
- **Part 2: the app and payments.** Updated 25 December 2026: Pro is sold on the website as a pass
  (`docs/payments.md`). The steps for the stores and the launch are in **`docs/launch-checklist.md`**,
  which replaces steps 20–32 below where they differ.

---

## Part 1: the website and the employer portal

### Before you start

1. **You. Your details for the legal pages.** The privacy notice and terms say who runs NaukriSwitch;
   until filled in they show `[brackets]` and a "draft" note. Send Claude:
   - the name that runs it: your own name (e.g. "Your Name, trading as NaukriSwitch")
   - the address to show (it is public: a business or virtual-office address keeps your home private)
   - the Grievance Officer (you can be it) and an email for it, e.g. `grievance@naukriswitch.com`
   - your city (for the courts clause) and the Supabase region you will pick (e.g. Mumbai)
2. **Claude.** Fills in `src/features/legal/entity.ts`, so the website's legal pages are complete.
   A lawyer's review is still wise before many people sign up.

### The website (one afternoon)

3. **You. Vercel Pro** (about $20 a month; a personal account is fine, but the free plan is for
   non-commercial sites only). On vercel.com: Add New → Project → import the GitHub repository.
   - Root Directory: `web`
   - Keep "Include files outside the root directory" on (the legal pages read the app's text)
   - Production branch: `claude/sharp-planck-1gaofn` (your main)
4. **You. Two variables** in Vercel → Settings → Environment Variables, from Supabase → Project
   Settings → API: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Then Deploy.
5. **You. Your domain.** Vercel → Settings → Domains: add `naukriswitch.com` and
   `www.naukriswitch.com`. At your domain registrar, add the records Vercel shows (an `A` record for the
   root, a `CNAME` for `www`). HTTPS turns on by itself within minutes to an hour.
6. **You. Check** that https://naukriswitch.com opens, and https://naukriswitch.com/api/open-jobs/version/
   shows a short line of text. The job board says "no jobs yet" until employers post.

### The database and server (one evening)

7. **You. Supabase Pro** ($25 a month): the free plan pauses after a quiet week and keeps no backups.
   The included compute is enough for the website and portal; move to Small ($15) when the app launches.
8. **You. The database.** On your computer, in the repository folder:
   ```bash
   npx supabase link --project-ref <your-project-ref>
   ```
   ```bash
   npx supabase db push
   ```
   Then paste `supabase/check-applied.sql` into Supabase's SQL editor and run it: every row should say `true`.
9. **You. Scheduled jobs.** Supabase → Integrations: switch on **Cron** and **pg_net**. If step 8
   printed a "not scheduled" notice, open those two migrations
   (`20270106000001_employer_job_links.sql`, `20270107000002_daily_job_check.sql`), copy their
   `do $$ … cron.schedule … $$` block into the SQL editor and run it.
10. **You. Email sending.** At resend.com (free to start), add the domain `naukriswitch.com` and add
    the DNS records it shows at your registrar. Create an API key.
11. **You. Secrets.** Make two long random values (`openssl rand -hex 32`, twice). Then:
    ```bash
    npx supabase secrets set EMPLOYER_JOBS_CRON_SECRET=<first> EMPLOYER_OTP_SECRET=<second> RESEND_API_KEY=<from Resend> EMAIL_FROM="NaukriSwitch <admin@naukriswitch.com>"
    ```
    In the SQL editor, for the daily 05:00 job check:
    ```sql
    select vault.create_secret('https://<your-project-ref>.supabase.co', 'project_url');
    select vault.create_secret('<first>', 'employer_jobs_cron_secret');
    ```
    In GitHub → Settings → Secrets and variables → Actions: secrets `EMPLOYER_JOBS_CRON_SECRET` (the
    first value) and `SUPABASE_ACCESS_TOKEN` (supabase.com → Account → Access Tokens), and the
    variable `SUPABASE_PROJECT_REF`.
12. **You. Deploy the server functions.** GitHub → Actions → "Deploy Edge Functions" → Run workflow.
13. **You. Sign-in emails for employers.** In Supabase → Auth:
    - SMTP Settings: Resend's SMTP details (so emails come from your domain; Supabase's own sender
      allows only a few an hour)
    - Providers → Email: on
    - Emails → Templates → **both** Confirm signup and Magic Link: the code (`{{ .Token }}`), as in
      step 1.6 of `docs/launch-checklist.md`. Supabase's own template has only a link, and the site asks for a code
    - URL Configuration: Site URL `https://naukriswitch.com`; Redirect URLs: add
      `https://naukriswitch.com/employer/` and `https://naukriswitch.com/admin/`
14. **You. Mailbox** people will write to: `admin@naukriswitch.com` (the one address on the site,
    the portal and the legal pages), through your email host or your registrar's free forwarding.
15. **You. Make yourself admin.** Sign in once in the app (any email) or at
    naukriswitch.com/employer (work email), then in the SQL editor:
    ```sql
    insert into public.admins (user_id) select id from auth.users where email = '<your email>';
    ```
    Then naukriswitch.com/admin shows the dashboard (`docs/insights.md`) and links to job review.

### Reading employers' job links (AI)

When an employer pastes a job link, the AI reads the posting; the app's AI features (résumé, job
scans, Job Fit, interviews) use the same connection. With the `ANTHROPIC_API_KEY` secret set, every
AI call goes to Anthropic's API. Without it, calls go through your own Claude plan on your computer
(`docs/claude-bridge.md`), which is allowed only for your own use.

16. **You. Anthropic API account** at console.anthropic.com (an individual account is fine). Add a
    card, set a **monthly spending limit** (start at $50) and an email alert: at the limit the API
    stops answering and the app shows "AI unavailable", so you never pay more than the limit. Each
    job link costs well under ₹1 to read.
17. **Done (Claude). The API connection** (`supabase/functions/_shared/claude-api.ts`): the same
    models per feature as today, answers checked against each feature's format, one automatic retry
    when the API is busy, system prompts cached to cut cost, and each call's cost recorded in
    `public.ai_calls.cost_micros`. **You:** create an API key in the Console (API keys → Create key),
    then on your computer, in the repository folder (never paste the key in chat):
    ```bash
    npx supabase secrets set ANTHROPIC_API_KEY=<your key> --project-ref trtxyknaszhrzqatddcr
    ```
    Then deploy the functions again (`npx supabase functions deploy --use-api`). It takes effect at
    once; you can switch the bridge off. To see what AI costs, in the SQL editor:
    ```sql
    select feature, count(*), round(sum(cost_micros) / 1e6, 2) as usd
    from public.ai_calls where created_at > now() - interval '1 day' group by 1 order by 3 desc;
    ```

### Open the portal

18. **You. Try it end to end.** Post one real job link at naukriswitch.com/employer and publish it.
    Within 5 minutes it is on naukriswitch.com/jobs. In the SQL editor,
    `select public.run_job_checks();` should run without an error.
19. **You. Invite your first companies.** Each verifies its work email. Their jobs wait for your
    approval at naukriswitch.com/employer/admin; "Trust company" lets their later jobs go live straight away.

**What runs by itself from now on:** job lists refresh every 5 minutes at most; waiting job links are
published every hour; every live job's link is checked daily from 05:00 IST and removed if it's gone,
closed or expired; jobs past their deadline close daily.

---

## Part 2: payments in the app (after Part 1)

> **Changed on 25–26 December 2026.** Pro is now a pass (no auto-renewal, no refunds) bought on the
> website through Cashfree (Razorpay kept as a backup); the apps show Pro but don't sell it. Sign-in is by email code, so MSG91 waits
> until after the first customers. App id, `eas.json` and launch checks are done. Follow
> `docs/payments.md` and `docs/launch-checklist.md`; the table and steps below are the earlier plan,
> kept for when in-app purchases come.

Payments come once the app is in the stores, so this part starts with the app.

### How people will pay

| Where | How | You get from ₹499 (before GST) |
|---|---|---|
| **Website** naukriswitch.com/pro | Razorpay Subscriptions (UPI Autopay, cards) | about ₹481 (2% + about 1% for Subscriptions, plus GST on that fee) |
| **Android app** | Google Play billing **and** Razorpay; the person picks (Google's user choice billing, India) | Play about ₹424 (15%); Razorpay about ₹427 (Google keeps 11%, plus Razorpay) |
| **iPhone app** | Apple In-App Purchase only (Apple requires it for subscriptions) | about ₹424 (15%) |

Pro bought anywhere works everywhere. The apps may not send people to the website to buy (both stores
forbid it), so website sales come from your own marketing. Suggested: Android first, iPhone later.

### Start early (these take days or weeks)

20. **You. Razorpay account.** Razorpay accepts individuals and sole proprietors (PAN and a bank
    account). During sign-up, check that your account type gets **Subscriptions**; some products need
    a registered business.
21. **You. GST registration** (as an individual, with your PAN): needed once yearly sales pass
    ₹20 lakh (for 7,500 on Pro that is within the first month), and Razorpay may ask for it.
22. **You. Google Play Console** (one-off $25, personal account). A new personal account must run a
    closed test with at least 12 testers for 14 days before releasing to everyone, so start it early.
    Later: Apple Developer ($99 a year) when you add iPhone.
23. **You. MSG91 and DLT** for the SMS sign-in codes: register on a DLT portal (e.g. Jio or Airtel)
    as an individual or proprietor, get a sender ID and an OTP template approved, link them in MSG91.

### The app in the Play Store

24. **You. Choose the app id**, e.g. `com.naukriswitch.app`. It can never change after the first
    upload (`app.json` still says `launchpad`).
25. **Claude. Store builds:** the app id, `eas.json`, production settings
    (`EXPO_PUBLIC_JOBS_FEED_URL=https://naukriswitch.com/api/open-jobs/` and the rest), SMS through
    MSG91, and launch checks (security, start-up time on a low-end Android, accessibility, a load test).
26. **You.** Sentry and PostHog (EU) projects for crash reports and usage; give Claude the public keys.
27. **You.** The Play listing: description, screenshots, the Data safety form (Claude drafts the text).
    Run the closed test with your 12+ testers.

### Payments

28. **You. Google Play user choice billing.** Play Console → Policy → Payments: enrol in alternative
    billing for India; read Google's current fee and reporting terms there.
29. **Claude. Payments:**
    - Website: a Pro page with Razorpay checkout, a refund and cancellation page (Razorpay checks for
      one), and a `razorpay-webhook` function that turns paid, renewed, failed and cancelled
      subscriptions into Pro (signature checked).
    - Android app: Google Play billing with Razorpay as the person's choice, and the reports Google requires.
    - In the app: the Pro screen, restore purchases, a grace period when a renewal fails, cancel anytime.
30. **You.** Create the plans (₹499 a month, ₹2,499 for 6 months) in Razorpay and in Play Console with
    the ids Claude gives you, and put the Razorpay keys and webhook secret in Supabase secrets.
31. **You. Test with real money:** buy Pro with Razorpay on the website and in the app, and with
    Play; cancel; restore on a second phone. Refund yourself afterwards.
32. **You. Release.** Submit to Play, release to 10% of people, then 100% after two calm days. Add
    `NEXT_PUBLIC_PLAY_STORE_URL` in Vercel and redeploy: the website's store badge becomes a link.

### What it costs a month at 50,000 people, 7,500 on Pro

| | A month |
|---|---|
| AI, as set up today | ₹4.5–10 lakh |
| AI, with the cheaper model first (after its tests pass) | ₹0.75–1.7 lakh |
| Supabase Pro + Small compute, Vercel Pro | about ₹5,000–7,000 |
| Sentry, PostHog, Resend | ₹0–15,000 |
| SMS codes | about ₹11,000 once for 50,000 sign-ups, then a few thousand |
| **Pro income after fees** (before GST) | **about ₹32–36 lakh** (7,500 × ₹424–481) |

Details: `docs/ai-at-scale.md` (AI), `docs/scaling.md` (database), `docs/website-scale.md` (website),
`docs/employer-portal.md` (portal).
