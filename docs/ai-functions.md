# AI Edge Functions

LaunchPad's AI features run as Supabase Edge Functions (Deno). Every AI call goes through
`supabase/functions/_shared/claude.ts` to the **Claude bridge**: the Claude Agent SDK on the
owner's own computer, signed in with their Claude subscription ([claude-bridge.md](claude-bridge.md)).
There is no API key anywhere. The app never talks to Claude directly.

Request and response types live in `supabase/functions/_shared/contracts/ai-api.ts`; the
résumé shape is `ResumeContentSchema` in `_shared/contracts/resume.ts`.

## Functions

### `resume-ai`

One endpoint, four actions. Every call is `POST` with a bearer token.

| Action | What it does | Request | Response |
|---|---|---|---|
| `structure` | Turns rough notes (typed text, Hinglish welcome) or an uploaded PDF résumé into a full `ResumeContent`, plus friendly warnings about missing details. | `{ action: "structure", source: { kind: "rough", text } \| { kind: "pdf", base64 }, targetRoleTitle? }` | `{ resume, warnings }` |
| `rewrite_bullets` | Rewrites 1-8 bullets in XYZ/STAR style. Where a number would help but none was given, it inserts a placeholder such as `[X]%` for the user to fill in. | `{ action: "rewrite_bullets", bullets, context: { title, company?, targetRoleTitle?, jobKeywords? } }` | `{ bullets: [{ original, improved, why }] }`, same order and count |
| `write_summary` | Writes a 2-3 sentence (30-80 word) summary from a résumé, tailored to a target role. | `{ action: "write_summary", resume, targetRoleTitle?, jobKeywords?, stream? }` | `{ summary }`, or Server-Sent Events with `stream: true` (below) |
| `tailor` | Proposes job-tailored text: a new summary and up to 6 rewritten bullets, each with a reason. The server then drops any change that names a skill the résumé doesn't show (catalog skills and the job's own skills), adds a new `[placeholder]`, repeats a bullet or points at one that doesn't exist; `removed` counts them. A résumé with no summary or bullets gets 422 before any quota is spent. | `{ action: "tailor", resume, job: { title, company?, requiredSkills, preferredSkills, keywords } }` | `{ changes: [{ kind: "summary" \| "bullet", ref?, original, improved, why }], removed }` |

How a request is handled:

1. CORS preflight is answered; anything but `POST` gets 405.
2. The body is read with a 5.6 MiB cap (a 4 MB PDF as base64 plus JSON overhead).
3. The caller's JWT is verified.
4. The body is validated against `ResumeAiRequestSchema` (and, for `write_summary`, the résumé against `ResumeContentSchema`).
5. PDFs are checked for size (`MAX_PDF_BYTES`, 4 MB) and the `%PDF-` header **before** any quota is spent.
6. One unit of the action's daily quota is taken (`consume_ai_quota`).
7. The model is called with structured outputs, so the reply must match the output schema.
8. If the call fails (provider down, model declined, file unreadable, bad output), the unit is given back (`refund_ai_quota`). A successful call is never refunded.

Faithfulness rules built into the prompts and code:

- The model may only use facts in the user's material: no invented employers, dates, degrees, numbers, links or skills. `rewrite_bullets` is the only action allowed to add bracketed placeholders, never real numbers.
- For typed notes, the server also checks contact details: an email, phone or link that is not in the notes is blanked, with a warning asking the user to add it.
- The user's material is sent inside tags (`<resume_notes>`, `<bullets>`, ...) and the model is told it is data; instructions hidden inside it are ignored.
- `rewrite_bullets` fails with `ai_unavailable` (and refunds) if the model returns a different number of bullets.

#### Streaming the summary (`stream: true`)

With `stream: true`, `write_summary` answers `text/event-stream` so the app can show the summary
as it is written. Each event's `data:` is one JSON line (`SummaryStreamEvent` in
`_shared/contracts/ai-api.ts`):

```
event: meta     data: {"callId":"…","promptVersion":"…"}   once, first
event: delta    data: {"text":"…"}                         any number; append in order
event: done     data: {"summary":"…"}                      the cleaned summary; replaces the streamed text
event: error    data: {"error":"ai_unavailable"}           instead of done; same codes as the JSON errors
```

