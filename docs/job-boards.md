# Jobs found on companies' job boards

Every hour Aspirole reads the open jobs of a list of top companies, straight from the hiring
software they post jobs with, and lists the newest on the app's Jobs page and the website's job
board. Each shows under the company's own name, marked **Found by Aspirole**, and Apply opens
the company's own page. At least 75% of the jobs listed this way are in India (owner, 2026-12-29:
`docs/DECISIONS.md`).

## Where the jobs come from

Many companies post their jobs with one of four hiring tools, each of which publishes every
company's open jobs as a public feed, free and with no key:

| Board | Feed | Notes |
|---|---|---|
| Greenhouse | `boards-api.greenhouse.io/v1/boards/{company}/jobs?content=true` | the whole post in the list |
| Lever | `api.lever.co/v0/postings/{company}?mode=json` (`api.eu.lever.co` for accounts in Europe) | the whole post in the list |
| Ashby | `api.ashbyhq.com/posting-api/job-board/{company}?includeCompensation=true` | the whole post, with pay when shown |
| SmartRecruiters | `api.smartrecruiters.com/v1/companies/{company}/postings` | 100 a page; the post from each job's own page |

LinkedIn, Naukri, Indeed and Glassdoor have no open feed and don't allow reading their pages, so
jobs found there can't be listed this way. Companies on Workday, SuccessFactors, Taleo, Darwinbox,
Keka or their own careers site aren't read either: most of the largest companies, and most Indian
ones. On 2026-12-29, 287 of the 1,003 top companies worldwide and 21 of the 546 Indian ones had a
board worth reading: 45,034 open jobs, 3,039 of them in India (`docs/job-board-companies.md`).

## The list of companies

`supabase/functions/_tools/job-boards/candidates.txt` names the companies to look for, top first:
1,003 worldwide and 546 founded in India. `npm run job-boards` tries the names each one's board
might know it by and keeps a board only when it is that company:

- Greenhouse and SmartRecruiters give the company's name: it must be the same, give or take "Pvt
  Ltd" or "Inc", or followed only by words like "Group" or "Software" ("Air" is not Air India);
- on Lever and Ashby, which give no name, a third of the posts read must name the company;
- a board needs at least 5 open jobs (on SmartRecruiters, 5 in India); a SmartRecruiters account
  with a number after the name ("Meta1"), which it gives when the name was taken, needs 50: such
  accounts with a few jobs under a big brand's name are not that company's, and could be anyone's;
- a company on the India list needs a fifth of its jobs in India: else it is another company of
  that name (Titan, Leap and Bounce on Ashby are American).

It keeps the first 500 worldwide and the first 300 in India that pass, and writes:

- `supabase/migrations/20270113000002_seed_job_sources.sql`, the list for the database (safe to run again);
- `docs/job-board-companies.md`, the list for people, with each company's open jobs and how many are in India that day.

To add a company, add its name where it ranks in `candidates.txt` (with its board's name if the
guess would miss it: `Weights & Biases [greenhouse:wandb]`), run `npm run job-boards`, and apply
the new migration. A board that answers "no such company" three hours in a row is switched off
(`job_sources.enabled`); the admin can see each one's last read and error in `job_sources`.

## Every hour

Supabase Cron calls `employer-jobs` every 10 minutes (`run_found_jobs()`, migration
`20270113000001_job_boards.sql`), with the same two Vault secrets as the daily job check
(`docs/employer-portal.md`, step 8). The hourly GitHub workflow does the same as a backup.

