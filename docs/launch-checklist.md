# Launch checklist: the first 100–500 customers

Work top to bottom. Part 1 is what blocks a launch, Part 2 is this round's Supabase settings,
Part 3 is what to try on a phone, then the guides: crash reports, Google's sign-in screen, DMARC,
the Play listing and Apple.

## Part 1. Before anyone else uses the app

1. **AI: the bridge is for you alone.** A Claude subscription covers only your own use, so the
   bridge can't serve testers or customers (`docs/claude-bridge.md`). It also stops whenever your
   computer sleeps. Before the first tester signs in, set the API key (go-live step 16):
   `npx supabase secrets set ANTHROPIC_API_KEY=...`, typed on your computer. Nothing else changes:
   the same functions, quotas and checks.
2. **Website: Vercel's free (Hobby) plan is for non-commercial sites only.** Selling Pro on
   naukriswitch.com is commercial. Move to Vercel Pro (about $20 a month) before you switch on
   `web_payments`. Until then, keep Pro switched off: the site says "Pro opens soon".
3. **Database: Supabase Pro ($25 a month) once people depend on it.** The free plan keeps no
   backups, and it pauses a project that goes quiet for a week. Its limits (50,000 monthly users,
   500 MB) are fine for 500 people.
4. **Payments:** test mode first, then live (`docs/payments.md`).

## Part 2. Supabase settings from this round

Do these before you make new app builds. The new app reads a column the new migrations add.

1. Push the database and deploy the functions:
   ```
   npx supabase db push
   npx supabase functions deploy --use-api
   ```
2. **Auth → URL Configuration → Redirect URLs:** add `naukriswitch://auth/callback`. Keep the old
   entries until no one uses the old build.
3. **Auth → Providers → Phone:** off (sign-in is by email code now).
4. **Auth → Providers → Email:** on; email OTP length **6**; "Confirm email" on.
5. **Auth → Email Templates:** both **Magic Link** and **Confirm signup** must show the code: add
   `<p>Your NaukriSwitch code: <strong>{{ .Token }}</strong></p>`. New people get "Confirm signup",
   returning people get "Magic Link".
6. **Sender:** Auth → SMTP Settings → sender `admin@naukriswitch.com`, name `NaukriSwitch`. Then:
   ```
   npx supabase secrets set EMAIL_FROM="NaukriSwitch <admin@naukriswitch.com>"
   ```
7. **The stores' review account:** Auth → Users → Add user → `review@naukriswitch.com`, a long
   password, **Auto Confirm User** on. Its sign-in only needs that password, no mailbox. Give the
   same details to Google and Apple, and keep the account working.
8. Optional, a nicer company name for EPAM's jobs:
   `update public.jobs set company_name = 'EPAM Systems' where company_name = 'Epam';`

## Part 3. Try a production build on a real phone

`npx eas-cli build -p android --profile preview` makes an APK you install directly. Then check
each of these:

- [ ] A new email: the code arrives within a minute and signs you in; the name step; Home opens
- [ ] Sign out, then sign in with Google
- [ ] Import a résumé (PDF) and get its ATS grade
- [ ] Jobs: open a job, **Check your Job Fit**, then Apply opens the company's page
- [ ] **Scan a job** from a screenshot; the 4th check of the day says the limit is reached
- [ ] Mock interview: one round
- [ ] Settings shows Plan: Free; buy Pro on naukriswitch.com/pro (test mode); Settings shows
      "Pro until …"
- [ ] Turn crash reports off and on; download my data; **delete my account** (with a spare email)
- [ ] With the phone offline: the app says so and nothing is lost
- [ ] Largest font size in phone settings, and TalkBack on the sign-in screens

### Checked in code (25 December)

- Every table has row-level security. Signed-out visitors can't write anything. Every privileged
  database function pins its search path. `is_pro` is now closed to signed-out callers (migration
  `20270109000002`).
- Every function checks who is calling. Payments: the server sets the price, and the gateway's
  signatures are checked. Limits: 10 orders an hour, a wait between sign-in codes, and daily AI
  quotas.
- Tests: app 1,305, functions 530, database (all suites), website 15. All pass.
- Dependencies: the website has 0 warnings. The app has 11, all in build tools and the SVG reader.
  The only "fixes" offered are downgrades, so they stay; they don't touch what people type.

---

## Guide 1. Crash reports dashboard (Sentry, free plan)

The app already sends crashes to Sentry once it has a project key. Nothing personal goes with them
(no user id, name, email or résumé text), and anyone can turn them off in Settings.

1. **sentry.io → sign up (Developer plan, free: 5,000 errors a month).** Pick data storage in the
   **EU**. Create a project: platform **React Native**, name `naukriswitch-app`.
2. **Copy the DSN** (Settings → Projects → naukriswitch-app → Client Keys). It's a public key, safe
   in the app.
3. **Put it in the builds:** add it to `eas.json` under `build.base.env`:
   ```json
   "EXPO_PUBLIC_SENTRY_DSN": "https://...@o....ingest.de.sentry.io/..."
   ```
   Or tell me the DSN and I'll add it. Every build from then on reports.