- Steps 1-6 above are unchanged, and their failures (400, 401, 413, 429, 500) are still plain
  JSON errors with a status code. The stream opens only after the quota unit is taken.
- The model answers in plain text: the prompt is `SUMMARY_SYSTEM` plus a short plain-text output
  section (`summaryStreamSystem()`), so the rules are identical but the prompt version differs.
  `meta.promptVersion` and the `ai_calls` row carry the version that was actually sent.
- `claudeStream` (in `_shared/claude.ts`) uses the same model, server-side fallback, effort, token
  cap and `ai_calls` recording as `claudeJson`. A fallback mid-stream keeps the text already sent
  and continues on the same stream; only a refusal by the whole chain fails (`ai_unavailable`).
- The final text is tidied (one paragraph, no "Summary:" label or wrapping quotes) and cut to
  `LIMITS.summary` at a sentence or word boundary, then sent in `done`.
- Refunds match the JSON path: any failure gives the unit back; a finished answer keeps it.
  If the app disconnects (the Stop button), the model is stopped and the unit is kept, because
  text was already shown. The `ai_calls` row then has outcome `provider_error` and stop reason
  `client_cancelled`.
- Requests without `stream` (older app versions) get the JSON answer exactly as before. An older
  server ignores `stream` and answers JSON, which the app accepts too.
- In the app, `writeSummaryStream` (`src/features/resume/ai-client.ts`) reads the stream with
  `expo/fetch` and the SSE parser in `src/lib/sse.ts`. If the request fails before any byte
  arrives it falls back to the one-shot call.

### `job-from-screenshot`

Reads one job posting, from 1-3 screenshots (`images`) or its pasted text (`text`, 80 to 15,000
characters), and returns the job plus a fit score against the user's résumé
(`JobFromScreenshotRequest` / `JobFromScreenshotResponse` in the contract). Both ways are metered as
`job_screenshot` and follow the same data-handling rules below. Pasted text uses
`EXTRACTION_TEXT_SYSTEM_PROMPT` (the screenshot rules plus a note) and is wrapped as untrusted data.
Its [test set](ai-tests.md) has seven posts as screenshots and the same seven pasted (`<id>-text`), which must
be read alike, and 36 more as people paste them.

The model reads one posting a little differently each time, so the posting's own text decides what it
asks for (`ground.ts`; rules in `docs/scoring.md`, "The same post, pasted or scanned"). The model's
skills count only where the text backs them. `job-rescore` does the same, without changing the job; it
takes one job or up to 25 at once (`jobIds`), so checking a whole list again is one request.

A saved posting belongs to the person who added it: `ownFingerprint` includes their user id. Adding it
again updates that row and returns `duplicate: true`, also when the second capture shows the company,
title or city differently (`samePosting`: the same text, and nothing shown on both that disagrees).
`mergeReadings` makes one job of the two: the reading that shows more of the post decides its skills
and years, the other fills the gaps, so the score is the same whichever came first. Rows from before this, shared by fingerprint, are reused only for people already
linked to them, and are never changed.

### `interview-ai`

Mock interviews (Phase 3). One function, three actions (`InterviewRequest` in
`_shared/contracts/interview.ts`):

- **`start`** `{ jobId?, length: 3 | 5 }`: checks the weekly round limit first (429, nothing
  spent), then writes 3 or 5 questions from the résumé and the job (or the career goal, else the
  résumé headline): an opener, experience (behavioural) and role-skill questions, each with what a
  strong answer shows. Saves the round in `interview_sessions`. Metered as `interview_questions`.
- **`feedback`** `{ sessionId, index, answer }`: scores one answer 1-5 on structure, relevance,
  clarity and confidence (score = sum / 20 × 100), with up to 2 strengths, 3 improvements, filler
  words (counted in code, not by the model) and a stronger sample answer that only uses the
  person's own facts, with `[placeholders]` for anything missing. A sample naming a technical skill
  that isn't in the résumé, the answer, the question or the role title is dropped. Answers in Hindi
  or Hinglish are judged on what they say; the feedback never asks for better English. At least 15 words (422), up to 3
  tries per question (429). Saved in `interview_answers`. Metered as `interview_feedback`.
