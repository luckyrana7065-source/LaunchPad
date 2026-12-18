import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { deserializeDraft, draftKey, serializeDraft } from './draft';
import { initialQuizState, quizReducer } from './reducer';
import { newSeed } from './shuffle';

const SAVE_DEBOUNCE_MS = 300;

/**
 * Quiz state in a reducer, mirrored to AsyncStorage per user so closing the
 * app resumes where they left off. Storage failures never block the quiz.
 */
export function useQuizDraft(userId: string | undefined, prefillName: string) {
  const [state, dispatch] = useReducer(quizReducer, prefillName, (name) => initialQuizState(newSeed(), name.slice(0, 80)));
  const [hydrated, setHydrated] = useState(!userId);
  const finished = useRef(false);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    AsyncStorage.getItem(draftKey(userId))
      .then((raw) => {
        const draft = deserializeDraft(raw);
        if (active && draft) dispatch({ type: 'restore', state: draft });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHydrated(true);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!hydrated || !userId || finished.current) return;
    const timer = setTimeout(() => {
      if (!finished.current) AsyncStorage.setItem(draftKey(userId), serializeDraft(state)).catch(() => {});
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state, hydrated, userId]);

  /** Call after a successful save: stops further writes and deletes the draft. */
  const clearDraft = useCallback(async () => {
    finished.current = true;
    if (userId) await AsyncStorage.removeItem(draftKey(userId)).catch(() => {});
  }, [userId]);

  return { state, dispatch, hydrated, clearDraft };
}
