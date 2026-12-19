# LaunchPad roadmap

The plan from here to launch. Each phase ends with a device run, screenshots, a critical review and green CI.
**Phase 2 starts only after the owner approves this document.** Choices are recorded in [DECISIONS.md](DECISIONS.md).

## Where we are (2026-12-19)

Built and live:

- **Auth:** phone OTP (mandatory), email, Google and Apple.
- **Onboarding:** a 14-question quiz with an interest swipe deck, then career paths ranked by fit %.
- **Résumé builder:** start from your profile, an old PDF or rough notes (Hinglish works). Includes AI Improve for bullets, an AI summary, 3 ATS-safe templates, PDF export and a live ATS score with one-tap fixes.
- **Screenshot job match:** the job is read from up to 3 screenshots and scored for Job Fit with reasons, matched and missing skills, and a tracker status. Re-check fit is available, as is "Tailor my résumé" (editor mode aimed at the job).

Quality gates on every push: typecheck, lint with zero warnings, 479 app tests, 108 Deno tests, database RLS and seed tests, a secret scan and a web build.

## Step 0: the live end-to-end test (done)

A new test user went through sign-up → onboarding → career fit → résumé from rough notes (AI) → AI improve → AI summary → ATS → screenshot job match → Job Fit → tailor, on the live Supabase project.

### Timings (web build, from this sandbox; a phone on 4G will add network time)

| Action | Time | AI cost (estimate*) |
|---|---|---|
| Phone sign-in to OTP screen | 2.6 s | — |
| Career paths load | 3–4.5 s | — (no AI) |
| Rough notes → full résumé | **13.4 s** | ~$0.09 (₹7.5) |
| AI Improve, 3 bullets | **7.0 s** | ~$0.03–0.06 |
| AI summary | **6.4 s** | ~$0.02 |
| Screenshot → job + Job Fit | **15.5 s** | ~$0.05–0.08 |
| Re-check fit | 2.9 s | — (no AI) |

\*The functions log real token counts to the Supabase logs, which the build sandbox can't read. Phase 2 adds an `ai_calls` cost table, so exact cost per action shows up in a query.

### Bugs found and fixed (all pushed, CI green)

1. Every job match failed with a 500: a missing database grant on `resumes`. A migration and a DB test now ensure every table works for the functions.
2. Closing the app on career paths restarted the whole quiz.
3. An ended login left the user stuck on "session expired" for every AI feature.
4. The ATS score showed 89 "ATS-ready", then dropped to 73.
5. AI placeholders such as `[X]%` counted as real numbers in the ATS score.
6. Job Fit reported "Power BI **or** Tableau" and "VLOOKUP/XLOOKUP" as missing must-haves.

What went well: the AI kept every real fact, wrote nothing invented, turned Hinglish notes into professional English, and put `[placeholders]` where a number was needed.

## Phase 2: polish the core loop and add the application tracker

Goal: résumé → match → tailor → apply → track feels effortless and trustworthy. The order follows user value.

### 2.1 Foundations needed by everything after
- **i18n.** Move every string into English locale files (i18next). The app is **English only** (owner decision); the structure leaves room for other languages later. The AI still reads Hinglish notes.
- **Design-system pass.** One token set on a 4px grid: indigo with an orange accent, a tuned dark mode, and skeleton / empty / error-with-retry / success states on every screen. Respect reduce-motion. Transitions run 150–250 ms.
- **Observability.** ✅ Done: crash reports (Sentry, anonymous, on by default), usage analytics (PostHog EU, on by default with a switch, event catalogue) with switches in Settings > Privacy, and the `ai_calls` cost log. Turns on once the keys are added. See `docs/observability.md`.
- **DPDP basics.** ✅ Done: consent screen after sign-in (18+, recorded and versioned), draft privacy notice and terms in the app, "Download my data", existing full deletion. Owner to-do in `docs/privacy.md`.
- **AI feedback loop.** ✅ Built: every AI answer can be rated in the app (👍/👎, reasons, opt-in examples, "used it" signals), and a weekly job drafts better instructions for the weakest feature and opens a pull request only if the evals show no drop. Owner setup in the guide. Guide: `docs/ai-feedback-loop.md`.

