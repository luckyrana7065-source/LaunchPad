# Employer portal and open jobs

Employers post jobs on NaukriSwitch by pasting links to them. Candidates see those jobs on the app's Jobs page with their Job Fit, and Apply opens the employer's own page.

## The whole path

1. **Sign in.** The employer opens `naukriswitch.com/employer` and signs in with a one-time code sent to their work email (Supabase email sign-in; a new account is made the first time).
2. **Verify the company, once.** They enter the company's name and website. `employer-verify-email` (action `signed_in_email`) accepts the sign-in as proof when the session began with a code or link sent to that email within the hour, the email is at the website's domain, and the domain isn't a free or disposable provider. Otherwise a 6-digit code is sent to the work email (actions `send` and `verify`). The first person to verify a domain makes the company and becomes its owner; later people join it as recruiters. Nobody can take over a company someone else set up.
3. **Add links.** `add_job_link` stores each link as *waiting* (https only, the `#fragment` dropped, the same link twice is one row, up to 50 new links a company a day).
4. **Publish.** The **Publish to NaukriSwitch** button calls `employer-jobs` (action `process`) again and again until no link is waiting, showing progress. Each call reads up to 6 links (3 at a time):
   - The page is fetched with a guard against private addresses, at most 4 redirects, 12 seconds and 2 MB.
   - The posting's own JobPosting data (JSON-LD) is used first, else the page's text. LinkedIn, Naukri, Indeed and similar sites don't allow reading, so the employer pastes the job's text instead.
   - The AI job reader (`EXTRACTION_TEXT_SYSTEM_PROMPT`) turns it into a job; the same code as for candidates' scans normalises it.
   - The job is saved with the company's verified name and the employer's link as Apply. A job past its deadline is not published.
5. **Review.** A company's jobs wait for an admin (`/employer/admin`) while the company `jobs_need_review` and the `employer_job_review` flag is on. "Trust company" publishes its waiting jobs and lets later ones go live straight away.
6. **Live.** Live jobs show:
   - in the app: on the Jobs page (Open jobs) for every candidate, within about 5 minutes (the app reads the website's cached feed, `docs/website-scale.md`), with their Job Fit worked out on the phone from their main résumé, skills and onboarding answers, using the same shared code as the server (`computeJobFit`). Best fit first. Apply opens the employer's page; on return the app asks "Did you apply?", and yes puts the job on My jobs as Applied (`save_public_job`, then the fit is saved by `job-rescore` as for every job).
   - on the website: the job board at `naukriswitch.com/jobs/` (search, work mode, experience, city) and a page per job with Google JobPosting markup, read through `public_jobs` / `public_job`, which return only the post's own details.
7. **Closing.** The employer can mark a job filled (it leaves both lists; people who saved it see it closed) or remove the link. Jobs close by themselves the day after their deadline (`close_expired_employer_jobs`, daily). The hourly schedule also checks live jobs' pages (action `check`, each at most once a day) and closes those whose page is gone or says the job is closed.

Links left waiting are published by the hourly schedule (`.github/workflows/employer-jobs.yml`), so nothing is stuck if the employer closes the tab.

## What employers see

Only their company's links and jobs. Nothing about candidates: not who viewed, saved or applied. Sharing candidates' results with employers is ROADMAP Phase 6 and needs candidates' consent first.

## Where things are

| What | Where |
|---|---|
| Tables, access rules, functions | `supabase/migrations/20270106000001_employer_job_links.sql` (tests: `supabase/tests/employer_test.sql`) |
| Reading links | `supabase/functions/employer-jobs/` (`handler.ts`, `page.ts`, `fetch-page.ts`) |
| Company verification | `supabase/functions/employer-verify-email/` |
| Hourly schedule | `.github/workflows/employer-jobs.yml` |
| App: Open jobs | `src/features/jobs/open-jobs.ts`, `open-jobs-panel.tsx`, `open-job-screen.tsx`, `use-open-job-apply.tsx` |
| Website and portal | `web/` (see `web/README.md`) |

## Setting it up (owner)

1. **Database:** `npx supabase db push --remote` applies the migration (it switches on the `employer_portal` flag).
2. **Functions:** `npx supabase functions deploy employer-jobs employer-verify-email`.
3. **Schedule secret:** make a long random string (`openssl rand -hex 32`), then:
   - `npx supabase secrets set EMPLOYER_JOBS_CRON_SECRET=<it>`
   - in GitHub (Settings → Secrets and variables → Actions): the secret `EMPLOYER_JOBS_CRON_SECRET` with the same value, and the variable `SUPABASE_PROJECT_REF` (your project's id, from its URL).
4. **Email sign-in:** in Supabase, Auth → Providers → Email on. In Auth → Email Templates → Magic Link, include the code: `<p>Your code: {{ .Token }}</p>` (the link keeps working too). Auth → URL Configuration: Site URL `https://naukriswitch.com`, and add `https://naukriswitch.com/employer/` to the redirect URLs.
5. **Sending email from your domain:** verify `naukriswitch.com` in Resend (DNS records), and set Supabase Auth → SMTP to Resend so sign-in emails come from `@naukriswitch.com`, not Supabase's shared sender (which allows only a few emails an hour).
6. **You as admin:** in the SQL editor, `insert into public.admins (user_id) select id from auth.users where email = 'you@naukriswitch.com';` (after signing in once on the portal).
7. **Cron:** if the migration printed "Closing expired employer jobs not scheduled", switch on Cron under Integrations in the Supabase dashboard, then run the migration's `do $$ … cron.schedule … $$` block again in the SQL editor (it closes expired jobs daily).
8. **Website:** see `web/README.md`.
