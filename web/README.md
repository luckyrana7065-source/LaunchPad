# aspirole.com

The Aspirole website and employer portal: a [Next.js](https://nextjs.org) site served from Vercel's CDN. Pages are rendered once, cached at the edge and refreshed in the background every 5 minutes, so it stays fast with very many visitors at once and the database is barely touched ([`docs/website-scale.md`](../docs/website-scale.md)).

| Page | What it is |
|---|---|
| `/` | Home: what Aspirole does, how Job Fit is scored, open jobs, pricing, FAQ |
| `/jobs/` | Job board: live jobs from verified companies, with search and filters |
| `/jobs/<id>/` | One job, with Google JobPosting markup and Apply on the company's site |
| `/employers/` | For employers: how posting works, FAQ |
| `/employer/` | Employer portal: sign in, verify the company, add links, Publish |
| `/employer/admin/` | Admins review new companies' jobs |
| `/privacy/`, `/terms/` | The app's own privacy notice and terms (read from `../src`), plus terms for employers |

It reads the same Supabase project as the app, with the publishable key, so the database's access rules decide everything it can see or do. How employer jobs flow: [`docs/employer-portal.md`](../docs/employer-portal.md).

## Run it

```bash
cd web
npm install
cp .env.example .env.local   # the Supabase URL and publishable key (the same as the app's)
npm run dev                  # http://localhost:3000
```

Checks (also run by CI): `npm run typecheck && npm run lint && npm test && npm run build`. Built without Supabase settings, the pages show no jobs; with them, `npm run build && npm start` runs the production site locally.

Browser tests (also run by CI): `npm run test:layout` builds the site with jobs from a stand-in
database (`e2e/fake-db.mjs`, `e2e/jobs.json`) and opens the board and each job in Chromium at 320,
360, 390 and 1280px: no page may scroll sideways, and a long title wraps after its slashes. It also
reads the app's feed (`/api/open-jobs/`): the jobs, how many are live, and its fingerprint. It uses ports
3100 and 54329. The first time on a new computer: `npx playwright install chromium`.

## Put it live on aspirole.com (Vercel Pro: the free plan is for non-commercial sites)

1. On vercel.com, **Add New → Project**, import this GitHub repository.
2. **Root Directory:** `web`. Framework preset: Next.js (detected). Keep "Include files outside the root directory" on: the legal pages read the app's text.
3. **Environment Variables:** `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (as in the app's `.env`). Later, `NEXT_PUBLIC_PLAY_STORE_URL` and `NEXT_PUBLIC_APP_STORE_URL` turn the "Coming soon" store badges into links. Until both are set, the home page's download section also shows **Join the waitlist**, which opens the waitlist Google Form (`waitlistUrl` in `src/lib/site.ts`; how the form works: [`../tools/waitlist-form`](../tools/waitlist-form/README.md)).
4. **Deploy.** Then **Settings → Domains**: add `aspirole.com` and `www.aspirole.com`, and at your domain registrar set the DNS records Vercel shows (an `A` record for the root and a `CNAME` for `www`).
5. In Supabase, Auth → URL Configuration: Site URL `https://aspirole.com`, redirect URL `https://aspirole.com/**`.
   Moving from naukriswitch.com: `docs/domain-move.md`.

Every push to `main` then deploys the site; every pull request gets a preview link.

`vercel.json` adds security headers (HTTPS only, no framing of the portal, no indexing of the portal).

## Brand

Logos, favicons and the web manifest come from the brand kit (`../assets/brand/aspirole/`). Colours and fonts (Outfit for headings, Inter for text) are in `src/app/globals.css`. `public/og.png` is the picture shown when a link is shared.