4. **Your dashboard.** These Sentry pages make up the crash dashboard:
   - **Issues**: each crash, grouped, with how many people it hit. Sort by "Users".
   - **Releases**: per app version, the **crash-free users** and **crash-free sessions**. Aim
     for over 99.5% before widening a rollout.
   - **Dashboards → Create dashboard** (if your plan shows it). Add these widgets:
     - "Crash-free sessions" (line, last 14 days);
     - "Errors by release" (bar);
     - "Top issues" (table, sorted by users);
     - "Errors by device" (table, `device.model`).
5. **Alerts → Create alert → Issues**: "A new issue is created", then email `admin@naukriswitch.com`.
   Add a second: "Number of users affected > 20 in 1 hour".
6. Optional, readable stack traces: add the `@sentry/react-native/expo` plugin and a
   `SENTRY_AUTH_TOKEN` as an EAS secret. It's a small change; I'll do it once the account exists.

Google Play Console → **Android vitals** shows crashes and ANRs too, with no setup. Apple shows
crashes in App Store Connect → TestFlight → Crashes.

## Guide 2. Google sign-in consent screen

What people see when they tap "Continue with Google" comes from your Google Cloud project.

1. console.cloud.google.com → pick the project whose OAuth client Supabase uses (Supabase → Auth →
   Providers → Google shows the Client ID; Google Cloud → **Google Auth Platform → Clients** lists
   the same ID).
2. **Google Auth Platform → Branding.** Check these fields:
   - App name: `NaukriSwitch`
   - User support email: `admin@naukriswitch.com` (it must be a Google account or a group you
     manage; your own Gmail works too)
   - App logo: the 120×120 icon. Adding a logo needs Google's brand check, step 5.
   - App home page: `https://naukriswitch.com`
   - Privacy policy: `https://naukriswitch.com/privacy/`
   - Terms of service: `https://naukriswitch.com/terms/`
   - Authorized domains: `naukriswitch.com` and `trtxyknaszhrzqatddcr.supabase.co`
   - Developer contact: your email
3. **Audience.** Publishing status must be **In production**. In "Testing", only listed test users
   can sign in, and their sign-ins expire after 7 days. Press **Publish app**. Only email, profile
   and openid are used, so there is no security review.
4. **Data access.** Only `.../auth/userinfo.email`, `.../auth/userinfo.profile` and `openid`. Remove
   anything else.
5. **Show "NaukriSwitch" instead of the supabase.co address: Verification Center → brand
   verification.** First prove you own naukriswitch.com in Google Search Console (a TXT record at
   GoDaddy). Google checks in 2–3 working days. Until then the screen says "to continue to
   trtxyknaszhrzqatddcr.supabase.co". It still works; it just looks less finished.
6. **Look at it yourself:** open a private browser window and go to
   `https://trtxyknaszhrzqatddcr.supabase.co/auth/v1/authorize?provider=google`. You see exactly
   what customers see. Or sign out in the app and tap "Continue with Google".

## Guide 3. DMARC at GoDaddy

DMARC tells Gmail and others what to do with mail that claims to be from naukriswitch.com but
isn't. With it, your sign-in codes land in the inbox more often.

