# Privacy basics (DPDP Act 2023)

What the app does today, and what the owner still has to do before launch.

## In the app

- **Notice before data is used.** The welcome screen links the Privacy notice and Terms of use
  (readable without an account, at `/legal/privacy` and `/legal/terms`).
- **Consent.** After sign-in, everyone sees "Before we start": a plain summary, links to both
  documents, the crash-report and usage-stats switches, and a required "I'm 18 or older and I
  agree" box. Agreeing calls `accept_policies()`, which records the version, time and 18+
  confirmation in `policy_acceptances` (append-only) and on the profile.
- **Asked again on change.** The app's `POLICY_VERSION` (`src/features/legal/version.ts`) must equal
  `public.current_policy_version()` in the database (a test checks). When either document changes
  in a way that matters, bump both in a new migration: everyone is asked to agree again.
- **Rights.** Settings > Privacy: change choices, **Download my data** (`export_my_data()`, a JSON
  file with everything stored about the person), read both documents. Settings > Delete my account
  erases everything at once, including the job posts and private skills only that person had (AI cost rows
  are kept with the user link removed, for at most 90 days).
- **Mobile number** (owner, 2026-12-30). After agreeing to the notice, everyone without a verified
  number is asked once for a mobile number, with **Skip for now** (existing accounts too, on their next
  open). No SMS code checks it until MSG91 is set up, so it is kept in `profiles.mobile`, apart from
  `profiles.phone` (verified by Supabase Auth, unique). Saved only through `save_my_mobile()` (E.164;
  null on Skip or to remove it); `profiles.mobile_asked_at` records the answer so it is asked once.
  Settings shows it (never marked verified) and can add, change or remove it. Used only to contact the
  person about their account or a support request: never for marketing, never shown to employers, and
  not used for the 30-day free-use record (anyone could type another person's number). Included in
  Download my data, deleted with the account, and never kept in the phone's copy of the profile.
  Migration `20270117000001_mobile_number.sql`, test `supabase/tests/mobile_number_test.sql`.
- **Free uses after Delete my account** (owner, 2026-12-30). So deleting the account and signing up
  again doesn't give the month's free AI uses back, deleting keeps, for 30 days, only how many free
  uses the account had that month (counts per feature and day, interview rounds, AI spend) in
  `free_use_holds`, under a SHA-256 of a random database secret and the email (and phone number, if
  any). The address itself is not kept and can't be worked out from the key. Only the exact same
  email counts (owner, 2026-12-30): with a dot or a "+tag" it is another address, though capital
  letters don't make one. An account that signs up, or changes its email, to that address within
  the 30 days starts with those uses spent, as if it had never been deleted; the record
  is then deleted, and a record from a month that is over limits nothing. A daily job
  (`purge_free_use()`) deletes records after 30 days. The notice says so under "How long we keep it",
  the terms and the delete question say it too, and Download my data includes what was carried over
  (`free_uses_carried`). Migration `20270116000001_free_use_after_delete.sql`, test
  `supabase/tests/free_use_after_delete_test.sql`.
- **Drafts on the phone.** Unsent rough notes and unsaved résumé edits are kept in the app's local
  storage, keyed by user id, so they survive closing the app, going offline and signing out. They are
  deleted once saved, after 30 days, when the résumé is deleted, and on Delete my account. The notice
  says so under "How long we keep it". Details: `docs/offline-drafts.md`.
- **Application tracker.** Notes, interview times and a frozen copy of the résumé sent are stored on
  `user_jobs` (owner-only by RLS) and included in Download my data. Reminders are local notifications
  scheduled on the phone (nothing goes to a push service); they are cleared on sign-out and on
  Delete my account so they never fire for the next person on a shared phone.
  "Remove from my jobs" on the job page deletes the person's row (notes, dates, status, the frozen
  résumé copy) and cancels that job's reminders. The job post goes too, unless a tailored résumé or a
  practice round still belongs to it.
