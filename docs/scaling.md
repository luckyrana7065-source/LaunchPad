# Ready for a million people

How the app stays fast with a million accounts, what was measured, and what to switch on. The AI has its
own limits and costs: [ai-at-scale.md](ai-at-scale.md).

**What we plan for.** A million accounts, of which 200,000 open the app on a given day, about twice each.
That is about 10 openings a second in the busiest hour and 30 in its peaks. A campaign can bring many
people at the same minute, so the target is 300 a second.

## What was measured

A throwaway database with a million made-up people (24 GB), on a computer with 4 cores and 15 GB of
memory. That is about the size Supabase calls XL. "Opening" means everything Home asks for.

| | Before | Now, app not updated yet | Now |
|---|---|---|---|
| **Database alone:** openings a second | 14 | 819 | **2,428** |
| One opening takes | 582 ms | 9.8 ms | **3.3 ms** |
| **Through the API:** openings a second | – | 218 | **1,079** |
| Half answered within / 95% within | – | 74 / 92 ms | **14 / 21 ms** |
| Downloaded per opening | – | 124 KB | **5.8 KB** |
| Deleting an account | 4.9 s | 14 ms | 14 ms |

- With 300 openings at the same moment it still did 1,010 a second, 95% within 323 ms, and none failed.
- Answers are the same as before: 1,001 people × 12 kinds of data compared, 0 differences.
- Not included: the time over the phone's own network, AI calls, and the live project, which was never
  load-tested. The database, the API server and the test itself shared one computer; a real XL can be a
  little faster or slower.

## How it is built

```
Phone                                             Supabase
┌───────────────────────────────────┐             ┌──────────────────────────────────────┐
│ Lists, careers and skills are     │ one request │ API ─▶ my_screen ─▶ Postgres         │
│ kept on the phone: shown at       │ ──────────▶ │        (an index for every question) │
│ once, refreshed after             │             │                                      │
│                                   │             │ Edge Functions ─▶ Claude             │
│ Every wait has an end             │ AI          │ (daily limits, "busy" said at once,  │
│ A busy server is asked less often │ ──────────▶ │  shared lessons written once)        │
└───────────────────────────────────┘             └──────────────────────────────────────┘
```

**The phone first.** The app opens from copies of the person's own lists (`src/lib/store/saved.ts`) and
refreshes them in the background when they are more than 5 minutes old. Changes made on this phone show at
once. Careers and skills, the largest downloads, are fetched again only when they changed
(`src/lib/store/catalog.ts`, `catalog_versions`).

**One request per screen.** Everything a screen asks for within 10 ms travels as one call of the database
function `my_screen` (`src/lib/store/screen.ts`). Home needed nine.

**The database** (`20270105000001_scale.sql`, which explains each step).
- Skill gaps were the slowest question: every missing skill was compared with every skill there is. Now
  each is looked up.
- Every foreign key has an index, and access rules work out who is asking once per question instead of
  once per row.
- Nothing piles up: a job post or private skill nobody has any more is deleted, and single AI requests
  go after 90 days, their daily totals kept.

**The functions.**
- A token is checked by its signature, without asking the sign-in server. Only deleting an account asks.
- When the AI can't be reached four times in a row, further calls hear "busy" at once instead of each
  waiting two minutes. One every few seconds goes through to find out whether it is back.
- A lesson or skill test that many people open at the same moment is written by the AI once.

## When something is slow or fails

| What happens | What the person gets |
|---|---|
| Slow or no network at launch | The app opens from its copies. Without copies: "Try again" after 10 seconds, and it opens by itself when the answer comes. |
| A list doesn't load | "Taking longer than usual" after 8 seconds, "Try again" after 20. What was there stays. |
| The AI is slow | The same message, and a way to stop. It ends after 90 seconds (reading a job post: 120). |
| They leave during an AI call | The answer is kept and used if they ask again. No second AI call. |
| The server is busy | Second tries wait a random moment and stop when too many fail, so a million phones don't keep a struggling server down. |
| The sign-in server is busy, or the project is paused | They stay signed in. Only the server's own "this session has ended" signs anyone out. |
| A screen crashes | Only that screen: "Try again" or "Go to Home". If it keeps happening, the copies are dropped and loaded again. Drafts and the session are never touched. |
| No network while editing | Edits stay on the phone and are sent later ([offline-drafts.md](offline-drafts.md)). |

