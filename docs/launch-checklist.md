# Launching NaukriSwitch: every step, in order

This guide covers everything left before the first 100–500 customers, one click at a time.
**You** marks steps only you can do; **Claude** marks the ones I do. Each step says where to go,
what to type, and what you should see when it worked. If you see anything else, stop and send me
a screenshot.

Never paste a secret key or password into the chat. Keys go straight into Supabase, as each step
says.

## Where you are (updated 26 December)

- [x] Stage 0: new code merged and the website updated
- [x] 1.1 Database updated (`db push`), and 1.2 checked: all three updates are live
- [x] 1.3 Server functions deployed
- [ ] **Next: 1.4 Sign-in methods.** Continue from here.

## Start these on day 1: they take days of waiting

| What | Waiting time | Step |
|---|---|---|
| Cashfree KYC approval | 2–7 working days | 6.1 |
| Google Play developer account check | 2–7 days | 8.1 |
| Apple Developer Program approval | 1–2 days | 9.1 |
| Google's brand check (your name on the Google sign-in screen) | 2–3 working days | 3.5 |
| Play's closed test: 12+ testers for 14 days in a row | 14 days | 8.6 |

## What it costs

| | Cost |
|---|---|
| Vercel Pro (needed once you sell on the website) | about $20 a month |
| Supabase Pro (backups; recommended once people depend on it) | $25 a month |
| Google Play developer account | $25 once |
| Apple Developer Program (only for iPhone) | $99 a year |
| AI (Anthropic API) | pay per use; you set a monthly limit |
| Sentry (crash reports), Resend (email) | free plans are enough |
| Cashfree | no platform fee on the first ₹20 lakh until 31 March 2027, then about 1.95% + GST |

---

## Stage 0. Get the new code (10 minutes)

**0.1 Claude.** I merge the work into your main branch, `claude/sharp-planck-1gaofn`, once you say
yes. Vercel then updates the website by itself in about 2 minutes.

**0.2 You. Check the website.** Open these pages:
- https://naukriswitch.com/pro: it should say **"Pro opens soon"**.
- https://naukriswitch.com/refunds: it should say **"Payments are final"**.
- https://naukriswitch.com/delete-account: it should open.

**0.3 You. Update the copy on your computer.** Open the terminal in the NaukriSwitch folder, the
same place you ran `npx supabase db push` before. Run:
```
git checkout claude/sharp-planck-1gaofn
```
```
git pull
```
You should see a list of changed files ending in something like `82 files changed`. If it says
*"Your local changes would be overwritten"*, stop and send me a screenshot.

## Stage 1. Supabase: database, server functions and sign-in (30 minutes)

**1.1 You. Update the database.** In the terminal:
```
npx supabase db push --remote
```
It lists 3 updates (`found_jobs`, `web_payments`, `launch_checks`) and asks **Y/n**. Type `Y`.
You should see **"Finished supabase db push."**

**1.2 You. Check it.** Supabase dashboard → **SQL Editor** → **New query**. Open
`supabase/check-applied.sql` from the folder, copy all of it, paste it, and click **Run**. Every
row should end in `true`.

**1.3 You. Deploy the server functions.** GitHub → your repository → **Actions** → **Deploy Edge
Functions** → **Run workflow**. Set "Use workflow from" to `claude/sharp-planck-1gaofn`, leave the
box empty, and click **Run workflow**. After about 3 minutes you should see a green tick. If it's
red, send me a screenshot of the red step. Or in the terminal:
`npx supabase functions deploy --use-api`.

**1.4 You. Sign-in methods.** Supabase → **Authentication** → **Sign In / Providers**:
- **Phone:** off. Save.
- **Email:** on.
  - "Confirm email": on.
  - **Email OTP Length: 6.**
  - Email OTP Expiration: 3600 seconds.
  - Save.

**1.5 You. The app's return address.** Authentication → **URL Configuration** → Redirect URLs →
**Add URL** → `naukriswitch://auth/callback` → Save. Keep the entries already there.
To test Google sign-in in **Expo Go**, run `npx expo start --tunnel` and open the app from that QR
code. Supabase never accepts an IP address as a return address (only 127.0.0.1), so Expo Go on Wi-Fi
(`exp://192.168.…`) always finishes on the website. Tap Continue with Google once, then add the exact
address from the `WARN [auth] Expo Go:` line in the Metro terminal, ending in `/--/auth/callback`
(like `exps://c-yourname-abc123.on.expo.app/--/auth/callback`). The "Metro waiting on" address
without that ending doesn't match.
It stays the same on that computer. Don't add `exp://**`, which would accept anyone's Expo tunnel.