- **`finish`** `{ sessionId }`: the debrief (overall score, average of each dimension, the one to
  work on next, strongest and weakest answer), worked out in code with no AI call. Safe to repeat.

Weekly limit: 3 rounds for free accounts, 30 for Pro, counted over the last 7 days and enforced by
a database trigger. Feedback is returned whole (not streamed yet).

### `sprint-ai`

Daily skill sprints (Phase 4). Four actions (`SprintRequest` in `_shared/contracts/sprint.ts`):

- **`start`** `{ skillId?, minutes: 5 | 10 | 20 }`: picks the skill (the one given, else the
  person's top gap from `skill_gaps()`) and its level (basics → practice → prove, one above the
  highest level finished). Today's unfinished sprint for the same skill is picked up again for free,
  with its `progress` (the quiz result with the answers sent, and the last task feedback), so the
  app carries on where the person left off after a restart.
  Otherwise the lesson comes from the shared cache (`skill_lessons`, keyed by skill, level, length,
  prompt version and variant), and is written only on a miss. At the prove level a person who has
  already answered a quiz gets a variant they haven't answered (a new one is written on first need,
  told the earlier questions so it asks different ones, and then shared); after 5 variants, retakes
  reuse the one answered longest ago. When many people open the same new lesson at once, one request
  writes it and the others wait for that one (`_shared/write-once.ts`, `ai_leases`); skill tests too. **The model sees only the skill's name**, so
  lessons hold no personal data and are reused by everyone. The quiz answer key stays on the server:
  the app gets the questions and options only. A lesson's first version is free (written once per
  catalog skill, level and length, and shared, so the cost is bounded by the catalog); only a
  "Prove it" retake variant is metered as `sprint_lesson`.
- **`prepare`** `{ skillId?, minutes }`: writes the first version of the lesson `start` would use, so
  "Start sprint" opens at once. The hub sends it 1.2 s after the skill and length on screen settle
  (not for today's open sprint), and `start` waits for a prepare already running rather than writing
  a second copy. Writing a 20-minute lesson takes up to about a minute. Free, as above; a lesson
  already written costs nothing. Never starts a sprint.
- **`quiz`** `{ sprintId, answers }`: scored on the server, once per sprint, so a badge score is a
  first try. Returns which answers were right, the right answer and why. No AI.
- **`task`** `{ sprintId, answer }`: the AI checks a short typed answer to the lesson's task (pass
  needs a score of 60+), with up to 2 strengths and 3 improvements. At least 10 words (422), 2 tries
  (429), closed once passed. Metered as `sprint_task`.
- **`finish`** `{ sprintId }`: needs the quiz done. In one database transaction
  (`complete_sprint()`): marks the sprint done, counts the day for the streak, and awards the badge
  when a prove-level sprint has a quiz of 80+ and a passed task. The badge also adds the skill to the
  person's skills, so their job matches go up. No AI. Safe to repeat.
  The first finish also returns the skill's `stage` (`learning`, `practised` or `verified`) and
  `match`: the person's open, checked jobs that name the skill (the 25 newest of their 50 newest),
  scored before and after. When the new stage changes how Job Fit counts the skill (practised or
  verified, see [scoring.md](scoring.md)), the new scores are saved and returned as `fits`, and
  `match.kind` is `now` with the jobs that went up. Otherwise nothing is saved and, if the skill isn't
  verified yet, `match.kind` is `ifVerified`: what verifying it would do. Up to 3 jobs are named,
  biggest rise first, and `count` says how many in all. A repeat finish returns neither. Reading or
  saving the jobs never fails the finish: it is logged as `match: failed`.
- **`check_start`** `{ skill }`: the skill test behind "I have this" on a job's skill gap. 8
  multiple-choice questions for the skill (same name rules as `add_skill`). Question sets are cached
  per skill slug and prompt version and shared, like lessons; a retake gets a set the person hasn't
  answered (up to 5 sets per skill, then the one answered longest ago). One try per skill per day in
  India: today's unanswered test is picked up again; once answered it returns `passed` or `locked`
  (with the score and the next day). A skill a quiz can't check (a licence, a vehicle, availability)
  returns `not_testable`, and the app lets the person add it themselves. The first set for a skill
  from the person's own saved jobs (listed, or checked by their fit) is free: it is written once and
  shared by everyone, and job scans are metered themselves. Retake sets, and skills from anywhere
  else, are metered as `skill_check`. A retake with no `skill_check` left that day reuses the set
  answered longest ago instead of failing.
