import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { deserializeDraft, draftKey, serializeDraft } from './draft';
import { initialQuizState, quizReducer } from './reducer';
import { newSeed } from './shuffle';

const SAVE_DEBOUNCE_MS = 300;

/**
 * loading: reading the draft and asking the server whether answers are saved.
 * quiz: show the quiz (fresh or restored).
 * saved: the quiz was already submitted; the caller should move on to career paths.
 */
export type QuizDraftPhase = 'loading' | 'quiz' | 'saved';

/**
 * Quiz state in a reducer, mirrored to AsyncStorage per user so closing the
 * app resumes where they left off. Storage failures never block the quiz.
 *
 * Answers already saved on the server win over any local draft: a user who
 * finished the quiz and closed the app before picking a path resumes on
 * career paths instead of answering 14 questions again. Nothing is written
 * until that check is done, so a blank draft can never shadow saved answers.
 */
export function useQuizDraft(userId: string | undefined, prefillName: string, hasSavedAnswers: () => Promise<boolean>) {
  const [state, dispatch] = useReducer(quizReducer, prefillName, (name) => initialQuizState(newSeed(), name.slice(0, 80)));
  const [phase, setPhase] = useState<QuizDraftPhase>(userId ? 'loading' : 'quiz');
  const finished = useRef(false);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    Promise.all([AsyncStorage.getItem(draftKey(userId)).catch(() => null), hasSavedAnswers().catch(() => false)])
      .then(([raw, saved]) => {
        if (!active) return;
        if (saved) {
          finished.current = true;
          AsyncStorage.removeItem(draftKey(userId)).catch(() => {});
          setPhase('saved');
          return;
        }
        const draft = deserializeDraft(raw);
        if (draft) dispatch({ type: 'restore', state: draft });
        setPhase('quiz');
      })
      .catch(() => active && setPhase('quiz'));
    return () => {
      active = false;
    };
  }, [userId, hasSavedAnswers]);

  useEffect(() => {
    if (phase !== 'quiz' || !userId || finished.current) return;
    const timer = setTimeout(() => {
      if (!finished.current) AsyncStorage.setItem(draftKey(userId), serializeDraft(state)).catch(() => {});
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state, phase, userId]);

  /** Call after a successful save: stops further writes and deletes the draft. */
  const clearDraft = useCallback(async () => {
    finished.current = true;
    if (userId) await AsyncStorage.removeItem(draftKey(userId)).catch(() => {});
  }, [userId]);

  return { state, dispatch, phase, clearDraft };
}
