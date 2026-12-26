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

### 2.3 Job match, Job Fit and Tailor ✅ Done (2026-12-22; owner applies the migration and redeploys Edge Functions)
- **Real one-tap tailoring.** ✅ Built: one AI call proposes a tailored summary and up to 6 bullets; the server drops any change that names a skill the résumé doesn't show. Saved as a per-job copy. Make a copy of the résumé for this job, then have AI rewrite the summary and the relevant bullets around the job's keywords. Show a before/after diff and accept per item. Never add skills the user doesn't have. The fit and ATS deltas show live ("75% → 84%").
- A skill-gap card on Job Fit linking to learning (feeds Phase 4). ✅ Built: "I have this" opens a short skill test (8 questions, 6 right adds the skill and re-checks fit; one try a day, new questions next time); "Learn" opens free lessons.
- Speed: fold career paths' 4 sequential requests into 1–2, and cache roles and skills. ✅ One parallel round trip; skill names come with the roles and are cached.
- Move the job-rescore types into the shared contracts. Add an index on `user_jobs(user_id, created_at desc)`, and a foreign key from `role_skills` to `skills`. ✅

### 2.4 Application tracker ✅ Done (2026-12-22; owner applies the migration, then tests on a phone)
- Board and list views by stage: Saved → Applied → Assessment → Interviewing → Offer / Not selected / Withdrawn. Moving a card gives a haptic tick. ✅ Cards move with the arrows button or a long press (a stage menu), which also works with a screen reader; drag-and-drop between columns can come later.
- Per application: notes, applied date, follow-up date, interview dates, the linked résumé version (frozen at apply time) and the job's fit. ✅ Marking Applied links the job's tailored copy (else the main résumé) and the database freezes a copy; "View as sent" shows it.
- Push reminders for follow-ups and interviews. ✅ Local notifications scheduled on the phone (evening before and an hour before an interview; at the follow-up time). They work in Expo Go and dev builds, need no push server, and are skipped on web.
- Last day to apply. ✅ Read from the post, shown on saved jobs, with a reminder the morning before.
- Lists use FlashList, with search and filters by stage. ✅ Screenshots: `docs/screenshots/tracker-*.png`, `application-light.png`, `interview-date-dark.png`.

**Done when:** each feature runs on a real Android phone (₹10k class), has screenshots in light and dark mode, all states are covered, and tests and CI are green.

## Phase 3: mock interviews
- Questions built from the résumé and the job: HR, behavioural and role-specific. ✅ `interview-ai` `start`: 3 (quick) or 5 (full) questions for a saved job, the career goal, or the résumé.
- Answers by text, or by voice using on-device speech (free; audio never leaves the phone). ✅ Text, with live word count and the answer kept on the phone until it's sent. ⏳ Voice needs a development build (speech recognition isn't in Expo Go).
- Per-answer feedback: STAR structure, relevance, clarity, confidence, filler words, a sample answer and a score. ✅ Up to 3 tries per question. ⏳ Feedback arrives whole; streaming comes later.
- Free: a limited number of sessions per week. Pro: unlimited. ✅ 3 rounds a week free; Pro has a high cap (30) to stop abuse.
- The interview debrief adapts the prep plan. ✅ Debrief with overall score, the four dimensions, one thing to work on, and each answer to review. ✅ The debrief suggests a sprint: a skill the job asks for that the person lacks, or their top gap for a career-goal round.
- ✅ An Interview tab, a Home card, and "Practise an interview for this job" on every open application. Screenshots: `docs/screenshots/interview/`.
- ✅ Evals for the question and feedback prompts (`interview-ai/evals/`), also used by the weekly prompt improver.

## Phase 4: daily skill sprints and the dashboard
- Sprints of 5, 10 or 20 minutes (from onboarding): a lesson, a quiz and a task, targeted at gaps from career fit and Job Fit. ✅ Server: `sprint-ai` and `skill_gaps()` (open applications' missing skills, an interview coming up counts more, plus the career goal's skills). Lessons are cached and shared, so most sprints cost no AI call. ✅ App: Skill sprints hub (suggested skills with the reason, any skill by search, 5/10/20 min from onboarding), and the sprint itself (lesson, quiz with the right answers and why, task with feedback and a second try, finish). Picks up where it was left after a restart, half-typed task answer included.
- Gentle streaks: one freeze per week, no guilt copy. ✅ Database: `record_sprint_day()`, `my_streak()`. ✅ App: streak card on Home, in the hub and on the Career tab; the weekly freeze is explained, never a guilt line.
- Verified badges: learn → prove (a task or test) → badge on the résumé → better match. ✅ Badge for passing the prove level (quiz 80+ and the task); it adds the skill to the profile. ✅ Badges on Home, in the hub and on the Career tab; in the résumé editor a verified skill has a ribbon, and badges not on the résumé are offered as one-tap adds. ⏳ A badge mark in the exported PDF (left out for now: ATS parsers read it as text).
- A real home dashboard with a "next best action" card. ✅ Home hub (Phase 2). ✅ "Your next step" card on Home: a résumé first, then an interview in the next 3 days, a saved job closing within 2 days, a due follow-up (with Done / In a week), today's sprint, a first job, else done for today.
- ✅ Evals for the lesson and task prompts (`sprint-ai/evals/`), also used by the weekly prompt improver.
- ✅ A "Prove it" retake gets a quiz the person hasn't answered (up to 5 versions per skill and length, shared between people).