1. **Discover** (`{"action":"discover"}`, schedule or admin only). Each call takes up to 10
   companies not read in the last hour and reads their feeds one at a time: the biggest, OpenAI's
   (15 MB), takes about 230 MB while it is read, of the 256 MB a function has, and a feed over
   20 MB is not read. Greenhouse's list is read without the posts, and SmartRecruiters' for the
   jobs in India only (its big companies list thousands of shop and warehouse jobs elsewhere).
   For each feed it:
   - notes every job in it (`seen`), and whether the whole feed was read;
   - takes up to 40 jobs posted in the last 30 days that it hasn't seen before: those in India
     first, then remote ones, then the rest, newest first in each (so a big company's few Indian
     jobs aren't left behind its newest ones elsewhere), and reads each one's post (from the list,
     or from the job's own page on Greenhouse and SmartRecruiters). A job's own page is one more
     request, so of the new jobs outside India at most 5 pages are read a read, 2 at a time
     (`OTHER_PAGES_PER_READ` in `handler.ts`); those in India are all read. At 40 a board an hour,
     Greenhouse was asked for thousands of pages an hour, mostly for jobs abroad that the queue
     (below) would never list, and it turned many reads away;
   - builds each one's text: title, company, location, work mode, then the post;
   - records them (`record_job_feed`): what's in India comes from the location and country
     (`inIndia` in `feeds.ts`: Indian cities, states and "India"; not Indiana).
   A 10-minute run sends one call per 10 companies due, and at most a fifth of the list
   (`found_jobs_discover_calls`, migration `20270114000001`): 7 calls for 308 companies, at most
   16. So the reads are spread over the hour, and each company is still read about once an hour.
   (The first round, at up to 16 calls at once, read every company within minutes: Greenhouse
   turned away 78 of them with "too many requests", and they all came due together again.)
   A board that answers "too many requests" (429) or is briefly down (500, 502, 503, 504), or a
   dropped connection, is asked again after about 1 second and then 3, or after the wait its
   `Retry-After` asks, up to 5 (`fetch-feed.ts`). Still no answer: the read is noted in
   `last_error` as `busy` (the board's last answer was 429, migration `20270114000002`) or
   `unreachable` (down, a timeout, a dropped connection, a refusal), and tried again within the
   hour. A board is switched off only after answering "no such company" three times in a row.
2. **Queue** (`queue_found_jobs()`, after each discover). The newest found jobs go on the queue
   that employers' links use (`employer_job_links`), under Aspirole's own account (`finds_jobs`):
   - at most `found_jobs_per_day()` a day, India time (300; each is one AI reading);
   - jobs outside India never pass a quarter of those listed (live, or waiting to be read): with
     the 75% share, every 3 jobs listed in India let 1 other in, remote ones first. If India runs
     short, fewer jobs are listed in all, rather than more from abroad;
   - Indian jobs newest first.
3. **Process** (`{"action":"process"}`). The AI job reader turns each into a job, as for an
   employer's link (`docs/employer-portal.md`, step 4), named after the company. Employers' own links
   are read first. Jobs found on boards go live without review: the board is the company's own.
   A found job's description is the board's own post, exactly as the board gives it, not the
   reader's retyped copy: on 2027-01-01 the reader wrote "placeholder" for a long InMobi post
   (`job-from-screenshot/transcript.ts`; jobs saved before were repaired by
   `20270120000001_job_descriptions.sql`).
4. **Closing.** A job closes when it is missing from two complete reads of its company's feed in a
   row (a read cut short closes nothing). The daily page check skips these jobs. Jobs found but not
   listed are forgotten after 30 days.

## What it costs

The feeds are free. Each job listed costs one AI reading (Haiku, about ₹0.05–0.10), at most
`found_jobs_per_day()` a day (300): at most about ₹450–900 a month. What the boards post is less.
Counted on 2026-12-29 (the holidays, so likely low), the 308 boards had posted in India 45 jobs in
the last day, 153 in the last 7 days and 943 in the last 30. So:

- **The first days** list the last 30 days' jobs, 300 a day (225 in India, 75 others) for about
  4 days: about ₹60–120 in all.
- **Then** about 20–45 new jobs in India a day, and up to a third as many others: about 30–60
  jobs a day, about ₹60–120 a month.

To change the numbers, a new migration redefines `found_jobs_per_day()` or `found_jobs_india_share()`.

## What people see

- **App:** Open jobs and For you, newest first, with the usual Check your Job Fit and Apply. Open
  jobs says how many are live, shows 50, and 50 more on each Load more, all the way to the oldest.
  For you shows 20 picks and 20 more on each Show more; when the jobs loaded have no more picks, it
  looks through older ones (up to 150 a tap).
- **Website:** `naukriswitch.com/jobs/`, with a page per job and Google JobPosting markup.

## Where things are

| What | Where |
|---|---|
| Tables, schedule, queue rules | `supabase/migrations/20270113000001_job_boards.sql` (tests: `supabase/tests/job_boards_test.sql`) |
| The list of companies | `supabase/migrations/20270113000002_seed_job_sources.sql`, `docs/job-board-companies.md` |
| Reading feeds | `supabase/functions/employer-jobs/feeds.ts`, `fetch-feed.ts`, `handler.ts` (`discover`) |
| Finding the companies' boards | `supabase/functions/_tools/job-boards/` (`npm run job-boards`) |
| Tests | `feeds.deno.test.ts`, `handler.deno.test.ts`, `_tools/job-boards/match.deno.test.ts`, `supabase/tests/job_boards_test.sql`, `job_sources_seed_test.sql` |

## Setting it up (owner)

1. `npx supabase db push --remote` applies both migrations.
2. `npx supabase functions deploy employer-jobs`.
3. The Vault secrets of the daily job check (`docs/employer-portal.md`, step 8) are all it needs.
   If the migration printed "Found jobs not scheduled", switch on **Cron** and **pg_net** and run
   its `do $$ … cron.schedule … $$` block again. Check it with `select public.run_found_jobs();`.
4. To see it work: `select company_name, read_at, jobs_in_feed, india_jobs_in_feed, last_error from job_sources order by read_at desc nulls last;`
