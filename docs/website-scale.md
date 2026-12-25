# The website at a million users

Goal (owner, 2026-12-25): naukriswitch.com and the employer portal stay fast and up with 1 million users, 100,000 of them at once.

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
- A new or closed job shows up on the site within about 5 minutes. In the app it shows at once.
- `public_jobs` can be called directly with the public key, bypassing the site. It is cheap (an index, at most 1,000 short rows, no descriptions), but if it is ever abused, add a rate limit in front of it or turn on Supabase's network restrictions.

## Next step for the app (not done yet)

The app's Open jobs tab asks the database directly: one query per person every 5 minutes or more. At 100,000 people at once, it could read the same cached job list the website uses instead, so that tab also costs the database next to nothing.
