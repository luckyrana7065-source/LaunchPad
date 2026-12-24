# AI feedback loop

LaunchPad's AI gets better from what people tell us about its suggestions. People rate
suggestions in the app. Once a week a job finds the weakest AI feature, drafts better
instructions for it, and tests them against our checks. **Nothing reaches users until the owner
approves a pull request.**

```
app: 👍 / 👎 / used / dismissed ──► submit_ai_feedback() ──► ai_feedback (+ optional example)
                                                               │
ai_calls (call_id, prompt_version) ◄── every AI answer ────────┘ joined by call_id
       │
       ▼
ai_quality_weekly / ai_feedback_reasons (views, service role only)
       │
       ▼
weekly improver (GitHub Actions) ──► draft new prompt ──► run evals (old vs new)
       │                                                     │
       └──── pull request with the numbers and the diff ◄────┘ only if no worse
                         │
                         ▼
               owner reviews and merges ──► redeploy Edge Functions
```

## 1. Every answer can be rated

- Each AI answer comes with `meta: { callId, promptVersion }`
  (`supabase/functions/_shared/contracts/ai-feedback.ts`).
- `callId` is a fresh UUID, stored in `ai_calls.call_id` with the usage row.
- `promptVersion` is a short hash of the system prompt. Changing a single word gives a new version,
  so results always point at the exact instructions that produced them.
- Failed calls return no `meta`, so they can't be rated.

## 2. What people send

`public.submit_ai_feedback(call_id, feature, verdict, item_index, reason, example)`

| Field | Values |
|---|---|
| verdict | `thumbs_up`, `thumbs_down` (said by the person), `accepted`, `rejected` (what they did with it) |
| item_index | which bullet, for answers that come as a list |
| reason | only with 👎: `made_up`, `inaccurate`, `too_generic`, `wrong_tone`, `too_long`, `missed_details`, `other` |
| example | only with 👎 **and only when the person ticks "share this example"**: their text and the suggestion, up to 8,000 characters each |

Rules the database enforces:

- People can only rate their own, real calls; the call must match the feature.
- At most 300 ratings a day per person.
- No one can read the tables from the app.

Implicit signals (`accepted` and `rejected`) are sent only while usage stats are on. Thumbs are
always sent, because the person chose to send them.

### Where people rate (`src/features/ai-feedback/`)

| Place | Rated as | Implicit signals | Example shared on 👎 (if ticked) |
|---|---|---|---|
| Bullet suggestions (Improve) | `resume_rewrite` | Use this → `accepted` (per bullet); Keep mine or Close → `rejected` | the bullets before and after |
| Suggested summary | `resume_summary` | Use this → `accepted`; Keep mine → `rejected` | the résumé without contact details, and the summary |
| Tailor for this job | `resume_tailor` | Saved with the change → `accepted`; unticked → `rejected` (per change) | the résumé without contact details, the job, and the changes |
| "Your résumé is ready" | `resume_structure` | none | the rough notes (a PDF is never shared) and the résumé without contact details |
| Job just scanned | `job_screenshot` | none | the job details we read (screenshots are never kept) |

`FeedbackBar` shows "Was this helpful? 👍 👎". A 👎 asks why (one reason) and offers the share
box, which starts unticked every time. Emails and phone numbers are masked before anything is
sent. Sending never throws and never blocks the screen; if it fails, the bar just says thanks
for trying.

## 3. Privacy

- `ai_feedback` holds no content: just the verdict, reason and which call.
- On account deletion the link to the person is cleared and the counts stay, as for `ai_calls`.
- Shared examples are stored separately in `ai_feedback_examples`. They are deleted with the
  account, and after 90 days. Ratings are deleted after 90 days too, with the AI requests they are
  about, so `ai_quality_weekly` goes back 90 days. `run_upkeep()` does this, every hour inside the
  database (`docs/scaling.md`).
- Examples are only ever sent to our AI provider while drafting a prompt. They never go into a
  pull request, a log or the repository; the pull request shows only counts and the prompt diff.
- "Download my data" includes the person's feedback and any example they shared.
- The privacy notice says all of this ("AI features" and "What we collect").

## 4. Reading the numbers

With the service role, in the Supabase SQL editor:

```sql
select * from ai_quality_weekly order by week desc, feature;
select * from ai_feedback_reasons order by week desc, feature, count desc;
```

`accept_rate` = accepted / (accepted + rejected); `thumbs_up_rate` = 👍 / (👍 + 👎).

## 5. The weekly improver

Code in `supabase/functions/_tools/prompt-improver/`, run every Monday at 03:17 UTC by
`.github/workflows/improve-prompts.yml` (or by hand: Actions → "Improve AI prompts (weekly)").

What it does, in order:

1. Deletes what is past its 90 days (`run_upkeep()`), in case the hourly job in the database is off.
2. Reads `ai_quality_weekly` and `ai_feedback_reasons` for the last 4 full weeks plus the current one,
   counting only the **current** prompt version of each feature (`select.ts`).
3. Picks the feature to improve. A feature needs at least 30 ratings (👍, 👎, used and dismissed
   together). Its score is the lower of the 👍 rate and the used rate (a rate with no data is
   ignored). The lowest score wins; if it is 85% or more, nothing happens. A feature without test cases
   would be skipped and the log would say so; today all ten have them.
4. Asks the AI for a revised prompt (`draft.ts`), giving it the current prompt, the reason counts and
   up to 8 shared examples, with emails, phone numbers and links removed and each cut to 1,500 characters.
5. Throws the draft away (`validate.ts`) if it drops a `${...}` placeholder or an XML-style tag such as
   `<resume_notes>`, changes or removes any line containing "never" or "do not", grows by more than
   50%, or quotes a shared example.
6. Runs the feature's core cases (1 to 8 of its [test set](ai-tests.md), 44 over all features) on the old
   and the new prompt (`evaluate.ts`). The new prompt must pass every case the old one passes, and at
   least as many in total. If the AI can't be reached, nothing is compared and the run fails: a case
   that never ran says nothing about a prompt. A new lesson prompt also changes the lesson cache key, so
   lessons are written afresh as people start sprints.
7. Only then writes the new prompt into its source file (`apply.ts`) and the pull request body
   (`report.ts`): numbers, reasons, eval results side by side and the prompt diff. The body never
   contains shared examples, user ids or call ids; the tool refuses to write one that does.

**Before you merge,** run the feature's whole set on the new prompt, on your computer:
`npm run evals -- <feature>` on the pull request's branch ([ai-tests.md](ai-tests.md)). The improver never
sees those other cases, so they show whether the new prompt is better or only fits its own few.

If any step finds nothing to do, it prints why and exits without changing anything. The pull request
is titled "Improve <feature> AI instructions (weekly)" on a `prompt-improver/<date>` branch.

### Owner setup (once)

In GitHub, Settings → Secrets and variables → Actions:

- secret `CLAUDE_CODE_OAUTH_TOKEN`: a Claude subscription token made with `claude setup-token`; the run
  starts the Claude bridge on the runner with it ([claude-bridge.md](claude-bridge.md#github-actions))
- secret `SUPABASE_SERVICE_ROLE_KEY` (Supabase dashboard → Project settings → API)
- variable `SUPABASE_URL`: the **Project URL**, `https://<project-ref>.supabase.co` (Supabase dashboard →
  Project Settings → API). Not the dashboard link (`https://supabase.com/dashboard/project/...`): with
  that, the run stops at once and says so.

And Settings → Actions → General → Workflow permissions: tick **"Allow GitHub Actions to create and
approve pull requests"**. Without the secrets the workflow skips itself with a notice.

Pull requests opened by Actions don't start the CI checks on their own; close and reopen the pull
request to run them. After merging, redeploy the Edge Functions.

### Running it yourself

From `supabase/functions`, with the three values above in your environment:

```sh
deno run --allow-env --allow-net --allow-read --allow-write _tools/prompt-improver/main.ts --dry-run --report /tmp/report.md
```

`--dry-run` skips the purge and leaves the source files alone, but still drafts, runs the evals and
writes the report. Without it the new prompt is written into the source file, ready to commit. To try
it from GitHub, run the workflow with "Dry run" ticked: the report appears in the run summary.

A run that gets as far as the tests makes one draft and asks that feature's core cases twice: 3 to 17 AI
calls on the Claude plan, no bill.
