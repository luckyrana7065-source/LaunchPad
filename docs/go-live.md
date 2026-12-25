# Going live: what the owner does, in order

Everything in the code is ready. These steps happen in your accounts (GitHub, Vercel, Supabase,
your domain registrar, Resend), so only you can do them. Nothing has been switched on or paid for yet.

Three stages, each usable on its own:

| Stage | What people get | Blocked by |
|---|---|---|
| **A. Website live** | naukriswitch.com: home, job board, each job, legal pages | Steps 1–4 (about 1–2 hours) |
| **B. Employer portal working** | Companies sign in, verify, post jobs by link; jobs appear on the site and in the app; daily 05:00 check | Steps 5–12 |
| **C. App in the stores** | The app for everyone | Steps 13–20, above all the AI key (13) |

---

## A. The website (today)

1. **Put this work on the default branch.** The repository's default branch is
   `claude/sharp-planck-1gaofn` (there is no `main`). Open a pull request from
   `claude/quirky-knuth-ezkb92` into it and merge (it merges cleanly). Optional but tidy: in GitHub
   Settings → General, rename the default branch to `main`.
2. **Vercel Pro** (about $20 a month; the free plan is for non-commercial sites). Add New → Project →
   import the repository. Root Directory `web`; keep "Include files outside the root directory" on.
   Production branch: the default branch from step 1.
3. **Environment variables** in Vercel: `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Supabase → Project Settings → API). Deploy.
4. **Domain.** Vercel → Settings → Domains: add `naukriswitch.com` and `www.naukriswitch.com`; at your
   registrar add the records Vercel shows (an `A` record for the root, a `CNAME` for `www`).
   HTTPS is automatic. Check: open https://naukriswitch.com and https://naukriswitch.com/api/open-jobs/version/.

The job board is empty until stage B adds jobs; it says so and points people to the app.

## B. The employer portal and the jobs

5. **Supabase Pro** ($25 a month): the free plan pauses after a quiet week and keeps no backups.
6. **Database.** From the repository: `npx supabase link --project-ref <your-ref>`, then
   `npx supabase db push`. Then run `supabase/check-applied.sql` in the SQL editor: every row should say `true`.
7. **Cron and pg_net.** Supabase → Integrations: switch on **Cron** and **pg_net**. If `db push`
   printed "not scheduled" notices, run those migrations' `do $$ … cron.schedule … $$` blocks again
   in the SQL editor (`20270106000001_employer_job_links.sql` and `20270107000002_daily_job_check.sql`).
8. **Secrets.** Make one long random value (`openssl rand -hex 32`) and a second one for codes:
   - `npx supabase secrets set EMPLOYER_JOBS_CRON_SECRET=<first> EMPLOYER_OTP_SECRET=<second> RESEND_API_KEY=<from Resend> EMAIL_FROM="NaukriSwitch <employers@naukriswitch.com>"`
   - SQL editor, for the daily 05:00 check:
     `select vault.create_secret('https://<your-ref>.supabase.co', 'project_url');`
     `select vault.create_secret('<first>', 'employer_jobs_cron_secret');`
   - GitHub → Settings → Secrets and variables → Actions: secret `EMPLOYER_JOBS_CRON_SECRET`
     (the first value), secret `SUPABASE_ACCESS_TOKEN` (supabase.com → Account → Access Tokens),
     variable `SUPABASE_PROJECT_REF`.
9. **Functions.** GitHub → Actions → "Deploy Edge Functions" → Run workflow (deploys all of them), or
   `npx supabase functions deploy`. The ones these features need: `employer-jobs`,
   `employer-verify-email`, `job-rescore`, `job-from-screenshot`.
10. **Email.** In Resend, add the domain `naukriswitch.com` and set its DNS records at your registrar.
    Supabase → Auth → SMTP: Resend's SMTP details, so sign-in emails come from your domain (Supabase's
    own sender allows only a few an hour). Auth → Providers → Email on; Auth → Email Templates →
    Magic Link: include `<p>Your code: {{ .Token }}</p>`. Auth → URL Configuration: Site URL
    `https://naukriswitch.com`, redirect URL `https://naukriswitch.com/employer/`.
    Mailboxes for people to write to: `hello@` and `employers@naukriswitch.com` (your email host, or
    forwarding at your registrar).
11. **You as admin.** Sign in once on naukriswitch.com/employer, then in the SQL editor:
    `insert into public.admins (user_id) select id from auth.users where email = '<your email>';`
12. **Try it end to end.** Post one job link from the portal and publish it; within 5 minutes it is on
    naukriswitch.com/jobs and in the app's Open jobs. Then `select public.run_job_checks();` in the SQL
    editor should return 0 or more without an error.

**Reading a job link uses the AI** (the same reader as Scan a job). Until step 13, AI runs through the
bridge on your own computer (`docs/claude-bridge.md`), which must be running, and is allowed only for
your own use: fine for posting your own test jobs, not for other companies.

## C. The app

13. **AI for other people: an Anthropic API key, with a spending limit** (`docs/ai-at-scale.md`,
    decision 1; start at $100 a month). Your personal Claude plan can't serve other people. The API
    connection still has to be built (`ai-at-scale.md`, "What the AI needs"); ask for it when you're ready.
14. **Legal.** Fill in `src/features/legal/entity.ts` (company name, registered address, grievance
    officer, email, city, hosting region), then have a lawyer review the privacy notice and terms
    (DECISIONS row 7). Until then they show `[brackets]`.
15. **App identity** (do once, before the first store build: it can't change later):
    `app.json` still says `launchpad` for `slug`, `scheme` and the bundle id / package
    `app.launchpad.mobile`. Choose e.g. `com.naukriswitch.app` and I'll change them, with the AI
    prompt names left from the old name.
16. **Store accounts.** Google Play Console (one-off $25) and Apple Developer ($99 a year).
    Builds: `npx eas build` (an Expo account; `eas.json` is set up with the first build).
17. **App settings for store builds** (EAS secrets or `.env`): `EXPO_PUBLIC_SUPABASE_URL`,
    `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_JOBS_FEED_URL=https://naukriswitch.com/api/open-jobs/`,
    `EXPO_PUBLIC_SENTRY_DSN` (sentry.io, free to start), `EXPO_PUBLIC_POSTHOG_KEY` (EU region).
    A new development build is needed anyway: the app now uses `react-native-svg`.
18. **SMS sign-in.** MSG91 with DLT registration (DECISIONS row 6); it takes a few weeks, so start early.
19. **Store links on the website.** Once the app is published: Vercel variables
    `NEXT_PUBLIC_PLAY_STORE_URL` and `NEXT_PUBLIC_APP_STORE_URL`, then redeploy.
20. **Start-up credits.** AWS Activate can pay for Claude through Amazon (`ai-at-scale.md`, decision 6).

## What runs by itself once live

| When | What | Where |
|---|---|---|
| Every 5 minutes, at most | Website and app job lists refresh from the database | Vercel cache (`docs/website-scale.md`) |
| Every hour | Job links not yet published are read and published; any job still due its daily check is checked | GitHub workflow `employer-jobs.yml` |
| 05:00–07:29 IST daily | Every live job's link is checked; gone, closed or expired jobs are removed from the app and the site | Supabase Cron (`run_job_checks`) |
| Daily | Jobs past their deadline close | Supabase Cron (`close_expired_employer_jobs`) |
| Midnight IST | Each person's 3 free Job Fit checks (scans included) start again | `ai_quota_limits` |
