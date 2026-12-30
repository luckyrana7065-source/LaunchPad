# Working on LaunchPad

## Every change is tested (owner's rule, 2026-12-29)

Every new feature and every code change comes with **unit tests and integration tests**, written
and passing before the work is called done, committed or merged. A change without tests isn't
finished, however small. Say in the summary which tests were added and that they pass.

- **Unit tests** check one piece alone: a function (ranking, mapping, copy) or one component
  rendered with its props (what it shows, what each button calls, what screen readers hear).
- **Integration tests** check the pieces together, as the person uses them: the real loaders,
  shared lists and screens, fed by the Supabase stand-in, with taps through
  `@testing-library/react-native`. Only the network, router, browser and analytics are stand-ins.
- **Database changes** (migrations, policies, grants, SQL functions) get a test in
  `supabase/tests/`, listed in `supabase/tests/run.sh`, run against a real Postgres.
- **Edge Functions** get `*.deno.test.ts` tests (`npm run test:functions`).
- Fix a broken test by fixing the cause. Never skip, delete or weaken a test to get green; if a
  test's expectation was wrong, say why in the test.

## How to run them

```bash
npx tsc --noEmit                    # typecheck
npx eslint . --max-warnings 0       # lint, exactly as CI runs it
npx jest                            # app and server tests (unit and integration)
npm run test:db                     # database: migrations, security, data (needs local Postgres)
npm run test:functions              # Edge Functions (needs Deno)
```

All of them run in CI (`.github/workflows/ci.yml`).

In a cloud session without a database running: `pg_ctlcluster 16 main start`, then
`su postgres -c "createuser -s root"` once, then `npm run test:db`.

## Writing tests

- App tests live next to the code as `*.test.ts(x)`; Jest's `app` project runs them with jest-expo.
- Backend stand-in: `jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'))`,
  `resetFake()` in `beforeEach`, `answerWith(...)` to answer requests, `requestsOn`/`argsOf` to check them.
- Screens and panels: `renderScreen` from `@/lib/testing/render-screen` (a phone-sized safe area).
  Components alone: `render` from `@testing-library/react-native`. Both are async: `await` them.
  Query by role and accessible name first (`getByRole('button', { name: … })`), testID second.
- Shared lists are module-level: `.clear()` the ones a test uses, and `AsyncStorage.clear()`, in `beforeEach`.
- Analytics: mock `track` and check each call with `validateEvent` (`@/lib/observability/events`);
  an event that doesn't match its schema is silently dropped in the app.
- Reanimated, Worklets and FlashList are set up for Jest in `jest.setup.app.ts`.

## Screenshots of the app

The current screens (Home, Jobs For you, Job Fit, résumé ATS score, interview debrief) are in
`docs/screenshots/current/`, with how they were made. Use them for decks and docs, and replace one when
its screen changes. The other folders in `docs/screenshots/` are older and show screens since redesigned.
