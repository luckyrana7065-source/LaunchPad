# Crash reports, analytics and AI cost

Three separate things, each with its own rules about what may leave the phone.

## Crash reports (Sentry)

- **On by default**, and the person can turn them off in Settings > Privacy.
- **Nothing personal is sent.** `src/lib/observability/scrub.ts` runs on every report:
  - no user id, name, email or phone; emails, phone numbers and tokens in error text are replaced;
  - no console output (it could contain résumé text), no request or response bodies;
  - URLs lose their query strings; the phone's name ("Asha's iPhone") is removed;
  - no screenshots, view trees or performance traces.
- Reports crashes while drawing (one screen, or the whole app) and unhandled errors. An error in a tap or a
  timer no longer closes a release build: it is reported and the app carries on (`carryOnAfterErrors`).
- Needs `EXPO_PUBLIC_SENTRY_DSN`. Without it, nothing is sent. The web build never reports.
- Still to do when the Sentry account exists: add the `@sentry/react-native/expo` plugin and a
  `SENTRY_AUTH_TOKEN` EAS secret, so release builds upload source maps (readable stack traces).

## Usage analytics (PostHog, EU region)

- **On by default** (owner decision 8, changed 2026-12-19). The switch is shown, already on, on the
  consent screen after sign-in and in Settings > Privacy, so people can turn it off at any time.
- Anonymous: no `identify()`, `personProfiles: 'never'`, no IP-based location, no session replay.
  Turning it off opts out and resets the anonymous id.
- Only events in the catalogue (`src/lib/observability/events.ts`) are sent, and only with the
  properties listed there: enums, counts and score bands, never free text. Anything else is dropped.
- Screen views send the route pattern (`/(app)/resume/[id]`), never real ids.
- Needs `EXPO_PUBLIC_POSTHOG_KEY`. Without it, nothing is sent. The web build never sends.
- `EXPO_PUBLIC_ANALYTICS_SHARE` (0 to 1, empty = 1) is the part of the phones that send. PostHog charges per
  event above a million a month; the same phones always send, so funnels stay whole (costs: `docs/ai-at-scale.md`).

| Event | Properties |
|---|---|
| `screen_viewed` | `screen` (route pattern) |
| `onboarding_completed` | – |
| `career_role_chosen` | – |
| `resume_created` | `source`: profile / pdf / rough |
| `resume_exported` | `result`: printed / shared / saved |
| `ai_suggestion_applied` | `kind`: bullet / summary |
| `job_scanned` | `outcome`: ok / failed, `source`: screenshots / text |
| `job_rechecked` | `fit`: low / mid / high |
| `job_status_changed` | `status`: tracker status, `via`: detail / list / board |
| `job_removed` | `status`: the tracker status it had |
| `application_date_set` | `kind`: followup / interview / applied, `reminders`: on / off / unsupported |
| `tracker_view_changed` | `view`: list / board |
| `resume_tailored` | `offered`, `accepted` (counts), `fitGain` (points, or none), `copy`: new / updated |
| `career_quiz_retaken` | – |
| `career_goal_switched` | – |
| `interview_started` | `length`: 3 / 5, `forJob`: true / false |
| `interview_answered` | `score`: low / mid / high, `attempt`: 1-3 |
| `interview_completed` | `answered`, `total` (counts), `score`: low / mid / high or none |
| `sprint_started` | `minutes` (5 / 10 / 20), `level` (0–2), `resumed`, `suggested` (true when it was the top suggestion) |
| `sprint_quiz_checked` | `score`: low / mid / high |
| `sprint_task_checked` | `passed`, `attempt` (1–2) |
| `sprint_completed` | `level`, `task` (the task was passed), `badge`, `streak` (days) |

To add an event: add it to the catalogue with the narrowest schema that works, call `track()`,
and add a row here.

## Usage stats in our own database (`usage_days`)

Separate from PostHog, and behind the same "Share usage stats" switch: daily counts kept with the account, for the
numbers PostHog's anonymous events can't give (who came back). Seven counts, in `src/lib/observability/usage.ts`;
no content. They feed the admin dashboard: `docs/insights.md`.

## AI cost (`ai_calls` table)

Server-side, no consent needed: it holds no content, only feature, model, tokens, latency,
estimated cost and outcome per call. See `docs/ai-functions.md` and the `ai_cost_daily` view. Rows are kept
90 days; their daily totals (`ai_cost_history`, no user ids) for ever. `ai_cost_daily` shows both.
