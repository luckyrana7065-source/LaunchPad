# Moving the site from naukriswitch.com to aspirole.com

The product is Aspirole (DECISIONS 2026-12-31). The owner registered **aspirole.com** at GoDaddy on
2027-01-01, with GoDaddy's own DNS (name servers `ns59` and `ns60.domaincontrol.com`). This guide
moves the website, the employer portal, email, sign-in, payments and search to it, in an order where
nothing breaks for anyone.

The code already points at aspirole.com (listed at the end). It waits on the branch `claude/lucky`:
it goes to the default branch in Part 2, once everything in Part 1 works.

**Why this order.** The website, its emails and Cashfree's checkout must already work at aspirole.com
before the code starts sending people there. And naukriswitch.com must keep working, as a redirect,
for a long time after: the app people have installed reads its job list from it, and old links and
search results point to it.

## Part 1. Get aspirole.com ready (about an hour, then a day of waiting)

Nothing changes for anyone in this part. Don't touch naukriswitch.com yet.

### 1. The website at aspirole.com (Vercel and GoDaddy)

1. **Vercel.** vercel.com → your project → **Settings** → **Domains** → **Add Domain** →
   `aspirole.com`. When it asks, pick the option that adds `www.aspirole.com` and redirects it to
   `aspirole.com`. The two cards that appear show the DNS records each needs. Keep this tab open.
2. **GoDaddy.** **My Products** → `aspirole.com` → **DNS**. GoDaddy fills a new domain with a parking page:
   - Delete the **A** record whose Name is `@` (Value "Parked"), and any **AAAA** record whose Name is `@`.
   - Delete the **CNAME** record whose Name is `www`.
   - If **Forwarding** is set up for the domain (the same page, lower down), delete it.
3. Still in GoDaddy DNS → **Add New Record**:
   - Type **A**, Name `@`, Value: the IP address on Vercel's `aspirole.com` card (often `76.76.21.21`,
     but use the one Vercel shows), TTL **1 Hour**.
   - Type **CNAME**, Name `www`, Value: the target on Vercel's `www` card, TTL **1 Hour**.
4. **Wait.** Both cards in Vercel turn to **Valid Configuration**, usually within minutes, at most a
   few hours. HTTPS comes on by itself.
5. **Check.** https://aspirole.com opens the site. Its links and emails still say naukriswitch.com
   until Part 2: that's expected.

### 2. Email at aspirole.com

The product uses these addresses:
- `admin@aspirole.com`: on the site and portal, the sender of sign-in and server emails, and where
  DMARC reports go. It is also the stores' review account: Apple's and Google's reviewers sign in
  to the app with it and a password (step 10).
- `luckyrana@aspirole.com`: the privacy and grievance contact in the privacy notice and terms.

1. **Mailboxes.** In your email provider's admin (wherever luckyrana@naukriswitch.com lives now), add
   `aspirole.com` as an **alias domain** (Google Workspace and Zoho both offer this). Then every
   address also works at aspirole.com, in the same inbox. Add `admin@` as an alias if it isn't one
   already. The provider shows the records to add in GoDaddy DNS: a **TXT** record to prove the
   domain is yours, and the **MX** records for receiving mail.
2. **SPF.** In GoDaddy DNS, the TXT records whose Name is `@`: **exactly one** may start with `v=spf1`.
   Use the value your provider's setup page gives, e.g. `v=spf1 include:zoho.in ~all` for Zoho, or
   `v=spf1 include:_spf.google.com ~all` for Google.
3. **Resend.** resend.com → **Domains** → **Add Domain** → `aspirole.com`, in the same region as
   naukriswitch.com. It shows three or four records: a TXT named `resend._domainkey` (DKIM), and an MX
   and a TXT named `send` (bounces and SPF). Add each in GoDaddy DNS. In GoDaddy's Name box, type only
   the part before `.aspirole.com`. Back in Resend, click **Verify DNS Records** and wait until the
   domain says **Verified**. Leave naukriswitch.com in Resend for now.
4. **Resend key.** Resend → **API Keys**. If your key's domain is `naukriswitch.com` only (not "All
   domains"), create a new one: **Sending access**, domain **All domains**. You use it in step 8.
5. **DMARC.** GoDaddy DNS → **Add New Record**: Type **TXT**, Name `_dmarc`, Value
   `v=DMARC1; p=none; rua=mailto:admin@aspirole.com; adkim=r; aspf=r; pct=100`, TTL **1 Hour**.
6. **Check.** From your Gmail, write to `admin@aspirole.com` and `luckyrana@aspirole.com`: both arrive.

### 3. Payments (Cashfree)

Cashfree opens its checkout only from domains it has approved.