**1.6 You. The code in the emails.** Authentication → **Emails** → **Templates**. Do this for
**both** "Confirm signup" and "Magic Link": new people get the first, returning people the second.

Subject: `Your NaukriSwitch code: {{ .Token }}`

Body (replace everything that's there):
```html
<h2>Your NaukriSwitch sign-in code</h2>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Type this code in the app or on the website. It works for one hour.</p>
<p>If you didn't ask for it, ignore this email.</p>
```
Click **Save** on each.

**1.7 You. Who the emails come from.** Authentication → Emails → **SMTP Settings**:
- Sender email: `admin@naukriswitch.com`
- Sender name: `NaukriSwitch`

The host, port and password stay as they are (Resend). Save.

**1.8 You. The same sender for the server's emails.** Supabase → **Edge Functions** → **Secrets**
→ Add new secret:
- Name: `EMAIL_FROM`
- Value: `NaukriSwitch <admin@naukriswitch.com>`

Save.

**1.9 You. The stores' review account.** Authentication → **Users** → **Add user** → **Create new
user**:
- Email: `review@naukriswitch.com`
- Password: a long one. Keep it in your password manager; you give it to Google and Apple later.
- **Auto Confirm User:** ticked.

Click **Create user**. This account signs in with its password, so it needs no mailbox.

## Stage 2. Email that lands in the inbox (20 minutes, then a day of waiting)

**2.1 You. A mailbox for admin@.** At your email provider (where luckyrana@naukriswitch.com lives),
add `admin@naukriswitch.com`, either as its own mailbox or as an alias that delivers to
luckyrana@. Send it a test email from your Gmail; it should arrive.

**2.2 You. Check Resend.** resend.com → **Domains** → `naukriswitch.com`. Every record should say
**Verified**. If one doesn't, copy it into GoDaddy as in 2.3.

**2.3 You. Check SPF at GoDaddy.** GoDaddy → **My Products** → `naukriswitch.com` → **DNS**. Look
at the TXT records whose Name is `@`:
- **Exactly one** may start with `v=spf1`. It should include your email provider. The provider's
  setup page shows the value, e.g. `v=spf1 include:zoho.in ~all` for Zoho, or
  `include:_spf.google.com` for Google.
- If there are two `v=spf1` records, merge them into one: `v=spf1 include:A include:B ~all`.
  Then delete the other.
- Resend's own SPF sits on the `send` name, not `@`. Leave it.

**2.4 You. Add DMARC.** Still in GoDaddy DNS → **Add New Record**:
- Type: **TXT**
- Name: `_dmarc`
- Value: `v=DMARC1; p=none; rua=mailto:admin@naukriswitch.com; adkim=r; aspf=r; pct=100`
- TTL: **1 Hour**

Save.

**2.5 You. Check the next day.**
- mxtoolbox.com → **DMARC Lookup** → `naukriswitch.com` → it shows your record with green ticks.
- Sign in on naukriswitch.com/pro with your Gmail address. When the code arrives, open the email →
  **⋮** → **Show original**. SPF, DKIM and DMARC should each say **PASS**.

**2.6 You. In 2–4 weeks:** if the daily reports to admin@ show only Resend and your email provider,
change the value's `p=none` to `p=quarantine`.

## Stage 3. Google sign-in screen (15 minutes, then 2–3 days for Google's check)

**3.1 You.** Find the right project. Supabase → Authentication → Sign In / Providers → **Google**
shows a Client ID. In console.cloud.google.com, pick the project (top-left list) where **Google
Auth Platform → Clients** shows that same ID.

**3.2 You. Branding.** Google Auth Platform → **Branding**:
- App name: `NaukriSwitch`
- User support email: your Gmail, or admin@ if it's a Google account
- App logo: leave empty for now (a logo needs step 3.5 first)
- Application home page: `https://naukriswitch.com`
- Privacy policy link: `https://naukriswitch.com/privacy/`
- Terms of service link: `https://naukriswitch.com/terms/`
- Authorized domains: `naukriswitch.com`, and `trtxyknaszhrzqatddcr.supabase.co`
- Developer contact: your email

Save.

**3.3 You. Audience.** Google Auth Platform → **Audience**. If it says "Testing", click **Publish
app** → Confirm. It should now say **"In production"**. In Testing, only listed test users can
sign in. There's no Google review, because only email, profile and openid are used.

**3.4 You. Data Access.** It should list only `.../auth/userinfo.email`,
`.../auth/userinfo.profile` and `openid`. Remove anything else.

**3.5 You. Optional: your name instead of supabase.co.**
1. search.google.com/search-console → **Add property** → **Domain** → `naukriswitch.com`.
2. It gives you a TXT record. Add it in GoDaddy DNS like 2.4: Name `@`, the value it shows.
3. Back in Search Console, click **Verify**.
4. Then Google Auth Platform → **Verification Center** → **Get verified** (brand verification).
   Google checks in 2–3 working days.
5. After that, you can upload the 120×120 logo in Branding.

**3.6 You. See what customers see.** Open a private browser window and go to:
`https://trtxyknaszhrzqatddcr.supabase.co/auth/v1/authorize?provider=google`. That's the exact
screen your customers get.

## Stage 4. AI for other people (15 minutes). Do it before the first tester (Stage 7)

The bridge is fine while only you use the app. A Claude subscription covers only your own use,
and the bridge stops when your computer sleeps.

**4.1 You.** console.anthropic.com → sign up (an individual account is fine). Then:
- **Settings → Billing**: add a card, and buy credits (e.g. $20).
- **Settings → Limits**: set a monthly spend limit (e.g. $50), so a surprise can't run up a big
  bill.

**4.2 You.** **API Keys** → **Create Key** → name it `naukriswitch-supabase` → copy it. It starts
`sk-ant-`.

**4.3 You.** Supabase → **Edge Functions** → **Secrets** → Add new secret:
- Name: `ANTHROPIC_API_KEY`
- Value: paste the key

Save. Nothing to redeploy.

**4.4 You. Check it.** In the app, run one **Check your Job Fit**. It should work with your
computer's bridge switched off. Supabase → Edge Functions → **Logs** shows no errors.

## Stage 5. Crash reports dashboard (Sentry, 30 minutes)

**5.1 You.** sentry.io → **Sign up** (free Developer plan). When asked for data storage, choose
**EU**. Organization name: `naukriswitch`.

**5.2 You.** **Projects** → **Create Project** → platform **React Native** → alert frequency
"Alert me on every new issue" → project name `naukriswitch-app` → **Create Project**. Skip the
setup instructions it shows; the app already has Sentry built in.

**5.3 You.** Settings → Projects → naukriswitch-app → **Client Keys (DSN)** → copy the DSN. It
looks like `https://abc123@o456.ingest.de.sentry.io/789`. It's a public value, so it's safe to
send me.

**5.4 Claude.** I add it to the build settings. Every build from then on reports crashes, with
nothing personal: no name, email or résumé text. People can switch it off in Settings.

**5.5 You. The dashboard.**
- **Issues:** each crash, grouped. Sort by **Users** to see what hurts most people.
- **Releases:** per app version, **Crash Free Sessions** and **Crash Free Users**. Before you
  widen a rollout (8.9), it should be over 99.5%.
- **Dashboards → Create Dashboard** (if your plan shows it). Name it "App health" and add four
  widgets:
  1. Line chart, "Crash Free Sessions", last 14 days
  2. Bar chart, errors grouped by `release`
  3. Table, top issues sorted by users
  4. Table, errors grouped by `device.model`

**5.6 You. Alerts.** **Alerts** → **Create Alert** → **Issues** → "A new issue is created" → action
"Send a notification to" your email. Add a second one: "Number of users affected by an issue is
more than 20 in one hour".

Google Play shows crashes too (Play Console → **Android vitals**), and so does Apple (App Store
Connect → TestFlight → **Crashes**), with no setup.

## Stage 6. Pro payments with Cashfree (1 hour, plus KYC waiting)

**6.1 You. Sign up.** merchant.cashfree.com → **Sign up** with your mobile number and email →
choose **Payment Gateway**.
- Business type: **Individual** / **Unregistered business**. If nothing fits a person with no
  GST, stop and tell me; we'd switch to Razorpay, which accepts that.
- Documents: PAN, Aadhaar, your bank account (a cancelled cheque or statement).
- Website: `https://naukriswitch.com`.
- What you sell: "Online career coaching app. Digital passes (1 or 6 months) for premium features."

Cashfree checks the website for these pages, which are all there:
- terms: `/terms`
- privacy: `/privacy`
- refund policy: `/refunds`
- contact: admin@ in the footer
- prices: `/pro`

If they ask for a phone number or an address on the contact page, tell me.

**6.2 You. Test keys** (these work before KYC is approved). In the dashboard, switch the top
toggle to **Test** → **Developers** → **API Keys** → **Generate API Keys**. You'll see an
**App ID** (it starts with `TEST`) and a **Secret Key**.

**6.3 You. Put them in Supabase.** Edge Functions → **Secrets** → add three secrets:
- `CASHFREE_APP_ID` = the App ID
- `CASHFREE_SECRET_KEY` = the Secret Key
- `CASHFREE_ENV` = `sandbox`

**6.4 You. The webhook.** This lets Pro turn on even if someone closes the page. Cashfree, still in
Test → **Payment Gateway → Developers → Webhooks** → **Add Webhook Endpoint**:
- URL: `https://trtxyknaszhrzqatddcr.supabase.co/functions/v1/payments/webhook`
- Version: the newest in the list
- Events: payment success, and refund. Leave out failed and dropped payments; the server ignores
  them anyway.

If it says the endpoint didn't respond as expected, click **Continue**, then tick the events by
hand.

**6.5 You. Switch Pro on for the test.** Supabase → SQL Editor:
```sql
update public.feature_flags set enabled = true where key = 'web_payments';
```

**6.6 You. Buy a test pass.**
1. Open naukriswitch.com/pro and sign in with your app account's email.
2. Choose **1 month**. Mobile number: `9999999999`. Click **Pay ₹499 securely**.
3. In Cashfree's pop-up, choose **UPI** and enter `testsuccess@gocash`, then pay.

You should see **"You're on Pro"**, and the app's **Settings** should show **Plan: Pro until …**
(close and reopen Settings). In Supabase → Table Editor → `payments`, the row says `paid`.

**6.7 You. Undo your test Pro.** Put your own email in, then run:
```sql
update public.subscriptions set expires_at = now()
where store = 'web' and user_id = (select id from auth.users where email = 'you@example.com');
```

**6.8 You. Switch it off again** until live keys:
```sql
update public.feature_flags set enabled = false where key = 'web_payments';
```

**6.9 You. Go live** once Cashfree approves the KYC:
1. **Vercel → Settings → Billing → Upgrade to Pro.** The free plan doesn't allow selling.
2. Cashfree → switch to **Live** → Developers → API Keys → **Generate**.
3. In Live mode, add the same webhook again (6.4).
4. Supabase Secrets: replace `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY` with the live ones, and
   set `CASHFREE_ENV` to `production`.
5. Run 6.5 again to switch Pro on.
6. Buy one real 1-month pass yourself, with your own UPI. That money settles to your bank, minus
   the fee.

**6.10 You. In the first weeks.** Cashfree → **Analytics** shows the success rate. UPI usually
succeeds 90–95% of the time. If yours stays clearly lower, tell me; the switch to Razorpay is one
secret (`docs/payments.md`).

## Stage 7. Build the app and test it on your phone (1–2 hours)

**7.1 You.** expo.dev → **Sign up** (free).

**7.2 You.** In the terminal:
```
npx eas-cli login
```
Type your Expo email and password. Then:
```
npx eas-cli init
```
Answer **Y** to create the project. It prints a **project ID** and adds it to `app.json`. Send me
that ID (it isn't secret) and I'll save it in the code. Then run `git checkout -- app.json`, so
your next `git pull` doesn't clash.

**7.3 You. A test build for Android:**
```
npx eas-cli build -p android --profile preview
```
- "Generate a new Android Keystore?" → **Y**. Expo keeps it safe for you.
- On the free plan the build waits in a queue: often 10–60 minutes. It ends with a link and a QR
  code.

**7.4 You. Install it.** Scan the QR code with your Android phone → download → open the file →
allow "install unknown apps" for your browser when asked → **Install**.

**7.5 You. Test these, ticking each:**
- [ ] A new email: the 6-digit code arrives within a minute, you set your name, and Home opens
- [ ] Sign out, then **Continue with Google**
- [ ] Import a résumé (PDF) and see its ATS grade
- [ ] Jobs → open a job → **Check your Job Fit** → **Apply** opens the company's page
- [ ] **Scan a job** from a screenshot. After 3 checks in a day, the 4th says the limit is reached
- [ ] One mock interview round
- [ ] Settings shows **Plan: Free**
- [ ] Settings → switch crash reports off and on → **Download my data**
- [ ] With a spare email: Settings → **Delete my account** works
- [ ] Turn on airplane mode: the app says you're offline and nothing is lost
- [ ] Phone settings → largest font size: the screens still read well

## Stage 8. Google Play (1 day of work, 14 days of testing, up to 7 days of review)

**8.1 You. Developer account.** play.google.com/console/signup → **Yourself** (personal account) →
pay $25.
- Google checks your ID (PAN or Aadhaar).
- It asks you to install the **Play Console** app on an Android phone, to confirm you have a real
  device.
- It verifies your email and phone.
- This takes 2–7 days.

**8.2 You. Create the app.** Play Console → **Create app**:
- App name: `NaukriSwitch`
- Default language: **English (India)**
- **App**, **Free**
- Tick the declarations → **Create app**

**8.3 You. The build for the store:**
```
npx eas-cli build -p android --profile production
```
It ends with a link to an `.aab` file. Download it.

**8.4 You. Closed testing.** Play Console → **Test and release → Testing → Closed testing** →
**Create track** (name: `testers`) → **Create new release**:
- Choose "Use Google-generated key" (Play App Signing) → **Continue**.
- Upload the `.aab`. Release notes: "First test version".
- **Next** → **Save and publish**.

**8.5 You. Testers.**
1. groups.google.com → **Create group** `naukriswitch-testers`, open to anyone with the link.
   Invite **at least 15 people**, so you stay above 12 if some drop out.
2. In the track: **Testers** tab → add the group's email.
3. Copy the **opt-in link** and send it to them. Each one opens the link → **Become a tester** →
   installs the app from Play.
4. They must keep it installed for 14 days. Ask them to really use it and send you feedback:
   Google asks what you learned.

**8.6 You. App content** (Policy → **App content**). Answer each one:
- **Privacy policy:** `https://naukriswitch.com/privacy/`
- **App access:**
  - Choose "All or some functionality is restricted" → **Add instructions**.
  - Name: "Review account".
  - Username: `review@naukriswitch.com`; password: from 1.9.
  - Instructions: "Tap Continue with email, type the email, a password field appears, enter the
    password, tap Sign in."
- **Ads:** No. If you ever run a banner of kind `ad`, change this to Yes.
- **Content rating:**
  - Email: admin@. Category: **All other app types**.
  - Answer No to violence, sexual content, language, drugs, gambling, and to "Can users interact
    or exchange content".
  - Usually rated for everyone.
- **Target audience:** **18 and over** only.
- **News app:** No. **Government app:** No.
- **Financial features:** "My app doesn't provide any financial features".
- **Health:** none.
- **Data safety:**
  - "Does your app collect or share any of the required user data types?" **Yes**.
  - Is data encrypted in transit? **Yes**.
  - Can people ask for their data to be deleted? **Yes**.
  - Account creation: "Username and other authentication" (email code), and the delete link
    `https://naukriswitch.com/delete-account/`.
  - Shared with third parties: **No** (services that work for you, like Supabase and Sentry, don't
    count).
  - Then tick these as **Collected**:

    | Data type | Purpose | Optional? |
    |---|---|---|
    | Personal info → Name | App functionality, Account management | Required |
    | Personal info → Email address | App functionality, Account management | Required |
    | Personal info → Phone number | Account management (only older accounts) | Optional |
    | Files and docs | App functionality (résumés) | Required |
    | Photos | App functionality (job screenshots, not kept) | Optional |
    | App activity → App interactions | Analytics | Optional |
    | App info and performance → Crash logs | Analytics | Optional |
    | App info and performance → Diagnostics | Analytics | Optional |
    | Device or other IDs | Analytics (a random id) | Optional |

**8.7 You. Store listing** (Grow → Store presence → **Main store listing**):
- App name: `NaukriSwitch: Job Fit & Résumé`
- Short description: `Know your fit for any job, fix your résumé and practise interviews, with AI.`
- Full description: the text below. Don't mention Pro's price or the website: Play doesn't allow
  pointing to another way to pay.
- App icon: 512×512 PNG. Feature graphic: 1024×500. I can make both; ask me.
- Phone screenshots: 4–8, taken from your phone (Job Fit result, résumé grade, jobs list,
  interview).
- Category: **Business**. Email: `admin@naukriswitch.com`. Website: `https://naukriswitch.com`.

Full description to paste:
```
NaukriSwitch is your career coach for India's job market. Know how well you fit a job before you apply, fix what's missing, and walk into interviews prepared.

CHECK YOUR JOB FIT
Paste a job link or scan a screenshot of a job post. NaukriSwitch compares it with your résumé and shows what matches, what's missing and what to change.

A RÉSUMÉ THAT GETS PAST THE FILTERS
Import your résumé as a PDF and get an ATS grade with clear fixes. Rewrite bullet points so they show results, not duties.

PRACTISE INTERVIEWS
Mock interview rounds for the role you want, with feedback on every answer.

OPEN JOBS
Jobs from verified employers, and jobs NaukriSwitch finds on company career sites. Apply on the company's own page.

YOUR DATA, YOUR CHOICE
No ads tracking you. Download your data or delete your account at any time from Settings.

The free plan includes 3 Job Fit checks a day.
```

**8.8 You. After 14 days.** Play Console → **Dashboard** → **Apply for production**. Answer the
questions about your test. Google usually decides within 7 days.

**8.9 You. Release.** **Production** → **Create new release** → add the newest `.aab` →
**Staged rollout: 20%** → publish. Watch Sentry (Stage 5) and Android vitals for 2 days. If all is
calm, click **Increase rollout** → **100%**.

## Stage 9. iPhone: TestFlight for the first users (2–3 days including approvals)

TestFlight's public link lets up to 10,000 people install the app before a full App Store release.

**9.1 You. Apple Developer Program.** The easiest way is the **Apple Developer** app on an iPhone →
**Account** → **Enroll now** → **Individual**. You need an Apple ID with two-factor sign-in and a
photo of your ID. It costs US$99 a year, charged in rupees, and approval takes 1–2 days. Your
legal name is shown as the seller.

**9.2 You. Sign in with Apple.** Apple requires it, because the app offers Google sign-in.
Supabase → Authentication → Sign In / Providers → **Apple** → on → **Client IDs**:
`com.naukriswitch.app` → Save. The iPhone app uses Apple's own sheet, so no secret key is needed.

**9.3 You. Build:**
```
npx eas-cli build -p ios --profile production
```
- It asks you to log in to your Apple account: yes, with your Apple ID.
- "Generate a new Apple Distribution Certificate / Provisioning Profile?" → **Y** each time.
- After the queue it ends with "Build finished".

**9.4 You. Upload it to Apple:**
```
npx eas-cli submit -p ios --latest
```
If it asks to create the app in App Store Connect, answer **Y**, with name `NaukriSwitch`. After
about 15 minutes Apple emails "processing complete".

**9.5 You. TestFlight.** appstoreconnect.apple.com → **Apps** → NaukriSwitch → **TestFlight**.
1. **Test Information:**
   - Beta App Description: "Know your fit for any job and fix your résumé. Please try Job Fit,
     the résumé grade and a mock interview."
   - Feedback email: `admin@naukriswitch.com`
   - Privacy Policy URL: `https://naukriswitch.com/privacy/`
   - Sign-in information: review@ and its password
   - Your contact details
2. **Internal Testing** → add yourself and anyone with App Store Connect access (up to 100). This
   needs no review, so try it here first.
3. **External Testing** → **+** → group "Early users" → add the build → **Submit for Review**.
   Apple's Beta App Review usually takes a day.
4. Once approved: in the group → **Enable Public Link** → copy it.
5. Share the link. People install **TestFlight** from the App Store, open your link, and install
   NaukriSwitch.

**9.6 Keep in mind:**
- Each build expires after **90 days**. Build and submit a new one before then.
- Pro on iPhone: people buy it on the website and it works in the app. The app never sells it or
  links to it.
- **Before a full App Store release**, Apple needs Pro sold inside the app as well (Apple keeps
  15%). Tell me when you get there.

## Stage 10. Launch week and after

- **Every day of the first week:** look at Sentry issues, Cashfree's success rate, and Supabase →
  **Reports** (usage).
- **When people depend on it:** Supabase → Settings → Billing → **Pro** ($25 a month). It adds
  daily backups, and the project can't pause.
- **After 2–4 weeks:** tighten DMARC (2.6).
- **After your first customers:** SMS sign-in codes through MSG91, if you want them back.

---

## Checked in code (26 December)

- **Database:** every table has row-level security, and signed-out visitors can't write anything.
  Every privileged database function pins its search path. `is_pro` is closed to signed-out
  callers.
- **Server functions:** every one checks who is calling.
  - Payments: the server sets the price, and Pro turns on only when Cashfree's server says the
    order is paid.
  - Webhooks must carry the gateway's signature.
  - Limits: 10 orders an hour, a wait between sign-in codes, and daily AI quotas.
- **Tests:** app, functions (including both gateways), database and website all pass.
- **Dependencies:** the website has no warnings. The app has 11, in build tools and the SVG reader;
  the only fixes offered are downgrades, and they don't touch what people type.
