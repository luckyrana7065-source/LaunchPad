# LaunchPad

An AI career coach for students and early-career job seekers: career path finder, ATS-friendly résumés, job match from a screenshot or pasted text, personalized mock interviews, daily skill sprints and an application tracker.

Built with **React Native + Expo** (iOS, Android, web from one codebase) and **Supabase** (Postgres, Auth, Edge Functions).

| Welcome | Welcome (dark) | Phone sign-in | OTP |
|---|---|---|---|
| ![](docs/screenshots/welcome-light.png) | ![](docs/screenshots/welcome-dark.png) | ![](docs/screenshots/phone-error.png) | ![](docs/screenshots/verify-light.png) |

## What's built (Week 1)

- **Sign in:** mobile number + SMS OTP, Google, Apple, email + password (with reset).
  Every account ends up with a **verified mobile number**; Google/Apple/email users add one after signing in, and it's linked to the same account (no duplicates).
- **Database** (`supabase/migrations`): profiles (phone + email + verified flags), standard and custom skills, jobs (incl. jobs read from screenshots or pasted text, one private row per person and posting), tracker links, plans (₹499/month, ₹2,499 for 6 months), subscriptions, and employer tables that stay **switched off** behind the `employer_portal` feature flag.
- **Server functions** (`supabase/functions`): `employer-verify-email` (company email OTP, switched off) and `delete-account` (required by both app stores).
- **Design system:** light/dark themes, animated buttons, inputs, OTP boxes, haptics, accessible labels.

## Website and employer portal

`web/` is naukriswitch.com: the home page, a public job board, a page for employers, and the **employer portal**, where verified companies post jobs by pasting links. Those jobs appear on the app's Jobs page with each candidate's Job Fit. How it works and how to set it up: [docs/employer-portal.md](docs/employer-portal.md); running and deploying the site: [web/README.md](web/README.md).

## Security

- Row Level Security on every table; users can only read their own data. Verified flags, subscriptions, fit scores and feature flags can't be changed from the app. Tested in `supabase/tests/rls_test.sql`.
- Sessions encrypted with AES-256; the key lives in iOS Keychain / Android Keystore.
- OAuth uses PKCE; Apple sign-in uses a hashed nonce.
- Employer OTPs: HMAC-SHA256 hashed with a server secret, single use, 10-minute expiry, 5 attempts, 3 sends/hour, free/disposable email domains blocked, constant-time comparison.
- No secrets in the app. Server keys live only in Edge Function secrets.
- Friendly error messages only (raw server errors never shown), automatic retry with backoff for network errors, crash screen with retry.

## Run it

```bash
npm install
cp .env.example .env.local   # add your Supabase URL + publishable key
npx expo start
```

Checks:

```bash
npm run typecheck && npx eslint . && npm test
npm run test:db   # needs a local PostgreSQL; runs migrations + security tests
```

How good the AI's answers are, and whether a cheaper model can do the same work: [docs/ai-tests.md](docs/ai-tests.md).

How the app holds up with a million people, and what to set before a launch: [docs/scaling.md](docs/scaling.md). What the AI needs and costs then: [docs/ai-at-scale.md](docs/ai-at-scale.md).

## Supabase setup

1. Create a free project at supabase.com (pick the region nearest your users, e.g. Mumbai).
2. Apply migrations: `npx supabase link` then `npx supabase db push --remote`. If it fails with "already exists", the database was set up by hand: see which migrations it has with `npx supabase db query --remote --read-only --file supabase/check-applied.sql`, record those with `npx supabase migration repair --remote --status applied <versions>`, then push again.
3. **Auth → Providers:** enable Phone (connect an SMS provider such as MSG91 or Twilio), Email, Google and Apple.
4. **Auth → URL configuration:** add `naukriswitch://auth/callback` as a redirect URL. To sign in with Google or Apple while running the app in **Expo Go**, start it with `npx expo start --tunnel` and open it from that QR code: Supabase never accepts an IP address as a return address (only 127.0.0.1), so Expo Go on Wi-Fi (`exp://192.168.…`) always ends on the website, whatever the Redirect URLs list says. Tap Continue with Google once; the Metro terminal then shows a line starting `WARN [auth] Expo Go:` with the address to add, ending in `/--/auth/callback`, like `exps://c-yourname-abc123.on.expo.app/--/auth/callback`. Add that exact address as a redirect URL, ending included: the project address on the "Metro waiting on" line, without `/--/auth/callback`, doesn't match. It stays the same on that computer. Don't add `exp://**`: it would let anyone's Expo tunnel receive your users' sign-ins.
5. Deploy functions: `npx supabase functions deploy employer-verify-email delete-account`, then set secrets:
   `npx supabase secrets set EMPLOYER_OTP_SECRET=<long random string> RESEND_API_KEY=<key> EMAIL_FROM="LaunchPad <verify@yourdomain>"`.
