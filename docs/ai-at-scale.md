# AI for 700,000 people: what it needs, and what it costs

A plan. Switched on since 26 December 2026, in code and live once deployed: monthly limits, a spending cap
per account, and Haiku first for five features ([below](#limits-so-no-account-costs-more-than-it-pays)).
Nothing here has cost money yet. The decisions that would are at the end. Prices were checked on 24 December 2026; $1 = ₹92.7.

**In short**

- Today every AI call runs on the owner's own Claude plan, on the owner's computer, three at a time. That is
  only allowed for the owner. Before anyone else uses the AI, the app needs an API key, paid per use.
- With 1,000,000 people, of whom 700,000 use the AI and 70,000 pay for Pro: **₹68–147 lakh a month** the
  way it is set up today, a quarter to two thirds of what Pro brings in.
- The same features with the savings below: **₹11–25 lakh a month**, 5–11% of what Pro brings in.
- Accuracy is protected by one rule: a feature moves to a cheaper model only after its tests show that the
  model is as good. Those tests now exist: 400 cases and one command that compares two models
  ([ai-tests.md](ai-tests.md)). Running them is free and comes first.

## What it would cost

**Three features make 93–95% of the bill,** because they use the stronger model (Sonnet 5.6, 20 times the price
of Haiku 5.5): feedback on interview answers, rewriting bullets, and tailoring a résumé to a job.

How often each is used is a guess until real people use the app. Everything below follows from it:

| Used per month | Free person | Pro person | One call today |
|---|---|---|---|
| **Feedback on an interview answer** | 4 | 20 | ₹0.93–1.59 |
| **Rewriting bullets** | 2 | 10 | ₹0.74–2.12 |
| **Tailoring a résumé to a job** | 1 | 8 | ₹1.02–3.00 |
| Résumé from notes or a PDF | 0.3 | 0.5 | ₹0.19–0.20 |
| Reading a job post | 4 | 20 | ₹0.08–0.11 |
| Interview questions for a round | 1 | 5 | ₹0.03–0.08 |
| Summary | 0.5 | 2 | ₹0.02–0.05 |
| Checking a sprint task | 4 | 15 | ₹0.02–0.03 |

Low is what our own tests cost per call; high is from the size of real calls. Lessons and skill tests are
written once and shared: about ₹14,000 for the whole skills list, not per month.

| Set-up | A month | A free person | A Pro person | Share of Pro income |
|---|---|---|---|---|
| A. As it is today | ₹68–147 lakh | ₹6.70–14.40 | ₹36–81 | 27–64% |
| B. A, with the instructions cached | ₹54–133 lakh | ₹5.40–13.10 | ₹29–73 | 22–58% |
| **C. B, with Haiku first and Sonnet as back-up** | **₹11–25 lakh** | **₹1.10–2.50** | **₹6–13** | **5–11%** |
| D. Everything on Haiku | ₹6–12 lakh | ₹0.60–1.30 | ₹3–6 | 2–5% |

C assumes one answer in ten is done again by Sonnet. Pro income: 70,000 × ₹359, which is what is left of
₹499 after GST and a 15% store fee: ₹2.3–2.5 crore a month, depending on how many take six months.

## Paying less without losing accuracy

In this order. The first two are most of the saving.

1. **Pay once for the instructions.** Each call sends the same long instructions. With caching, repeated text
   costs a twentieth on Sonnet and a tenth on Haiku. Saves about ₹13 lakh a month and
   [doesn't change the answers](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence).
   Needs the API key.
2. **Haiku first, checked, Sonnet as back-up.** In code since 26 December 2026 for the five features, before
   their tests ran (the owner's call). Haiku writes; our code checks the answer (no invented
   numbers, skills or companies, right length and form); one that fails is done again by Sonnet. The person
   gets an answer that passed either way. Saves ₹43–108 lakh a month. Only for features whose tests pass on
   Haiku. Anthropic measured the same idea on programming tasks (low effort first, failures again at high):
   about 40% cheaper with the same score.
3. **Don't send the résumé again with every answer.** A practice round sends it with each one. Put first and
   cached, it saves about ₹10 lakh a month while feedback runs on Sonnet, little on Haiku.
4. **Less thinking where the tests allow it.** What the model writes and thinks is 60–85% of the cost of the
   three expensive features, and "effort" is a setting per feature. The saving isn't measured yet.
5. **Never pay twice.** Done: lessons and skill tests are written once for everyone, and an answer someone
   didn't wait for is kept for them. Possible: reading the same pasted post only once (small: reading posts
   costs ₹3–4.5 lakh a month in all).
6. **Things nobody is waiting for go in batches,** at half price: lessons written ahead, tests, the weekly
   prompt improvement.
7. **Ask for a volume price** once the bill is steady. Anthropic
   [negotiates these case by case](https://platform.claude.com/docs/en/about-claude/pricing#volume-discounts).

Points 2, 3 and 4 change what the model reads or how it answers, so each needs the tests before and after.

### Limits, so no account costs more than it pays

Pro brings in **₹423 a month** on the monthly pass and **₹353 a month** on the 6-month pass, after GST.
Since 26 December 2026 every feature has a monthly limit, every account a spending cap, and the five
Sonnet features run on Haiku first with Sonnet as backup (set-up C above). In code; live once the migration
is applied and the functions deployed. The limits and how the cap and backup work:
[ai-functions.md](ai-functions.md#quotas).

This is what one account costs if it uses every AI feature up to every limit in one month:

| Most one account can cost a month | Free | Pro |
|---|---|---|
| Daily limits until 26 Dec 2026, today's models | ₹1,862–4,459 | ₹14,544–35,684 |
| The owner's monthly limits, today's models | ₹13–30 | ₹741–1,749 |
| **The same limits, Haiku first, 1 answer in 10 redone by Sonnet** | **₹2.40–5.20** ($0.03–0.06) | **₹131–292** ($1.42–3.15) |
| The same, if every Haiku answer were redone by Sonnet | ₹13–32 | ₹776–1,835 |
| **Spending cap: AI stops here until the 1st** | **₹15** ($0.16) | **₹250** ($2.70) |

So no Pro account costs more than the ₹353 it brings in, whatever the models do: the cap is ₹250 (owner,
26 December 2026), which leaves at least ₹103 a month per Pro account before payment fees and other running
costs, and calls already running when it is crossed add a rupee or two. Someone who uses every limit with
Haiku answering well costs ₹131–292, so only the heaviest users, with long résumés, reach the cap, late in
the month; nobody near the usage guessed at the top (₹6–13) will.

Where a Pro month at every limit goes (Haiku first, 1 in 10 redone):

| Per month | Uses | Cost |
|---|---|---|
| Bullet rewrites | 300 | ₹33–95 |
| New lesson versions | 60 | ₹27–54 |
| Skill tests (new sets) | 60 | ₹17–45 |
| Interview answers checked | 150 | ₹21–36 |
| Tailored résumés | 60 | ₹9–27 |
| Job posts read and Job Fit checks | 150 | ₹12–17 |
| Résumés read, summaries, interview questions, sprint task checks | 20, 60, 30, 300 | ₹12–18 |

Free at every limit: interview answers ₹0.70–1.20, rewrites ₹0.60–1.60, tailoring ₹0.30–0.90, a skill test
₹0.30–0.75, the rest under ₹1. Each call costs what the table at the top says (a lesson version ₹3–6 and a test
set ₹1.90–5 on Sonnet, estimated from their size), times 0.15 for the five Haiku-first features. 0.15 is a
guess until the comparisons run and real calls are counted (below). A test or lesson somebody else already caused
is shared and costs nothing again.

**Still to do, in order:**

1. **Run the comparisons** for the five Haiku-first features (`npm run evals -- compare rewrite --with sonnet`,
   and `tailor`, `feedback`, `lesson`, `check`). Free, on the owner's plan. A feature where Sonnet is clearly
   better goes back to Sonnet, with a lower limit (Pro rewrites at 300 a month on Sonnet alone: ₹222–636).
2. **Count how often Sonnet redoes an answer**, once real people use the app. Each redone call is a row with
   `requested_model = 'claude-sonnet-5-6'` in `ai_calls`:
   ```sql
   select feature,
          count(*) filter (where requested_model = 'claude-haiku-5-5')  as haiku,
          count(*) filter (where requested_model = 'claude-sonnet-5-6') as redone_by_sonnet
   from public.ai_calls
   where created_at > now() - interval '7 days'
     and feature in ('resume_rewrite', 'resume_tailor', 'interview_feedback', 'sprint_lesson', 'skill_check')
   group by feature;
   ```
   Each redone answer is a Sonnet call on top of Haiku's. At 1 in 4 a feature costs twice the estimate above;
   when Sonnet ends up writing most answers, fix that feature's prompt or move it back to Sonnet.
3. **Close the free-test gap.** A skill's first test is free when the skill is on one of the person's saved
   jobs, and tests are written ahead for those skills. A pasted post can list up to 80 skills, made-up ones
   included. The cap now stops that at ₹15 or ₹250 per account, but it still uses the account's cap. Keep it
   free only for skills in the skills list (536, written once for everyone); any other skill counts as one of
   the month's tests.
4. **Batches at half price** for what nobody waits for: lessons and tests written ahead, the weekly prompt
   improvement.
5. **Less thinking, shorter answers** where the tests allow it (point 4 above), and **the résumé sent once per
   interview round**, not with each answer (point 3).
6. **A daily budget for the whole app**, as a last guard against a bug or an attack on many accounts at once:
   AI pauses for everyone when the day's total passes a set amount.

The cap counts calls made with the API key. Calls through the owner's Claude bridge record no cost, so until
the key is set the limits are the only guard. Employer job links are not capped (they belong to no person).

## Keeping the answers accurate

- **Enough tests.** Done: 34–50 cases a feature, where there were 1 to 8. Indian résumés, Hinglish notes, jobs
  outside IT, freshers with little to show ([ai-tests.md](ai-tests.md)).
- **Compare side by side.** Built, not run yet: both models answer the same cases; a third, stronger model says
  which is better without knowing which is which, and the owner reads twenty pairs.
- **Check every answer in code,** as tailoring, feedback, résumé reading and job posts already do. One gap:
  for rewriting the app only checks the number of bullets. The tests have the check for invented numbers,
  tools and names; the app needs it too before Haiku goes first.
- **Start small.** 5% of the people, then 25%, then everyone, watching 👍/👎 per version
  (`ai_quality_weekly`). Going back is one line in `_shared/models.ts`.
- **This costs next to nothing.** Run through the bridge it is the owner's own use of the owner's own plan. With
  an API key, which Anthropic recommends for building products, 40 cases for each of the five Sonnet features
  cost ₹270–430 a run, and judging 200 pairs about ₹560.

## What the AI needs before other people use it

| | Why | Cost |
|---|---|---|
| 1. An API account and key | [Anthropic's terms](https://code.claude.com/docs/en/legal-and-compliance) don't allow serving users from a personal plan. And three calls at a time isn't enough: 700,000 people make about 375 a minute, 1,500 in the busiest hour. | Per use |
| 2. The connection to the API | The place for it exists (`ClaudeTransport` in `_shared/claude.ts`). The bridge stays for the owner's own tests. | Free to build |
| 3. The API's own ways to say no | Too many requests, spending limit reached, a refusal, an answer cut off or not in the right form. Each must become "busy, try again" or a second try, never a wrong answer. | Free to build |
| 4. What each call cost, in `ai_calls` | It is 0 on a personal plan. The daily budget and `ai_cost_daily` need it. | Free to build |
| 5. The limits above | See there. | Free to build |
| 6. A higher usage tier, asked for early | [Tiers](https://platform.claude.com/docs/en/api/rate-limits) cap spending at $500, $1,000 or $200,000 a month. The busiest hour needs the highest: about 0.94 million tokens (pieces of words) a minute written by Sonnet, where the middle one stops at 1 million. Use may also not jump suddenly, so people move over in steps. | Free to ask |
| 7. A spending limit and alert at Anthropic | A hard stop that holds even if our code has a mistake. | Free |

**Until then, one thing to check.** The privacy notice says what people send to the AI isn't used for
training. That is so with an API key. With a personal Claude plan it
[depends on a setting](https://code.claude.com/docs/en/data-usage): switch off model improvement at
[claude.ai/settings/data-privacy-controls](https://claude.ai/settings/data-privacy-controls).

## The other bills at a million people

| | A month | Notes |
|---|---|---|
| Supabase | about ₹3.0 lakh ($3,190) | If all million are active: $25, plus $0.00325 for each [active person above 100,000](https://supabase.com/docs/guides/platform/manage-your-usage/monthly-active-users) ($2,925), the XL database, functions and disk. At 500,000 active about half. |
| Usage statistics (PostHog) | ₹0–2.4 lakh | Free up to a million events a month. ₹2.4 lakh if every phone sends, ₹30,000 at one in ten, free at one in a hundred (`EXPO_PUBLIC_ANALYTICS_SHARE`). [Prices](https://posthog.com/pricing) |
| Crash reports (Sentry) | ₹2,700 ($29) | [Free up to 5,000 a month](https://sentry.io/pricing/). |
| SMS codes | ₹2.1–2.4 lakh, once per million sign-ups | With [MSG91](https://msg91.com/in/pricing/otp). With [Twilio](https://www.twilio.com/en-us/sms/pricing/in) it would be ₹77 lakh. |
| Backups to the minute | ₹9,270 ($100), optional | Without: one backup a day, kept for 7. |

With set-up C everything together is about **₹15–28 lakh a month**, against ₹2.3–2.5 crore from Pro.

## Decisions for the owner

| | Recommendation | What it costs |
|---|---|---|
| 1. When to get the API key, and the first spending limit | Before the first person outside the team uses the AI. Start with a limit of $100 a month. | At most ₹9,270 a month. Enough for about 440–960 AI users as set up today, 2,600–5,700 with set-up C. A Claude Max plan [includes $100 of API credit a month](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers), Ultra $200: then possibly nothing at first (check that the [credit terms](https://www.anthropic.com/legal/credit-terms) fit an app with users). |
| 2. Haiku first, for whom | Everyone, feature by feature, once its tests pass. | Saves money. |
| 3. The monthly limits | As in the table above. | Saves money. |
| 4. Supabase Pro | With the first real users: the free plan pauses after a quiet week and has no backups. | ₹2,318 ($25) a month. |
| 5. Statistics from how many phones | All until about 10,000 active people, then fewer. | Nothing, if lowered in time. |
| 6. Start-up credits | Apply now. [AWS Activate](https://aws.amazon.com/startups/credits) credits can pay for Claude through Amazon. Anthropic's [own programme](https://claude.com/programs/startups) was full in December 2026. | Free. |

## In what order

1. **Now, free:** the test cases (done), then Haiku and lower effort tried on the five Sonnet features through
   the bridge ([the commands](ai-tests.md#in-which-order)), and the check for rewriting in the app itself.
2. **Before the first outside users** (decision 1): the API connection with caching, costs per call, the
   monthly limits and the daily budget. The app itself doesn't change.
3. **First 1,000 people:** replace the guesses in the first table with real use from `ai_cost_daily`.
4. **From 10,000:** the higher tier, credits, lower the statistics share.
5. **From 100,000:** talk about a volume price.