## Switch it on

1. **Database.** Run `supabase/migrations/20270105000001_scale.sql`: `npx supabase db push --remote`, or
   paste it into the SQL editor. It took 21 seconds with a million people. Apps from before it keep working.
2. **Functions.** Deploy all of them again: `npx supabase functions deploy`.
3. **App.** The next build. Until step 1 has run, it reads each table by itself, as before.

The migration deletes job posts and private skills that no longer belong to anyone. From then on an hourly
job in the database (`run_upkeep()`, pg_cron, free) adds up the AI log and deletes single AI requests and
their ratings after 90 days. To see that it runs:

```sql
select start_time, status, return_message from cron.job_run_details order by start_time desc limit 5;
```

If `cron` doesn't exist, switch on Cron under Integrations in the dashboard and run the migration again.

## Before a launch or campaign

Supabase limits sign-ins, and the limits it starts with are low. Change them under **Authentication → Rate
Limits** (free; [what they are](https://supabase.com/docs/guides/auth/rate-limits)). Two count per network
address, which a campus Wi-Fi shares.

| Limit | Starts at | Set it to | Why |
|---|---|---|---|
| SMS codes, everyone together | 30 an hour | Twice the sign-ups you expect in the busiest hour | The first thing to break in a campaign. Not higher: each SMS costs money, and this limit is what stops a script from spending yours. |
| Session renewals, per address | 150 in 5 minutes | 3,000 | Almost every opening renews a session. 1,000 phones on one address, opened within a minute: 33 minutes until all have fresh data at 150, under 2 at 3,000 (simulated). |
| Code checks, per address | 30 in 5 minutes | 300 for a campus event, then back | This one stops people guessing codes, so no higher than needed. |

Also: let the SMS provider send to India (+91) only, and use Supabase's
[asymmetric signing keys](https://supabase.com/docs/guides/auth/signing-keys). With the old shared
secret, every AI call still asks the sign-in server.

## Which Supabase size

The database holds about 24 KB per person. The sizes are an estimate from that and the measurements above;
prices per month, before the $25 Pro plan and its $10 credit
([compute](https://supabase.com/docs/guides/platform/compute-and-disk)).

| Accounts | Data | Size |
|---|---|---|
| Up to 18,000 | 0.5 GB | The free plan's limit. It pauses after a week without use and has [no backups](https://supabase.com/docs/guides/platform/backups), so real users need Pro (a backup a day, kept for 7). |
| Up to 80,000 | 2 GB | Small, $15 |
| Up to 300,000 | 7 GB | Large, $110 |
| 1,000,000 | 24 GB | XL, $210 |

Go up one when the processor stays above 60% in the busiest hour, or when memory no longer answers 99% of
the reads (Reports → Database). The project is then away for usually less than two minutes. Nothing in the
app opens its own database connection, so there is no connection limit to plan for.

## Measure again

On a computer with PostgreSQL 16 (never the live project; it refuses anything but this computer):

```bash
USERS=20000 bash supabase/bench/run.sh
```

A million people take about ten minutes and 35 GB of disk.

## Keep it fast

- A new list on a screen becomes a part of `my_screen`, read through `screenPart`. Not another request.
- A new table gets an index for every foreign key (`rls_test.sql` fails without) and access rules with
  `(select auth.uid())`. If rows pile up, `run_upkeep()` cleans them.
- Go through `runQuery`, `invokeFunction` and `createResource`, never `fetch`: they bring the time limits.
  Second tries live in `retry.ts` only.
- What everyone shares is written once (`write-once.ts`) and downloaded when it changed (`createCatalog`).
- `src/lib/session-renewal.ts` stands in for a private part of supabase-js. Its tests run the real library
  and fail when an update moves that part.