1. merchant.cashfree.com, in **live** mode → **Payment Gateway** → **Developers** → **Whitelisting**
   → **Add New** → **Domain name** → `aspirole.com` (no `https://`, no `www`).
2. The site must show contact details, terms, refunds and prices in rupees: aspirole.com already does.
   Approval usually takes up to a day.
3. If your business profile lists a website, change it to `https://aspirole.com` (ask Cashfree's
   support if the field is locked).

### 4. Google Search Console

1. search.google.com/search-console → **Add property** → **Domain** → `aspirole.com`.
2. It gives you a TXT record: add it in GoDaddy DNS with Name `@`. Click **Verify**.
3. If `naukriswitch.com` isn't a property yet, add and verify it the same way, at GoDaddy's DNS for
   naukriswitch.com. Step 11 needs both, owned by the same Google account.

### 5. Supabase: let sign-ins return to aspirole.com

Supabase → **Authentication** → **URL Configuration** → **Redirect URLs** → **Add URL** →
`https://aspirole.com/**`. Keep every entry that's already there (the naukriswitch.com ones and the
app's `naukriswitch://` one). Don't change the **Site URL** yet.

## Part 2. The switch (one sitting, about 30 minutes)

Start only when all of these hold:
- Vercel shows **Valid Configuration** for aspirole.com and www.aspirole.com.
- Resend shows aspirole.com as **Verified**.
- An email to admin@aspirole.com arrives.
- Cashfree has approved aspirole.com (needed only if Pro payments are switched on).

6. **The code.** Tell Claude "Merge to default". Vercel deploys within a few minutes; the site then
   names aspirole.com everywhere: its links, the address search engines are given, the sitemap, each
   job's page, the contact emails and the legal pages.
7. **The database and server functions.** On your computer, in the repository folder, run these one
   at a time:
   ```bash
   git pull
   ```
   ```bash
   npx supabase db push
   ```
   ```bash
   npx supabase functions deploy
   ```
   Then paste `supabase/check-applied.sql` into Supabase's SQL editor and run it: every row should
   say `yes`. If `db push` printed **"not moved: another company is already at aspirole.com"**, stop and
   tell Claude: someone signed up on the portal with an @aspirole.com email before the move, and the two
   accounts need joining by hand.
8. **Supabase settings.**
   - **Authentication** → **URL Configuration** → **Site URL**: `https://aspirole.com`. Save.
   - **Authentication** → **Emails** → **SMTP Settings**: Sender email `admin@aspirole.com`, sender
     name `Aspirole`. If you made a new Resend key in step 2.4, it goes in the password box. Save.
   - The server's settings. If you made a new Resend key, add `RESEND_API_KEY=<the new key>` to this
     line; never paste the key in chat:
     ```bash
     npx supabase secrets set EMAIL_FROM="Aspirole <admin@aspirole.com>" PUBLIC_SITE_URL=https://aspirole.com
     ```
9. **Send naukriswitch.com to aspirole.com.** Vercel → **Settings** → **Domains** → `naukriswitch.com`
   → **Edit** → **Redirect to** `aspirole.com`, **308 Permanent Redirect**. Save. Do the same for
   `www.naukriswitch.com`. Keep both domains in the project: the redirect only works while they're there.
10. **The stores' review account.** Supabase → **Authentication** → **Users** → **Add user** →
    **Create new user**: `admin@aspirole.com`, a long password (keep it in your password manager),
    **Auto Confirm User** ticked. If `review@naukriswitch.com` exists, delete it: no store has it yet.
    Use this account only for the stores: Google and Apple get its password, so don't sign in to
    the employer portal with it or make it an admin. Use `luckyrana@aspirole.com` for those.
11. **Google.**
    - **Sign-in screen:** console.cloud.google.com → **Google Auth Platform** → **Branding**: home page
      `https://aspirole.com`, privacy policy `https://aspirole.com/privacy/`, terms
      `https://aspirole.com/terms/`; **Authorized domains**: add `aspirole.com` (keep
      `trtxyknaszhrzqatddcr.supabase.co`). Save. If Google had already verified your branding, it
      checks it again, which takes 2–3 working days; sign-in keeps working meanwhile.
    - **Search:** in Search Console's **naukriswitch.com** property → **Settings** → **Change of
      address** → pick `aspirole.com` → **Validate and update**. Then in the **aspirole.com** property →
      **Sitemaps** → submit `sitemap.xml`.
