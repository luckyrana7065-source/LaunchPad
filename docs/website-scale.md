# The website at a million users

Goal (owner, 2026-12-25): naukriswitch.com, the employer portal and the app's Open jobs stay fast and up with 1 million users, 100,000 of them at once.

## How it is built for that

**Visitors never wait for the database.** Every public page (home, job board, each job, the sitemap) is rendered once on the server, kept on Vercel's CDN at the edge nearest the visitor, and served from there. Pages that show jobs are rebuilt **in the background** at most every 5 minutes (`REVALIDATE_SECONDS` in `web/src/lib/server-jobs.ts`); visitors keep getting the ready copy meanwhile. So the database sees about one job-list query every 5 minutes, plus one per job page that's opened, **whatever the traffic**: 100 visitors or 100,000 make the same few queries.

**If the database is down or slow**, the last good page stays up: a failed refresh is thrown away, never cached as an empty page (tested in `server-jobs.test.ts`; checked by stopping the database under a running site). A page no one had opened before shows a friendly "Try again" page.

**Made-up addresses can't flood the database.** A job page answers "not found" from the cached list for any id that isn't a live job, without a query.

**Typing in search never waits for a server.** The board sends its jobs (card fields only, no descriptions) with the page, and searches and filters them in the browser. Filters stay in the address, so a search can be shared.

**Light pages.** Compressed: home 26 KB, job board 33 KB with 500 jobs, a job page 10 KB. A first visit downloads about 400 KB in all (fonts, scripts, logo), after which scripts and fonts come from the browser's cache. Fonts are served from naukriswitch.com itself (no request to Google), Latin letters only, with a size-matched fallback so nothing jumps.

**The employer portal** is a ready-made page from the CDN. What it does (sign-in, links, Publish) goes to Supabase with the database's own access rules, as the app does. Employers are few compared with candidates, so it adds little load.

## Measured (2026-12-25)

On one 4-core test machine, with no CDN in front and the load tester on the same machine. The production site runs on Vercel's CDN, which spreads load across many machines.

| Test | Result |
|---|---|
| 1,000 connections at once for 20 s on each of home, job board, a job page | about 59,000 pages served, no page failed (17 connection errors from the tester's own sockets), median answer 0.2–0.7 s |
| Database queries during those 59,000 pages | **0** (all served from the cache) |
| Lighthouse, mid-range phone on throttled 4G (real throttling) | performance 98; main content on screen in 1.6–1.7 s; layout shift 0 |
| Lighthouse (Google's simulated estimate) | performance 93–98, accessibility 96–100, best practices 100, SEO 100 on every public page |

## What the hosting needs

- **Vercel Pro** (about $20 a month per team member). The free Hobby plan is for non-commercial sites only, and Pro raises the limits. A million visitors a month at about 0.5 MB each for a first visit is roughly 0.5–0.6 TB a month, inside Pro's included 1 TB. Vercel's firewall and DDoS protection are on for every plan.
- **Supabase**: the website adds almost nothing. **The app is where 100,000 people at once reach the database**, so the plan and compute size come from the app's own load test (`docs/scaling.md`).

## Limits to know

- The board lists the newest 500 jobs (`BOARD_LIMIT`). Past a few thousand live jobs, search should move to a search index with paging; the page design doesn't change.
- A new or closed job shows up on the site and in the app within about 5 minutes. Saving a job that closed in that time says it's no longer open.
- `public_jobs` can be called directly with the public key, bypassing the site. It is cheap (an index, at most 1,000 short rows, no descriptions), but if it is ever abused, add a rate limit in front of it or turn on Supabase's network restrictions.

## The app's Open jobs

The app reads the same cached list as the website, from `naukriswitch.com/api/open-jobs/` (the newest 100 live jobs, with descriptions, because Job Fit reads the post's text, and `total`, how many jobs are live in all). It is rebuilt at most every 5 minutes and served from the CDN, so **100,000 people opening Jobs at once make no database query**.

- The phone keeps the last feed. Each refresh first reads `…/api/open-jobs/version/` (70 bytes) and downloads the feed again only when the jobs or the count changed.
- Open jobs shows 50 jobs, and each **Load more** 50 more: the first 100 come with the feed. Past them, each Load more reads the next 50 from the database (`public_jobs_after`, after the last job shown, newest first, then by id). Only people who scroll past 100 jobs ask the database, one small read per tap.
- The heading says how many jobs are live ("1,234 live jobs · newest first"), from the feed's `total` (`public_jobs_count`, read by the website at most every 5 minutes, so up to 5 minutes old). At the end of the list the count becomes the number actually there, so the two always agree.
- Opening a job from the list needs no query of its own; its description came with the feed. A job opened from a link is read from the database, as before.
- If the feed is down, slow (over 8 s) or in a shape the app doesn't know, the app reads the database directly, so the list never empties.
- Switched on by `EXPO_PUBLIC_JOBS_FEED_URL` in the app's build settings, only for builds that use the same Supabase project as the live site. Without it (development), the app reads the database as before.
- Saving or applying still goes to the database: that is the person's own data, one small write per action.

Measured (2026-12-25, same test machine): about 46,000 feed and version requests under 1,000 connections at once, no errors, **0** database queries. The app's own feed code, run against the running site, loaded 100 jobs with descriptions, scored them, and on its second load fetched only the version.

**Data.** A feed of 100 real job posts is about 100 KB compressed (an estimate: the test's posts were repetitive and compressed to 8 KB). Phones download it only when jobs changed, so a person who opens Jobs several times a day downloads it once or twice. With 300,000 people a day that is roughly 1.5–2 TB a month across the site and the app, above Vercel Pro's included 1 TB; the extra costs about $0.15 per GB. Reading from Supabase directly would send the same data, at its own egress price, and add the database load.