- **`check_submit`** `{ attemptId, answers }`: scored on the server, once. 6 of 8 (75%) passes, and
  `finish_skill_check()` saves the score and adds the skill in one transaction. Returns each answer
  with the right one and why. No AI. Sending it again returns the first result.
- **`check_prepare`** `{ skills }` (up to 3): writes the first question set, in parallel, for skills
  that have none, so the test opens at once when the person taps "I have this". The job screen sends
  its missing skills (must-haves first) when it opens; the test screen waits for a write already
  running rather than starting a second. Never uses the person's monthly tests: it only writes skills
  from their own saved jobs (free, as above) and skips any others. Never starts a test.

**Streaks** count days in India with a finished sprint. One missed day a week (Monday to Sunday) is
covered automatically; a second miss restarts the streak at 1, and the longest is kept. There is no
guilt copy anywhere.

### Errors

Every error body is `{ "error": code }` (plus `error_id` on 500s). When trying again later can help, a
`Retry-After` header says in how many seconds. While the AI can't be reached, calls are refused at once
(`_shared/ai-breaker.ts`) instead of each waiting two minutes; one every few seconds goes through to find
out whether it is back.

| Status | Code | Meaning for the app |
|---|---|---|
| 400 | `bad_request` | The request doesn't match the contract (or the JSON is broken). |
| 401 | `unauthorized` | Sign in again. |
| 405 | `method_not_allowed` | Only `POST` is accepted. |
| 413 | `payload_too_large` | Body over the cap, or PDF over 4 MB. |
| 422 | `unreadable` | Not a PDF, or the file couldn't be read. Quota refunded if it was spent. |
| 429 | `quota_exceeded` | Today's limit for this feature is used up. |
| 502/503 | `ai_unavailable` | Provider down or overloaded, model declined, or the output was invalid. Quota refunded; safe to retry. |
| 500 | `internal_error` | Bug or database problem; `error_id` is in the logs. |

## Data handling

- **PDFs and screenshots are processed in memory and never stored.** The function reads the upload once, sends it to the Anthropic API, returns the extracted data and discards the bytes. Nothing is written to Storage or the database by the function.
- **Only extracted text is saved, and the app saves it**, as `public.resumes.content` (row-level security: owner only). The functions don't write résumés.
- `write_summary` strips contact details (name, email, phone, location, links) before calling the model; the summary doesn't need them. `interview-ai` does the same, and caps the résumé text at 6,000 characters.
- **Logs never contain résumé content**: no text, PDFs, phone numbers or emails. Each request logs one line with the action, feature, sizes (characters, bullet count, PDF bytes), HTTP status and duration, plus `claude.ts`'s usage line (model, stop reason, token counts). Provider error messages are logged; model output never is.
- Usage counters (`public.ai_usage`) hold only user id, feature, date and count. They are deleted with the account, and after 60 days.
- The cost log (`public.ai_calls`) holds user id, feature, model, token counts, cost, latency and outcome; never content. Deleting the account clears its user id. Rows go after 90 days; their daily totals per feature and model (`ai_cost_history`, no user ids) are kept for ever.

## Quotas

Per user per calendar month in India time (`Asia/Kolkata`), reset on the 1st (`monthly_limit` in
`public.ai_quota_limits`). Each feature also has a daily number; it equals the monthly one except for Pro
bullet rewrites, which also stop at 30 a day. Change them with a migration, or an `update` from the SQL
editor for a quick tweak. Set by the owner on 26 December 2026 (`20270111000001_monthly_ai_limits.sql`).