12. **Check (10 minutes).**
    - https://naukriswitch.com/jobs/ lands on https://aspirole.com/jobs/, with the path kept.
    - https://aspirole.com/api/open-jobs/version/ shows a short line of text.
    - On aspirole.com/employer, sign in with `luckyrana@aspirole.com` (not admin@, the stores'
      review account). The code's email comes from
      `admin@aspirole.com`. In Gmail, open it → **⋮** → **Show original**: SPF, DKIM and DMARC say **PASS**.
    - In the app you have installed, **Jobs** → **Open jobs** still loads (it follows the redirect).
    - If Pro payments are on: a test payment at aspirole.com/pro comes back to aspirole.com/pro.

Browsers keep sign-ins per address, so everyone signed in on the website (you, employers) signs in
once more on aspirole.com. Nothing else is lost.

**Your admin rights** belong to the account you sign in with, not to the domain. If you start signing
in as `luckyrana@aspirole.com`, that's a new account: sign in once with it, then run this in the SQL
editor:
```sql
insert into public.admins (user_id) select id from auth.users where email = 'luckyrana@aspirole.com';
```

## Part 3. Afterwards

- **The app.** Its next build reads the job list from aspirole.com and uses `admin@aspirole.com`
  (`eas.json`). Builds people already have keep working through the redirect.
- **Store listings**, when you submit: privacy policy `https://aspirole.com/privacy/`, account
  deletion `https://aspirole.com/delete-account/`, support `admin@aspirole.com`, review account
  `admin@aspirole.com` (`docs/launch-checklist.md` already says so).
- **The waitlist form:** in Google Forms, change the privacy link in the form's description to
  `https://aspirole.com/privacy`. (`tools/waitlist-form/Code.gs` already says so, for a new form.)
- **In 2–4 weeks:** if the DMARC reports to admin@ show only Resend and your email provider, change
  `p=none` to `p=quarantine` in the `_dmarc` record. Remove naukriswitch.com from Resend, from
  Supabase's Redirect URLs and from Google's Authorized domains.
- **The old domain.** Keep naukriswitch.com on auto-renew for at least a year, with its redirect and
  its mailbox: the installed app, old links, search results and people writing to the old addresses
  depend on it. Given why the name changed (DECISIONS 2026-12-31), let it lapse once hardly anyone
  arrives through it.

## If something goes wrong

- **Vercel still says "Invalid Configuration" after a few hours:** GoDaddy's "Parked" A record or an
  AAAA record is still there, or the A record's value isn't the one on Vercel's card.
- **Sign-in codes don't arrive:** Resend doesn't show aspirole.com as Verified, or the Resend key is
  limited to naukriswitch.com (step 2.4). Supabase → **Logs** → **Auth** shows the error.
- **Cashfree's checkout doesn't open on aspirole.com:** the domain isn't approved yet (step 3).
- **To undo the switch:** in Vercel, take the redirect off naukriswitch.com, and set Supabase's Site
  URL and `EMAIL_FROM` back. Tell Claude, who puts the code back.

## What changed in the code

- **Website** (`web/`): `SITE.url` is `https://aspirole.com` and `SITE.email` is `admin@aspirole.com`
  (`web/src/lib/site.ts`). The sitemap, robots.txt, the address given to search engines, each job's
  JobPosting markup and the contact links all follow from them. The employer header, the admin
  page, the employers page and the refunds page show `SITE_HOST` (`aspirole.com`), not a typed copy.
- **App:** the legal contact is `luckyrana@aspirole.com` (`src/features/legal/entity.ts`); the builds
  read the job list from `https://aspirole.com/api/open-jobs/` and the review account is
  `admin@aspirole.com` (`eas.json`). The policy version stays: as at the renames, only an address
  changed, so no one is asked to agree again.
- **Server functions:** `supabase/functions/_shared/site.ts` holds the site address (where Cashfree
  sends people back after paying, unless `PUBLIC_SITE_URL` says otherwise), the job readers' name
  `AspiroleBot` with `https://aspirole.com/bot`, and the default sender `Aspirole <admin@aspirole.com>`.
- **Database** (`20270121000001_aspirole_domain.sql`): the house account moves to the domain
  aspirole.com, keeping its id, so its jobs and members stay with it; the admin dashboard leaves out
  the review account. `20270122000001_review_account_admin.sql` makes that `admin@aspirole.com`, as
  well as the old review address.
- **Kept on purpose:** the app's URL scheme `naukriswitch://` and the store ids `com.naukriswitch.app`
  (they change together before the first store release: DECISIONS 2026-12-31); the
  `found_by_naukriswitch` column; the browser's storage keys; applied migrations.
- **Tests:** `web/src/lib/brand.test.ts` and `src/i18n/brand.test.ts` fail if the old address shows up
  anywhere people read it; `web/e2e/address.spec.ts` checks the built site;
  `supabase/tests/aspirole_domain_test.sql` checks the move; `supabase/functions/_shared/site.deno.test.ts`
  checks the server's settings.