## Phase 5: launch
- **Payments.** Razorpay on the website and, next to Google Play billing, in the Android app; Apple In-App Purchase on iPhone (`docs/go-live.md`, step 22). Paywall: value first, a trial, restore purchases, failed-payment handling, no dark patterns.
- **Checks.** Security review (RLS, function auth, rate limits, secrets), performance (cold start under 2.5 s on a low-end Android), and accessibility (screen-reader labels, 44 pt targets, AA contrast, dynamic type).
- **Store and launch.** Store listings, screenshots and privacy labels. MSG91 SMS with DLT registration. The full order of steps: `docs/go-live.md`.

## Phase 6: employers (after Phases 3 and 4, about year 2)

**Started early (2026-12-24), the posting half only:** employers verify their company and post jobs by link on naukriswitch.com/employer; candidates see them on the Jobs page with their Job Fit and apply on the employer's own site (`docs/employer-portal.md`). Employers see nothing about candidates. Everything below, sharing results with employers, is still to come.
Employers post jobs in LaunchPad. When a candidate applies, the employer sees the candidate's verified results, but only the ones the candidate chose to share.

**Start only when** there are enough active candidates in a few launch cities or colleges for employers to get good applicants. Begin with startups and small companies hiring freshers and interns. Large companies come through college placement cells, so college partnerships come first.

**Candidate side (phone app)**
- Before **Apply**, one screen shows exactly what this employer will see:
  - **Always shared:** the résumé and the Job Fit score for that job, with its reasons (matched skills, gaps).
  - **Optional, off by default:** the mock-interview score and the top career paths from the quiz.
- **Practice stays private.** Mock interviews are never shared automatically. To share an interview result, the candidate takes a separate "interview for this job" round, and only that round's result is shared; practice rounds are never shared. (Decision 6.)
- The quiz is shown as career interests ("Top paths: Data analyst, Product"), never as a score. It measures interests, not ability. Phase 4 skill tests and badges can be shared as real scores.
- Results are **frozen when the candidate applies**. The employer sees what the candidate agreed to share, with the date and scoring version. The candidate can choose to send an update.
- Withdrawing an application removes the employer's access at once. The candidate sees who viewed their application and when.
- Under-18s can't share with employers until verifiable parental consent exists (the app is 18+ today).

**Employer side (web dashboard, not the phone app)**
- Company account with team members, job posting, an applicant list with the shared results, and statuses (shortlisted, interview, hired, rejected).
- No photo, gender, age, caste, religion or home address is shown, to avoid biased filtering.
- No editing or bulk download. Employer terms forbid re-sharing the data or using it for anything else, and every view is logged.
- Shared data is deleted 6 months after the job closes. (Decision 7; a lawyer confirms before launch.)

**Data model (outline)**
- Builds on what already exists behind the `employer_portal` flag (off): `organizations` with members, work-email verification for employers, jobs with source `employer_posted` (new employer jobs need manual review), and candidate opt-ins in the consents table.
- `applications`: candidate, job, status, the consent record (what was shared, consent wording version, time) and `withdrawn_at`.
- `application_snapshots`: the frozen results the candidate agreed to share.
- `employer_access_log`: who viewed which application and when.
- RLS: an employer member reads only applications to their own company's jobs, and only the items consented to. Every score is computed on the server and can't be changed by the candidate or the employer.

**Revenue** (decision 8; all prices plus GST): free basic job posts; a promoted post with an AI shortlist at ₹1,999 per job, promoted for 30 days; a campus-hiring pack at ₹49,999 per campus (yearly); and a fee per successful hire of ₹25,000 (full-time) or ₹9,999 (intern).

**Done when:** an employer can post a job, receive applications with exactly the consented results, and move candidates through statuses; withdrawal and deletion remove access; RLS tests prove one employer can't see another's applicants; a lawyer has reviewed the consent wording and employer terms.

## Where I disagree or want a decision

1. ~~Hindi review~~ Resolved: English only for now.
2. ~~The model for every AI call~~ Resolved: the smaller model wherever evals show equal quality. Each feature's model is set in `_shared/models.ts`. On 2026-12-23, after the few evals there were had passed, `resume_structure`, `resume_summary`, `job_screenshot`, `interview_questions` and `sprint_task` moved to Haiku 5.5, and `resume_rewrite`, `resume_tailor`, `interview_feedback` and `sprint_lesson` to Sonnet 5.6. Only the weekly prompt improver stays on Opus (details in `docs/ai-functions.md`). From now on a switch needs the feature's full test set: `docs/ai-tests.md`.
3. ~~Testing on real devices~~ Resolved: free EAS dev builds.
4. ~~Tailor overwrites the main résumé~~ Resolved: tailoring saves a per-job copy (built in 2.3). The main résumé is never changed, and Re-check fit scores the job against its copy.
5. **Free-plan limits.** The current 3 job scans per day may be too generous for cost, or too tight to show value. Let's set them with data once analytics is live.
6. ~~Phase 6: how interview results are shared~~ Resolved: a separate interview round for that job. It is fairer to compare and keeps practice private.
7. ~~Phase 6: how long employers keep shared data~~ Resolved: 6 months after the job closes, to be confirmed by a lawyer.
8. ~~Phase 6: employer prices~~ Resolved: all prices plus GST. Promoted post ₹1,999 per job for 30 days, campus pack ₹49,999 per campus (yearly), ₹25,000 per full-time hire and ₹9,999 per intern hire.