### 2.2 Résumé builder and ATS ✅ Done (2026-12-19; owner redeploys Edge Functions)
- **Year-only dates.** Allow "2022–2025" when the user doesn't know months. Today such dates are dropped, and most Indian freshers write years only.
- Compute and save the ATS score when a résumé is created, so the list never shows "ATS –".
- Fix tips that do the work: one tap adds a keyword, fills a placeholder or adds a link.
- Drag to reorder (replacing the up/down buttons), rename inside the editor, and a correct Pro limit message.
- Offline drafts: unsent rough notes and edits survive closing the app or a sign-out.
- AI text streams in for the summary.

### 2.3 Job match, Job Fit and Tailor
- **Real one-tap tailoring.** Make a copy of the résumé for this job, then have AI rewrite the summary and the relevant bullets around the job's keywords. Show a before/after diff and accept per item. Never add skills the user doesn't have. The fit and ATS deltas show live ("75% → 84%").
- A skill-gap card on Job Fit linking to learning (feeds Phase 4).
- Speed: fold career paths' 4 sequential requests into 1–2, and cache roles and skills.
- Move the job-rescore types into the shared contracts. Add an index on `user_jobs(user_id, created_at desc)`, and a foreign key from `role_skills` to `skills`.

### 2.4 Application tracker (new)
- Board and list views by stage: Saved → Applied → Assessment → Interviewing → Offer / Not selected / Withdrawn. Moving a card gives a haptic tick.
- Per application: notes, applied date, follow-up date, interview dates, the linked résumé version (frozen at apply time) and the job's fit.
- Push reminders for follow-ups and interviews (needs a dev build; see DECISIONS #1).
- Lists use FlashList, with search and filters by stage.

**Done when:** each feature runs on a real Android phone (₹10k class), has screenshots in light and dark mode, all states are covered, and tests and CI are green.

## Phase 3: mock interviews
- Questions built from the résumé and the job: HR, behavioural and role-specific.
- Answers by text, or by voice using on-device speech (free; audio never leaves the phone).
- Per-answer feedback: STAR structure, relevance, clarity, confidence, filler words, a sample answer and a score. Feedback text streams in.
- Free: a limited number of sessions per week. Pro: unlimited.
- The interview debrief adapts the prep plan.

## Phase 4: daily skill sprints and the dashboard
- Sprints of 5, 10 or 20 minutes (from onboarding): a lesson, a quiz and a task, targeted at gaps from career fit and Job Fit.
- Gentle streaks: one freeze per week, no guilt copy.
- Verified badges: learn → prove (a task or test) → badge on the résumé → better match.
- A real home dashboard with a "next best action" card.

## Phase 5: launch
- **Payments.** RevenueCat paywall: value first, a trial, restore purchases, failed-payment handling, no dark patterns.
- **Checks.** Security review (RLS, function auth, rate limits, secrets), performance (cold start under 2.5 s on a low-end Android), and accessibility (screen-reader labels, 44 pt targets, AA contrast, dynamic type).
- **Store and launch.** Store listings, screenshots and privacy labels. MSG91 SMS with DLT registration.

## Where I disagree or want a decision

1. ~~Hindi review~~ Resolved: English only for now.
2. ~~The model for every AI call~~ Resolved: the smaller model wherever evals show equal quality.
3. ~~Testing on real devices~~ Resolved: free EAS dev builds.
4. **Tailor overwrites the main résumé today.** I recommend making a per-job copy instead (planned in 2.3). Most users keep one general résumé and several tailored ones.
5. **Free-plan limits.** The current 3 job scans per day may be too generous for cost, or too tight to show value. Let's set them with data once analytics is live.