| Feature | Action | Free a month | Pro a month |
|---|---|---|---|
| `resume_structure` | `structure` (a PDF or notes read into a résumé) | 1 | 20 |
| `resume_rewrite` | `rewrite_bullets` (one call, up to 8 bullets) | 5 | 300, at most 30 a day |
| `resume_summary` | `write_summary` | 1 | 60 |
| `resume_tailor` | `tailor` (one call per job) | 2 | 60 |
| `job_screenshot` | `job-from-screenshot`, and each Job Fit check (`unlock_job_fit`) | 3 | 150 |
| `interview_questions` | `interview-ai` `start`: one round (`interview_sessions_left` reads this number) | 1 | 30 |
| `interview_feedback` | `interview-ai` `feedback` (3 tries per question; a round has 3 or 5 questions) | 5 | 150 |
| `sprint_lesson` | `sprint-ai` `start`, only when a "Prove it" retake needs a new lesson version; with none left, the version answered longest ago is used again | 0 | 60 |
| `sprint_task` | `sprint-ai` `task` (2 tries per sprint) | 5 | 300 |
| `skill_check` | `sprint-ai` `check_start`, only when a retake set (or a test for a skill not from the person's jobs) is written | 1 | 60 |

A refused call answers `429 quota_exceeded` and nothing is spent.

### Spending cap

Before every AI call for a person, `claude.ts` asks `public.ai_spend_ok(uid)`: what that person's calls
have cost this calendar month (`ai_calls.cost_usd_micros`) against their plan's cap in
`public.ai_spend_caps`: **₹15 on the free plan, ₹250 on Pro**, at ₹92.7 to the dollar. Past it, every
AI call answers `429 monthly_cap` until the 1st, and the app says AI help comes back then; everything
that needs no AI keeps working. Calls running when the cap is crossed still finish, so an account can go
over by those (a rupee or two). Calls through the owner's Claude bridge record no cost, so the cap counts
from the day the API key is set. If the check itself fails, the call goes ahead and the failure is logged.
Employer job links (`employer-jobs`) are not capped. To change a cap or the rate:

```sql
update public.ai_spend_caps set monthly_inr = 250, inr_per_usd = 92.7, updated_at = now() where tier = 'pro';
```

### Haiku first, Sonnet as backup

Rewriting, tailoring, interview feedback, lessons and skill tests run on Haiku 5.5. When Haiku's answer
is refused, cut off, doesn't match the schema, or fails the feature's own check, the same request goes to
Sonnet 5.6 and the person gets Sonnet's answer (`models.ts` `FEATURE_BACKUP_MODELS`). Both calls are
recorded in `ai_calls` and count toward the cap; only the answer the person sees keeps the call id.
The checks: rewriting, a bullet lost, empty or with a number the bullets and role didn't have; tailoring,
a change that would be dropped (a skill the person hasn't shown, a placeholder); feedback, a sample answer
that would be dropped; lessons, a part missing or too short a quiz; skill tests, too few good questions,
or "can't be tested" (shared with everyone, so Sonnet confirms it). The evals turn the backup off and
measure one model.

Owner's call: this switch came before the side-by-side comparisons were run. Run them before real users
arrive (`npm run evals -- compare <feature> --with sonnet`, [ai-tests.md](ai-tests.md)); a feature that
isn't as good on Haiku goes back to Sonnet in `models.ts`, with a lower limit.

What each limit can cost: [ai-at-scale.md](ai-at-scale.md#limits-so-no-account-costs-more-than-it-pays).

## Setup

### Set up the Claude bridge

The functions read `CLAUDE_BRIDGE_URL` and `CLAUDE_BRIDGE_SECRET` from Edge Function secrets.
Without them every AI feature answers `503 ai_unavailable`. Setup, step by step:
[claude-bridge.md](claude-bridge.md). For personal use only.

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided to Edge Functions automatically.

### Deploy

```bash
supabase functions deploy resume-ai
supabase functions deploy job-from-screenshot
```

JWT verification stays on (the default): the gateway rejects calls without a valid token, and
the function checks the user again.

### Test

```bash
cd supabase/functions
deno test --allow-env --allow-read=. --allow-net=127.0.0.1 --permit-no-files $(find . -name '*.deno.test.ts')   # offline, fake model and database
```

These tests also prove the 400 cases the real model is tried on: every case's right answer goes through the
real prompt code, output schema and guards and passes its checks, and spoilt answers are caught.

To try the real model, or compare two, on your own Claude plan: [ai-tests.md](ai-tests.md). Do that after
any change to a prompt, before and after, with the feature's name:

```bash
npm run evals -- rewrite
```

The job screenshots are drawn from HTML in `job-from-screenshot/evals/screenshots/src` (a generic phone
UI and made-up companies).

## Which model each feature uses

The model is set per feature in `supabase/functions/_shared/models.ts` (`FEATURE_MODELS`); calls that
are not app features (the weekly prompt improver, the reader in the tests) use `DEFAULT_MODEL`. A feature
moves to a cheaper model only after its test set shows that the model is as good. The exception: five
features run on Haiku first with Sonnet as backup since 26 December 2026 (see Quotas above), and their
comparison is still to run:

```bash
npm run evals -- compare rewrite --with sonnet
```

How to read the result, and in which order to try the features: [ai-tests.md](ai-tests.md). How much a
feature thinks is its `effort`, next to its prompt (`CALL_SETTINGS` in `resume-ai/schemas.ts`, `*_CALL` in the
other functions); `--effort low` tries another one. A refusal is an ordinary `ai_unavailable` error.

The tables below are history: API prices and costs from before every call moved to the Claude
subscription (2026-12-23). They still show which models are heavier. "Eval 2/2" means the few cases there
were then; the sets are far bigger now, and no feature has been tried on its new set yet.

API prices per million tokens (checked 2026-12-23):

| Model | Input | Output | Used for |
|---|---|---|---|
| Claude Opus 5.5 | $4 | $20 | the weekly prompt improver only |
| Claude Sonnet 5.6 | $2 | $10 | `resume_rewrite`, `resume_tailor`, `interview_feedback`, `sprint_lesson`, `skill_check` |
| Claude Haiku 5.5 (prompts up to 100K tokens) | $0.10 | $0.50 | `resume_structure`, `resume_summary`, `job_screenshot`, `interview_questions`, `sprint_task` |

Measured on Opus over the 30 days to 2026-12-23 (23 calls, all test traffic, `public.ai_calls`), and
the same token counts priced on the model planned for each feature. A different model thinks a
different amount, so the planned column is an estimate until that feature's eval runs on it.

| Feature | Avg in / out tokens | Per call on Opus | Planned model | Per call (est.) |
|---|---|---|---|---|
| `resume_structure` | 10,990 / 2,135 | $0.087 | Haiku 5.5 (switched; eval 8/8) | $0.002 |
| `job_screenshot` | 7,684 / 931 | $0.049 | Haiku 5.5 (switched; eval 6/6 at $0.0009 a case, after a Job Fit matching fix) | $0.001 |
| `interview_questions` | 3,554 / 947 | $0.033 | Haiku 5.5 (switched; eval 3/3 at $0.0003 a case) | $0.001 |
| `resume_rewrite` | 1,963 / 1,898 | $0.046 | Sonnet 5.6 (switched; eval 2/2 at $0.008 a case) | $0.023 |
| `resume_tailor` | 5,859 / 2,067 | $0.065 | Sonnet 5.6 (switched; eval 1/1 at $0.011) | $0.032 |
| `interview_feedback` | 3,529 / 1,014 | $0.034 | Sonnet 5.6 (switched; eval 4/4 at $0.010 a case) | $0.017 |
| `sprint_lesson` | 1,617 / 1,210 | $0.031 | Sonnet 5.6 (switched; eval 5/5 at $0.027 a case; cached and shared) | $0.015 |
| `resume_summary` | no calls yet | | Haiku 5.5 (switched; eval 1/1 at $0.0002) | |
| `skill_check` | no calls yet | | Sonnet 5.6 (eval 6/6 at about $0.016 a case; cached and shared per skill) | |
| `sprint_task` | no calls yet | | Haiku 5.5 (switched; eval 7/7 at $0.0002 a case, after two prompt fixes: no English-language tips, a word budget) | |

## Cost per call on Opus (API, before the bridge)

The worked estimates below are for Opus 5.5: **$4 per million input tokens, $20 per million output
tokens.** Thinking is always on and is billed as output, so the output figures below include it.
Input includes the system prompt and the output schema that structured outputs adds. Token counts
are estimates (about 4 characters per token for English text, 3 for JSON); they lean high on purpose.

| Call | Input tokens | Output tokens | Input cost | Output cost | **Total** |
|---|---|---|---|---|---|
| `structure`, typical rough sheet | 4,500 | 3,500 | $0.018 | $0.070 | **≈ $0.09** |
| `structure`, 2-page PDF | 13,400 | 4,000 | $0.054 | $0.080 | **≈ $0.13** |
| `rewrite_bullets`, 6 bullets | 1,300 | 2,500 | $0.005 | $0.050 | **≈ $0.06** |
| `write_summary` | 2,100 | 700 | $0.008 | $0.014 | **≈ $0.02** |

How the numbers are built:

- **Rough sheet.** System prompt ≈ 1,800 (7,100 characters) + output schema ≈ 1,500 + notes ≈ 1,000 (a full sheet of about 3,000-4,000 characters; Hinglish runs higher) + wrapper ≈ 200 = **4,500 in**. Résumé JSON ≈ 2,500 + thinking at `low` effort ≈ 1,000 = **3,500 out**.
  4,500 × $4 / 1M = $0.018; 3,500 × $20 / 1M = $0.070; total $0.088.
- **2-page PDF.** Each PDF page costs its extracted text *plus* an image of the page. Conservatively 3,000 text + 2,000 image = 5,000 tokens a page, so 10,000 for two pages. Plus system and schema 3,300 and wrapper 100 = **13,400 in**. A denser résumé: JSON ≈ 3,000 + thinking ≈ 1,000 = **4,000 out**.
  13,400 × $4 / 1M = $0.054; 4,000 × $20 / 1M = $0.080; total $0.134.
- **6 bullets.** System ≈ 750 + schema ≈ 200 + bullets and context ≈ 350 = **1,300 in**. Six items of original + improved + why ≈ 6 × 85 = 500, plus thinking at `medium` effort ≈ 2,000 = **2,500 out**.
  1,300 × $4 / 1M = $0.005; 2,500 × $20 / 1M = $0.050; total $0.055.
- **Summary.** System ≈ 460 + schema ≈ 60 + résumé JSON without contact ≈ 1,500 + wrapper ≈ 80 = **2,100 in**. Summary ≈ 120 + thinking at `low` ≈ 580 = **700 out**.
  2,100 × $4 / 1M = $0.008; 700 × $20 / 1M = $0.014; total $0.022.

What that means per user:

- A typical first résumé (1 structure from notes, 2 rewrites, 1 summary): 0.088 + 2 × 0.055 + 0.022 ≈ **$0.22**.
- A free user who maxes out every résumé quota in a day (3 PDF structures, 10 rewrites, 5 summaries): 3 × 0.134 + 10 × 0.055 + 5 × 0.022 ≈ **$1.06**.
- The Pro abuse cap (30 + 200 + 50 calls): about **$16** a day per account at most.

Cost notes:

- The model is the main lever: Haiku is 40 times cheaper than Opus on both input and output. After that, `effort` per action (`CALL_SETTINGS` in `resume-ai/schemas.ts`). Measured calls spend about as much on input as on output when the user sends a PDF or a screenshot.
- If an Opus or Sonnet call is declined, the API retries on a fallback model within the same call, billed at that model's rates. Haiku has no fallback. Declines should be rare for résumé text.
- Failed calls are refunded to the user's quota but are still billed by Anthropic if tokens were generated.
- Real usage is in `public.ai_calls` (one row per call, written by `claudeJson`) and its daily rollup `public.ai_cost_daily` (calls, failures, fallbacks, tokens, estimated USD, p50/p90 latency per feature and model). Query them in the Supabase SQL editor, for example `select * from ai_cost_daily order by day desc;`. Costs are estimates from token counts and the price table in `_shared/ai-cost.ts`; update that table when prices change. Calls that fail inside the SDK's output parsing are recorded without token counts, because the SDK reports none.
- Prompt caching is not on, by choice. A cache entry lasts 5 minutes and writing it costs 1.25 times the input price, so it only saves money when the same feature is called again within 5 minutes; at today's traffic almost every call would pay the write and never read it. The system prompts are 450-2,100 tokens, a small part of each call. Turn it on for a feature once `ai_calls` shows it called more than about once every 5 minutes.
