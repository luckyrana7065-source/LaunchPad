# Offline drafts

Rough notes that haven't been sent, and résumé edits and job notes that haven't been saved, are kept on the phone. They survive
closing the app, a crash, going offline, and signing out and back in as the same person.

## Where they live

`src/lib/drafts/` is a small typed store over AsyncStorage. On phones that is the app's own storage. On web,
the same package uses `localStorage`.

| Key | Value |
|---|---|
| `launchpad.drafts.v1:<userId>:notes` | `{ kind: 'notes', userId, savedAt, text }` |
| `launchpad.drafts.v1:<userId>:resume:<resumeId>` | `{ kind: 'resume', userId, resumeId, savedAt, baseUpdatedAt, baseHash, snapshot: { content, template } }` |
| `launchpad.drafts.v1:<userId>:job-notes:<jobId>` | Notes on an application, and the saved text they started from |

- Every value is checked with zod when it is read. Anything that is corrupt, over 200,000 characters, older than
  30 days, dated in the future, or stored under another user's or résumé's key is deleted, never shown.
- Expired and corrupt drafts of every account are pruned once per app run (the first time drafts are used) and
  on sign-out.
- Android backup is off (`allowBackup: false`), so drafts don't leave the phone.

## Rough notes

`useNotesDraft` (`src/features/resume/start/use-notes-draft.ts`) writes the notes box 400 ms after typing stops,
and at once when the app goes to the background. Nothing is written until the stored draft has been read, so an
empty box can't wipe it. Opening "New résumé" with a draft goes straight to the notes step and shows "Restored your
notes from 4:05 pm" with **Clear**. The draft is deleted once the résumé is created.

## Job notes

`useJobNotes` (`src/features/jobs/use-job-notes.ts`) saves the notes box when it loses focus, when the screen closes and
when the app goes to the background. What couldn't be saved stays on the phone and comes back when the job is opened. If
the notes also changed on another device, both texts are kept (`mergeNotes`). Removing the job deletes its draft.

## Résumé edits (write-ahead)

`useAutosave` takes a `writeLocal` option. Each change is written to the phone 250 ms after it is made, and always
before the network save. The draft records the server copy it started from: `baseUpdatedAt` and `baseHash`, a
fingerprint of the content and template. A successful save clears it. If more edits came in during the save, they
are written again against the new server copy.

When a résumé opens (`openResumeDraft` → `decideDraft`):

| Situation | What happens |
|---|---|
| No draft | Server copy. |
| Server already has the draft's content | Draft deleted, server copy. |
| Server unchanged since the draft's base (same `updated_at`, or same content fingerprint after a rename) | Draft applied and saved, notice "We kept your unsaved changes". |
| Server content changed since the base (another device) | Choice: "Keep this phone's version" (saves it over the server copy) or "Use the saved version" (deletes the draft). |

### Offline

The app has no NetInfo module. When a save fails with a network error and the local copy was written, the
header shows **Saved on this phone** instead of "Retry". The save is retried by itself: when the browser fires
`online`, when the app returns to the foreground, and on a timer (5 s, 10 s, 20 s, then every 30 s). Tapping the
label retries at once. Other failures still show "Retry".

## Sign-out and shared phones

**Decision: keep drafts on sign-out.** The roadmap item is "survive a sign-out", and sessions also end without
the person choosing (an expired login). Deleting then would lose a fresher's half-written notes at exactly the
wrong moment.

The tradeoff on a shared family phone: drafts stay in the app's storage after sign-out. The app only reads drafts
whose key and value match the signed-in user id, so a sibling who signs in to their own account sees nothing.
Reading them another way needs a rooted phone, or the browser's developer tools on web. To keep that window
small, drafts expire after 30 days, are deleted once saved or when the résumé is deleted, and **Delete my account**
deletes all of that person's drafts (and their onboarding-quiz draft) from the phone.

If the owner prefers the stricter option, call `clearUserDrafts(userId)` in `signOut()` (`src/auth/auth-actions.ts`).
That is a one-line change.
