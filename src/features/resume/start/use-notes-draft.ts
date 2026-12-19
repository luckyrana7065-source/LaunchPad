import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { clearNotesDraft, loadNotesDraft, pruneDraftsOnce, saveNotesDraft } from '@/lib/drafts';

const SAVE_DEBOUNCE_MS = 400;

/**
 * The rough-notes text, kept on this phone per user as they type, so closing the app, a crash or a
 * sign-out never loses it. On open, a saved draft is restored and `restoredAt` says when it was written.
 * Storage failures never block typing.
 */
export function useNotesDraft(userId: string | undefined, onRestored?: () => void) {
  const [notes, setNotes] = useState('');
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  // Nothing is written until the stored draft was read, so an empty box never wipes it.
  const [loaded, setLoaded] = useState(false);
  const finished = useRef(false);
  const latest = useRef(notes);
  const onRestoredRef = useRef(onRestored);

  useEffect(() => {
    latest.current = notes;
    onRestoredRef.current = onRestored;
  });

  useEffect(() => {
    if (!userId) return;
    let active = true;
    pruneDraftsOnce()
      .then(() => loadNotesDraft(userId))
      .then((draft) => {
        if (!active) return;
        // Only fill an untouched box: never replace what they typed while it loaded.
        if (draft && !latest.current) {
          setNotes(draft.text);
          setRestoredAt(draft.savedAt);
          onRestoredRef.current?.();
        }
      })
      .catch(() => {})
      .finally(() => active && setLoaded(true));
    return () => {
      active = false;
    };
  }, [userId]);

  const persist = useCallback(() => {
    if (userId && loaded && !finished.current) saveNotesDraft(userId, latest.current).catch(() => {});
  }, [userId, loaded]);

  useEffect(() => {
    if (!userId || !loaded || finished.current) return;
    const timer = setTimeout(persist, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [notes, userId, loaded, persist]);

  // Write at once when the app goes to the background or the screen closes: the OS may kill it next.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') persist();
    });
    return () => {
      sub.remove();
      persist();
    };
  }, [persist]);

  /** "Clear": empties the box and deletes the draft. */
  const clear = useCallback(() => {
    setNotes('');
    latest.current = '';
    setRestoredAt(null);
    if (userId) clearNotesDraft(userId);
  }, [userId]);

  /** After the résumé was created: stop writing and delete the draft. */
  const finish = useCallback(async () => {
    finished.current = true;
    setRestoredAt(null);
    if (userId) await clearNotesDraft(userId);
  }, [userId]);

  return { notes, setNotes, restoredAt, clear, finish };
}
