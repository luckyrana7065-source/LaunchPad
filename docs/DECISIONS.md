# Decisions

This file records the choices made while building LaunchPad: what was decided, why, and who decided.
**Owner** decisions were made by the product owner. **Eng** decisions were made during the build and can be revisited.
The open questions waiting on the owner are at the end.

## Product (owner)

| Date | Decision |
|---|---|
| 2026-12-20 | **Pricing: free plan; Pro at ₹499/month or ₹2,499 for 6 months** (prices include GST). Replaces ₹199/month or ₹1,999/year. The 6-month plan matches one placement season. The terms state the price, so the policy version was bumped and everyone agrees again. |
| 2026-12 | No ads in any plan. The free plan is generous but limited, and leads to Pro at clear moments. |
| 2026-12 | Phone OTP is mandatory at sign-up. Email, Google and Apple are also offered. |
| 2026-12 | Job screenshots and uploaded PDFs are never stored: they are read once in memory, then discarded. |
| 2026-12 | Every user-facing string goes through i18n so other languages can follow (Hindi in Devanagari, Tamil, Telugu, Kannada, Marathi, Bengali). The AI reads Hinglish and Hindi and writes professional English. |
| 2026-12-19 | **The app is English only.** A Hinglish version was built, then dropped by the owner the same day. Text stays in locale files so a language can be added later. The AI still reads Hinglish or Hindi notes and writes professional English. |
| 2026-12 | Voice input: transcribe, then structure, with the "never invent facts" rule. |
| 2026-12 | Salary and demand figures are shown as *estimated*, with their source and date. |
| 2026-12 | Sentry for crashes, plus privacy-respecting product analytics for the funnel: install → signup → onboarding done → first résumé → first job match → first mock interview → Pro. |
| 2026-12 | DPDP Act: consent at sign-up, a plain-language privacy notice, data export and full deletion. |
| 2026-12 | Dependabot PRs 5–8 are never merged. |
| 2026-12-20 | **Employers come later (Phase 6).** Employers will post jobs in the app. When a candidate applies, the employer sees the résumé and Job Fit score, plus the mock-interview and quiz results only if the candidate opts in for that application. Practice stays private, results are frozen at the moment of applying, and withdrawing removes access. Details in `docs/ROADMAP.md`, Phase 6. |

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
| 2026-12-19 | All screen text goes through i18next (English only), initialised synchronously, with typed keys. Guide: `docs/i18n.md`. | Wording lives in one place and typos in keys fail the build; adding a language later needs no screen changes. |
| 2026-12-19 | Every AI call writes one row to `public.ai_calls`: feature, model, tokens, estimated cost, latency, outcome, and whether a fallback model answered. No prompts or outputs. Only the service role can read it; `ai_cost_daily` gives daily totals. On account deletion the user link is cleared (not the row). Prices live in `_shared/ai-cost.ts`; an unknown model is logged with no cost, never a guess. | Cost per feature and per user must be measurable before we switch features to cheaper models or change free limits. |
| 2026-12 | Edge Functions are deployed by a manual GitHub workflow (pinned Supabase CLI 3.7.0). Secrets live only in Supabase and GitHub secrets. | No secrets in code; deploys are deliberate. |
| 2026-12 | Crash reports are on by default but anonymous (scrubbed, no user id, no console or bodies); usage analytics were opt-in until the owner changed them to on by default on 2026-12-19 (decision 8). Both can be changed in Settings > Privacy, and neither runs without its key or on web. | Crash data is needed to keep a ₹10k phone stable; analytics follow owner decision 8. Details in docs/observability.md. A lawyer should confirm the crash-report default during the privacy review. |
| 2026-12-19 | LaunchPad is for **18 and older** for now. Consent is a required screen after sign-in (not just a line on the welcome screen), recorded server-side with version and time, and asked again when the documents change. | Under the DPDP Act, anyone under 18 needs verifiable parental consent, which we can't do yet. A recorded, versioned agreement is what the Act expects. A lawyer should confirm. |
| 2026-12-19 | "Download my data" is a database function returning one JSON file (profile, quiz, skills, résumés, jobs, agreements, plan, AI usage counts). | One place lists everything we store, so the export and the privacy notice stay in step. |
| 2026-12-19 | **The app learns from feedback** (owner's choice of "recursive self-improvement"). Every AI answer carries a call id and prompt version; people rate suggestions; a weekly job drafts a better prompt for the weakest feature and opens a pull request only if our evals show it is no worse. Nothing changes for users until the owner merges. Guide: `docs/ai-feedback-loop.md`. | The AI improves from real complaints, but a person always approves what ships, and every change is measured against the same checks. |
| 2026-12-19 | Feedback stores no content. Sharing the actual text is a separate tick-box on each 👎, kept 90 days, never put in a pull request or log. "Used" and "dismissed" signals are sent only while usage stats are on. | The text people write about themselves is the most sensitive thing we hold; the loop works on counts and reasons, with examples only when someone chooses to share. |
| 2026-12-19 | Résumé dates are "YYYY-MM" or "YYYY". A month is never inferred; for counting experience only, a year-only start counts as January and a year-only end as December (or the current month in the current year). | Most Indian freshers write years only; inventing months would put false facts on a résumé. |
| 2026-12-19 | The ATS score is always computed one way (`atsReportFor`, job keywords first, else the role's), at creation, on the list and in the editor. Tips carry pure-data fix descriptors; nothing is added to a résumé without a tap, and adding a keyword asks which skills group. | The list, editor and new résumés always agree, and fixes never put a skill the person doesn't have on their résumé. |
| 2026-12-19 | Drag to reorder is custom-built on gesture-handler and Reanimated (no list library). Move up / Move down accessibility actions replace the arrow buttons. | Works with our versions on phone and web, and stays accessible. |
| 2026-12-19 | Résumé limits (free 3, Pro 20) live in the shared contract and a test checks them against the database. While Pro can't be bought, the copy says "coming soon" with the price and never links to a paywall. | One source of truth; no promise of something people can't buy yet. |
| 2026-12-19 | Offline drafts stay on the phone per user, survive sign-out, and are deleted when saved, after 30 days, with the résumé, or with the account. On a real conflict between devices the person chooses; nothing is merged automatically. | Expired logins sign people out without their choice; losing half-written notes would hurt more than the small shared-phone risk (another account can't read them). |
| 2026-12-19 | The AI summary streams (SSE) with the same rules as before, plus a plain-text output section. Stopping keeps nothing and still uses the AI quota unit. The weekly improver counts both prompt versions together. | Text appears in about a second instead of after the whole answer; quota stays simple and abuse-proof. |
| 2026-12-22 | Signed-in navigation is four bottom tabs (Home, Jobs, Résumés, Career) with every other screen opening on top of them. Home is a hub: scan a job, what's next, goal, job-search counts, main résumé, recent jobs. After 30 minutes in the background the app opens on Home again, except during an unsaved quiz retake. | One consistent way around, like most apps: every screen is at most one tap from a tab, and back always lands where the person came from. |
| 2026-12-22 | Mock interviews (Phase 3) are typed for now, in rounds of 3 or 5 questions, with feedback on each answer (four 1-5 scores, strengths, improvements, filler words, a sample answer built only from the person's facts) and up to 3 tries per question. Free accounts get 3 rounds a week, Pro 30. The debrief is worked out in code, not by the AI. Interview is a fifth tab. Voice answers wait for a development build; streaming and prompt evals come later. | Typed answers work in Expo Go today and cost less; a weekly limit protects AI spend while still letting people practise before each real interview. |
| 2026-12-22 | Skill sprints (Phase 4) use lessons written once per skill, level, length and prompt version and shared by everyone; the AI sees only the skill's name. The quiz is scored on the server, once, and its answers never reach the app. Each skill goes basics → practice → prove; passing prove (quiz 80+ and the AI-checked task) earns the badge and adds the skill to the profile. Streaks count days in India and forgive one missed day a week. All scores, streaks and badges are written only by the server. | Shared lessons keep AI cost near zero as people grow; server-side scoring makes badges worth something to employers; a weekly freeze keeps streaks kind. |
| 2026-12-22 | Fix round after the QA pass. When the account can't be loaded at launch, a "Couldn't load your account" screen offers Try again and Sign out, and coming back to the app retries. Sign-out always signs out on the phone, even offline. A part of Home that didn't load says so instead of showing "none". The main résumé switches in one database call (`set_primary_resume`), and the first résumé is always the main one. Offers are counted apart from interviews. The SMS wait is kept across "Change number" and app restarts. Screens that reload on focus share one helper (`useFocusLoad`), so a tab that is only hidden still updates. Before/after images: `docs/screenshots/fix-round/`. |
| 2026-12-22 | "Remove from my jobs" (job page, with a confirm step) deletes the person's `user_jobs` row outright rather than archiving it: a mis-scan should leave nothing behind, the app already had delete rights on its own rows, and re-scanning the post brings it back. Its reminders are cancelled and the cached copy dropped. No undo. |

## Answered by the owner (2026-12-19)

| # | Question | Decision |
|---|---|---|
| 1 | Real-device builds | **Free EAS development builds.** The owner creates a free Expo account when Phase 2 needs it. |
| 2 | Speech-to-text | **On-device recognition** (free; Hindi and en-IN). Audio never leaves the phone. Needs the dev build. |
| 3 | AI model per task | **The smaller model where evals show equal quality**, plus prompt caching. The top model stays for résumé building and interview feedback. |
| 4 | Real-API eval budget | **Up to about ₹1,000 a month.** Offline checks on every push; real-AI checks nightly or before releases, capped. The Anthropic key is stored as a GitHub secret by the owner. |
| 5 | Second language and review | First answer: Hinglish instead of Hindi. **Changed the same day: English only, no second language for now.** |
| 6 | SMS provider for launch | **MSG91**, with DLT registration before launch. Twilio stays for testing. |
| 7 | Privacy notice and terms | **Claude drafts them in plain language; a lawyer reviews** before launch. |
| 8 | Analytics | **PostHog**, EU data region. No résumé content or personal details are sent. First answer: opt-in only. **Changed 2026-12-19: on by default**, with a visible switch to turn it off on the consent screen and in Settings. The lawyer should confirm this meets the DPDP consent rules. |
| 9 | ATS grade colours | **Orange for "Good"**, green for "ATS-ready", red for "Needs work". |