- **Job posts are private to the person who added them.** What one person scans or pastes (the text, the
  apply link) is never shown to someone else who adds the same post.
- **Copies on the phone.** So the app opens without waiting for the network, it keeps the name and account
  state (`launchpad.profile.v1`, without the email or phone number) and the person's lists: jobs, résumé
  names, goal, streak, badges, sprints, practice rounds (`launchpad.saved.v1:*`). Each copy says whose it is,
  is never shown to anyone else, goes after 30 days, and all of them go on sign-out and on Delete my account.
  The careers and skills lists (`launchpad.catalog.v1:*`) say nothing about the person and stay. The notice
  doesn't mention these copies; ask the lawyer whether it should.
- **Code-sending wait.** To pace sign-in codes, the phone keeps the email addresses (or numbers) codes were sent to and when,
  for one hour, in local storage (`launchpad.otp-sends.v1`). Nothing is sent anywhere. Entries older
  than an hour are dropped the next time a code is sent or the app starts.
- **Sign-out on a shared phone.** Signing out works even offline (the session is removed from the
  phone if the server can't be reached), and clears the in-memory job and role caches so the next
  person never sees the last one's notes or status.
- **Usage stats kept with the account.** `usage_days` holds how many times a day a person opened the app and did six
  other things (list: `usage_event_names()`): counts only, never content. Written only while "Share usage stats" is on
  and after agreeing to the notice; the person can read their own rows, they are in Download my data, and they are
  deleted with the account or after 13 months. Admins see totals across everyone, never a person: `docs/insights.md`.
- **Server logs.** An unexpected error in an Edge Function is logged with an error id, its kind and
  code only, never its message (a database message can quote what the person wrote).
- **Roles typed in onboarding.** Up to 5 roles in the person's own words, on their
  `onboarding_profiles` row (owner-only by RLS) and in Download my data. The owner sees only
  anonymous counts (`custom_role_requests`, service role only) to decide which roles to add.
- **Mock interviews.** Questions, answers, feedback and scores are stored in `interview_sessions`
  and `interview_answers` (owner-only by RLS; the app can read and delete, only the server writes),
  are included in Download my data, and are deleted with the account or when the person deletes a
  round. The résumé is sent to the AI without name, email, phone or links. An answer being typed is
  kept on the phone until feedback arrives, and cleared when the round is finished or deleted and on
  Delete my account. Practice is never shared with employers.
- **Skill sprints.** Sprints (quiz answers and score, the task answer and its feedback), the streak
  and skill badges are stored in `skill_sprints`, `user_streaks` and `skill_badges` (owner can read;
  only the server writes, so scores and badges can't be faked), included in Download my data and
  deleted with the account. Lessons are shared between people and hold no personal data: the AI
  writing them sees only the skill's name. A task answer is sent to the AI to check it. A half-typed
  task answer is kept on the phone until the sprint is finished, and cleared on Delete my account.
- **Withdrawing consent** to the notice means deleting the account; the optional choices can be
  switched off at any time.

## Owner to-do before launch

1. `src/features/legal/entity.ts` is filled in for now (2026-12-25): Aspirole is run by its
   founder as an individual, not yet a registered company; Grievance contact
   luckyrana@naukriswitch.com; disputes "the courts of India"; hosting "Mumbai, India" (the Supabase project's region). Still to
   do, once a company
   is registered, its name and registered address (then bump the policy version). Check the backup
   and reply periods (30 days each in the draft).
2. ~~Have a lawyer review `src/i18n/locales/en/legal.ts`~~ Done (owner, 2027-01-01): reviewed by a
   lawyer.
3. ~~After review, set `LEGAL_REVIEWED = true`~~ Done: the "Draft" note is gone from the app and the
   website. The text didn't change, so the policy version stays. After any later change to what the
   documents mean, set `LEGAL_REVIEWED` back to `false` until the lawyer has seen it, and bump the
   policy version.
4. Store privacy labels (App Store "App Privacy", Play "Data safety") must match the notice.
