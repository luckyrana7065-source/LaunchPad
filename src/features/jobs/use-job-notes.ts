import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/auth/auth-provider';
import { clearJobNotesDraft, loadJobNotesDraft, saveJobNotesDraft } from '@/lib/drafts';
import { peekJobDetail, updateApplication } from './api';
import { createNotesKeeper } from './notes-keeper';
import type { UserJobDetail } from './types';

/** The notes field of one job: its text, whether it is unsaved, and saving it (see notes-keeper.ts). */
export function useJobNotes(jobId: string, saved: string, onSaved: (d: UserJobDetail) => void) {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const [keeper] = useState(() =>
    createNotesKeeper(saved, {
      readLocal: () => (userId ? loadJobNotesDraft(userId, jobId) : Promise.resolve(null)),
      writeLocal: ({ text, base }) => (userId ? saveJobNotesDraft(userId, jobId, text, base) : Promise.resolve()),
      clearLocal: () => (userId ? clearJobNotesDraft(userId, jobId) : Promise.resolve()),
      saveRemote: async (text) => {
        const next = await updateApplication(jobId, { notes: text });
        onSaved(next);
        return next.notes;
      },
    }),
  );
  const state = useSyncExternalStore(keeper.subscribe, keeper.snapshot, keeper.snapshot);
  useEffect(() => keeper.setServer(saved), [keeper, saved]);
  useEffect(() => {
    void keeper.restore();
    // Leaving the app can end it: keep and send what was typed, as when the screen closes.
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') void keeper.flush();
    });
    return () => {
      sub.remove();
      // Not when the job has just been taken off the list: its notes go with it.
      if (peekJobDetail(jobId)) void keeper.flush();
    };
  }, [keeper, jobId]);
  return { text: state.draft ?? saved, unsaved: state.draft !== null && state.draft !== saved, saving: state.saving, edit: keeper.edit, save: keeper.save };
}
