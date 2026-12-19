# Decisions

This file records the choices made while building LaunchPad: what was decided, why, and who decided.
**Owner** decisions were made by the product owner. **Eng** decisions were made during the build and can be revisited.
The open questions waiting on the owner are at the end.

## Product (owner)

| Date | Decision |
|---|---|
| 2026-12 | Pricing: free plan; Pro at ₹199/month or ₹1,999/year. |
| 2026-12 | No ads in any plan. The free plan is generous but limited, and leads to Pro at clear moments. |
| 2026-12 | Phone OTP is mandatory at sign-up. Email, Google and Apple are also offered. |
| 2026-12 | Job screenshots and uploaded PDFs are never stored: they are read once in memory, then discarded. |
| 2026-12 | Hindi ships first. Every user-facing string goes through i18n so Tamil, Telugu, Kannada, Marathi and Bengali can follow. The AI reads Hinglish and Hindi and writes professional English. |
| 2026-12 | Voice input: transcribe, then structure, with the "never invent facts" rule. |
| 2026-12 | Salary and demand figures are shown as *estimated*, with their source and date. |
| 2026-12 | Sentry for crashes, plus privacy-respecting product analytics for the funnel: install → signup → onboarding done → first résumé → first job match → first mock interview → Pro. |
| 2026-12 | DPDP Act: consent at sign-up, a plain-language privacy notice, data export and full deletion. |
| 2026-12 | Dependabot PRs 5–8 are never merged. |

## Engineering

| Date | Decision | Why |
|---|---|---|
| 2026-12 | Expo (SDK 58) + Expo Router, TypeScript strict, Supabase (Postgres + RLS, Auth, Edge Functions on Deno). | One codebase for Android, iOS and web. The database enforces who can see what. |
| 2026-12 | Request/response types live in `supabase/functions/_shared/contracts` as plain TS + zod, imported by both the app (`@contracts/*`) and the functions. | One source of truth, so the app and the server can't drift. |
| 2026-12 | Every table: RLS on, and explicit grants only (anon/authenticated get exactly what they need). `service_role` can use every table, and default privileges make that automatic for new tables. A DB test enforces it. | A missing grant on `resumes` broke every job match in production (found in the live E2E test, 2026-12-18). |
| 2026-12 | AI quotas are enforced in the database per user per day (Asia/Kolkata date), with a refund when a call fails. Free: 3 résumé builds, 10 rewrites, 5 summaries, 3 job scans. Pro: 30 / 200 / 50 / 50. | Controls cost; a user never loses quota to our errors. The numbers are owner-adjustable. |
| 2026-12 | Edge Functions check the login *before* reading the request body. | Anonymous callers can't make us read megabytes. |
| 2026-12 | All Edge Function calls go through `invokeFunction`: on 401 it renews the login once and retries; if that fails, it signs out on the device. | Table reads only check the token, while functions check the session, so an ended session used to leave users stuck on "session expired". |
| 2026-12 | AI output is always editable, and the AI writes `[placeholders]` instead of guessing numbers. Placeholders never count towards the ATS score, and export warns about them. | Never invent facts. |
| 2026-12 | Scores are computed by deterministic code, never by the AI. ATS: 23 checks worth 100 points. Job Fit: 40/15/15/10/10/10 weights minus knockouts. Rules are in `docs/scoring.md`. | Explainable, testable, free to run, and the same answer every time. |
| 2026-12 | A job skill written as a choice ("Power BI or Tableau", "VLOOKUP/XLOOKUP") is met by any one option; bracketed parts of a listed skill count as skills. | The live test showed false "missing must-haves". |
| 2026-12 | The onboarding quiz resumes on career paths when answers are already saved. | Closing the app there used to restart all 14 questions. |
| 2026-12 | The ATS score is not shown until the target keywords have loaded. | It used to show 89 "ATS-ready", then drop to 73. |
| 2026-12 | Edge Functions are deployed by a manual GitHub workflow (pinned Supabase CLI 3.7.0). Secrets live only in Supabase and GitHub secrets. | No secrets in code; deploys are deliberate. |

## Waiting on the owner

These cost money, are legal text, or are branding. Each has a recommendation.

1. **Real-device builds.** Expo Go can't run Sentry, RevenueCat, Android push or on-device speech. *Recommend:* free EAS development builds, which need a free Expo account.
2. **Speech-to-text for voice input.** *Recommend:* on-device recognition (free, supports Hindi and en-IN, needs a dev build). The paid fallback is a cloud speech API.
3. **AI model per task.** Today every call uses the top model; a first résumé costs about ₹18 in AI. *Recommend:* the small fast model for extraction and short rewrites, wherever the evals show equal quality, plus prompt caching. That could cut the cost several times over.
4. **Real-API eval budget.** *Recommend:* offline checks on every push, plus a nightly or manual run against the real API with a small monthly cap. The key is stored as a GitHub secret.
5. **Hindi review.** A native speaker should review the Hindi copy for a natural tone before launch.
6. **SMS provider for launch.** Production SMS in India needs DLT registration. *Recommend:* MSG91. Twilio is fine for testing now.
7. **Privacy notice and terms.** I will draft them in plain language; a lawyer should review them before launch.
8. **Analytics vendor.** PostHog stores data in the US or EU, so it would be opt-in. Approve it, or choose another vendor.
