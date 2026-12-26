# The admin dashboard (naukriswitch.com/admin)

How the product is doing, for NaukriSwitch admins only. It opens with a sign-in code sent to the admin's email.

| Section | Answers |
|---|---|
| Key numbers | Active and new people, came back the next day, DAU, MAU, DAU ÷ MAU |
| What to do next | Suggested product changes, most urgent first, each with the numbers behind it |
| The journey | How many people reach each step, where most stop, and how long it takes |
| Do people come back? | People each day, day 1 / week 1 / week 4 against goals, week-by-week groups |
| What people use | Features by people and by times used; unfinished interviews, sprints and tests |
| Is it helping them get jobs? | Applications, interview calls for every 10, Job Fit spread, target roles |
| AI and money | Failures, waiting time, thumbs, cost per person; Pro, payments, free limits reached |

"See it with example numbers" shows made-up numbers, always labelled, for before the first sign-ups.

## Who can see it

Admins in `public.admins` (`docs/go-live.md`, step 15). The page's code is public like any page, but it holds no
numbers: they come from `public.admin_insights(days)`, which raises `not_admin` for everyone else. It returns totals
only: no names, emails, ids or anything people wrote.

## How it counts

- **People** are candidates. Admins, employers and the stores' review account are left out.
- **Here on a day** (India time): joined, opened the app, or used any feature. "Opened the app" comes from
  `usage_days`, which the app fills while "Share usage stats" is on; the rest comes from the product's own tables.
- **The journey** follows people who joined in the chosen period. "Improved their chances" is optional, so applying
  is compared with checking Job Fit.
- **DAU** is the average over the last 30 finished days (or since the first person); **MAU** is everyone in them.
- **Next day, week 1, week 4** leave out people who joined too recently to know.
- **Applications and interview calls** are what people record in their tracker.

## Changing it

- Goals (`GOALS`), steps, names and the suggestions' rules and wording: `web/src/lib/insights.ts`, tested by
  `insights.test.ts`. Suggestions are fixed rules, not AI. They stay quiet with fewer than 5 people behind a number.
- Another number: a new migration that replaces `admin_insights()`, the `Insights` type, the example numbers.
- Another count from the app: `USAGE_EVENTS` and `usageFor()` in `src/lib/observability/usage.ts`, plus
  `usage_event_names()` in a new migration (a test compares them). Counts only, never content.