1. **Check SPF and DKIM first.** GoDaddy → My Products → naukriswitch.com → **DNS**. You need:
   - Resend's records (Resend → Domains shows them, all "Verified"): a TXT at
     `resend._domainkey` (DKIM), and the MX and TXT at `send` (SPF for Resend's bounces).
   - Your mailbox provider's records: its MX, its DKIM, and **one** SPF TXT at `@`, e.g.
     `v=spf1 include:<your mail host> ~all`. Never two `v=spf1` records at `@`; merge them into one.
2. **Add the DMARC record:** Add New Record. Fill in:
   - Type: **TXT**
   - Name: `_dmarc`
   - Value: `v=DMARC1; p=none; rua=mailto:admin@naukriswitch.com; adkim=r; aspf=r; pct=100`
   - TTL: 1 hour
3. **Check it** after an hour: mxtoolbox.com → DMARC Lookup → `naukriswitch.com`. Or send yourself a
   sign-in code in Gmail → ⋮ → **Show original**: SPF, DKIM and DMARC should each say PASS.
4. **Tighten it after 2–4 weeks.** The daily reports to admin@ should show only Resend and your
   mailbox provider. Then change the value to `p=quarantine`. Later, if all is still clean, move
   to `p=reject`.

## Guide 4. Google Play listing (after Parts 1–3)

You need a Play Console personal account (one-off $25, ID check). A new personal account must run
a **closed test with at least 12 testers for 14 days in a row** before it can publish.

1. **Create app:** name `NaukriSwitch`, default language English (India), App, **Free**, accept
   the declarations.
2. **First build:**
   ```
   npx eas-cli build -p android --profile production
   ```
   That makes an .aab file. Testing → Closed testing → Create track → upload it. Let Google manage
   the signing key (Play App Signing).
3. **Testers:** make a Google Group (e.g. naukriswitch-testers@googlegroups.com) with at least 15
   people, so you stay over 12 if some drop out. Add the group to the track and share the opt-in
   link. Each must opt in, install, and keep it for the 14 days. Ask them to really use it, because
   Google asks what you learned.
4. **App content** (Policy → App content):
   - **Privacy policy:** `https://naukriswitch.com/privacy/`
   - **App access:** "All or some functionality is restricted" → add the review login. Instructions:
     "Tap Continue with email, type review@naukriswitch.com, a password field appears, enter the
     password."
   - **Ads:** No. If you ever run a banner of kind `ad`, change this to Yes.
   - **Content rating:** questionnaire, category "All other app types". Answer No to violence,
     sexual content, language, drugs, gambling, and to "users can interact or share content". The
     result is usually rated for everyone.
   - **Target audience:** 18 and over only, which keeps it out of the Families programme.
   - **Data safety:** see the answers below.
   - **Account deletion:** in the app, and the web link `https://naukriswitch.com/delete-account/`.
   - Government app No; financial features None; health None; news No.
5. **Data safety answers.** Data is encrypted in transit: Yes. People can ask for deletion: Yes.
   Data shared with third parties: **No**. Services that process data for you, like Supabase,
   Sentry, PostHog and the AI provider, don't count as sharing.

   | Data type | Collected | Purpose | Optional? |
   |---|---|---|---|
   | Personal info → Name, Email address | Yes | Account management, app functionality | Required |
   | Personal info → Phone number | Only if someone added one before | Account management | Optional |
   | Files and docs (résumés) | Yes | App functionality | Required for résumé features |
   | Photos (job screenshots they choose) | Yes, not kept | App functionality | Optional |
   | App activity → App interactions | Yes | Analytics | Optional (switch in Settings) |
   | App info and performance → Crash logs, Diagnostics | Yes | Analytics | Optional (switch in Settings) |
   | Device or other IDs | Yes (a random analytics id) | Analytics | Optional |

6. **Store listing** (Grow → Store presence → Main store listing):
   - App name: `NaukriSwitch: Job Fit & Résumé` (30 characters, the maximum)
   - Short description (76 of 80 characters): `Know your fit for any job, fix your résumé and practise interviews, with AI.`
   - Full description: start from the website's home page text. **Don't mention Pro's price or
     buying it on the website.** Play doesn't allow pointing to another way to pay.
   - Icon 512×512 PNG; feature graphic 1024×500.
   - 4–8 phone screenshots (1080×1920 or larger): Job Fit result, résumé ATS grade, jobs list,
     interview round.
   - Category **Business**; contact email `admin@naukriswitch.com`; website `https://naukriswitch.com`.
7. **After 14 days:** Dashboard → **Apply for production**. Answer the questions about your test
   (Google usually decides within 7 days). Then Production → Create release (same .aab or a newer
   one) → **staged rollout 20%**. Watch Sentry and Android vitals for 2 days, then go to 100%.

## Guide 5. Apple, for the first 100–500 customers: TestFlight

TestFlight's **public link** lets up to 10,000 people install the app without a full App Store
release. It's the right start for a few hundred iPhone users.

1. **Apple Developer Program**, as an individual: developer.apple.com/programs/enroll. It costs
   US$99 a year, charged in rupees. Use an Apple ID with two-factor sign-in; your legal name is
   shown as the seller. Approval takes 1–2 days.
2. **Sign in with Apple** (Apple requires it, because the app offers Google sign-in):
   - Supabase → Auth → Providers → **Apple**: on. In **Client IDs**, add `com.naukriswitch.app`.
     The iPhone app uses Apple's own sheet, so it needs no secret key.
   - The build turns the capability on (`usesAppleSignIn` is already in app.json).
3. **Build and upload** (EAS makes the certificates when you sign in with your Apple ID):
   ```
   npx eas-cli build -p ios --profile production
   ```
   ```
   npx eas-cli submit -p ios --latest
   ```
   The submit step creates the app in App Store Connect if it isn't there yet. The "uses no
   special encryption" answer is already set, so Apple won't ask on each build.
4. **App Store Connect → TestFlight:**
   - **Test Information:** beta description (what to test), feedback email `admin@naukriswitch.com`,
     privacy policy URL, and the review login (review@ and its password).
   - **Internal testing:** you and up to 100 people with App Store Connect access. No review; good
     for a first look.
   - **External testing:** create a group → add the build → **Beta App Review** (usually within a
     day) → **Enable public link** → share it. People install the TestFlight app, then yours.
5. **Keep in mind:**
   - Each build expires after **90 days**, so upload a new one before then.
   - Each new version number goes through Beta App Review again (new builds of the same version
     usually don't).
   - Pro: iPhone users can buy it on naukriswitch.com and it works on their iPhone. The app itself
     never sells or links to it.
   - **Before a full App Store release**, Apple requires Pro to also be sold inside the app (in-app
     purchase; Apple keeps 15% under its Small Business Program). Fill in the App Privacy answers
     too, matching the Data safety table above. Tell me when you get there; it's a separate piece
     of work.
