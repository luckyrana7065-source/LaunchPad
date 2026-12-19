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
  account, and after 90 days by `purge_expired_feedback_examples()`, which the weekly job runs.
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

Planned in `supabase/functions/_tools/prompt-improver/`, run by `.github/workflows/improve-prompts.yml`:

1. Read last week's numbers, reasons and unexpired shared examples.
2. Pick the feature with the worst rates that has enough ratings to trust.
3. Ask the AI for a revised system prompt that fixes the top complaints. Every `${...}` placeholder
   must survive unchanged.
4. Run the existing evals (`resume-ai/evals`) on the old and the new prompt.
5. Open a pull request only if the new prompt does no worse on every check. It contains the new
   prompt, the eval scores side by side, and the counts that led to it.
6. Purge expired examples.

It needs two GitHub secrets, added by the owner: `ANTHROPIC_API_KEY` and
`SUPABASE_SERVICE_ROLE_KEY`. Its spending counts towards the ₹1,000 a month eval budget.
