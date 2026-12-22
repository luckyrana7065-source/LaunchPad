import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { deserializeDraft, draftKey, serializeDraft } from './draft';
import { initialQuizState, quizReducer } from './reducer';
import type { SavedQuiz } from '../api';
import { newSeed } from './shuffle';

const SAVE_DEBOUNCE_MS = 300;

/**
 * loading: reading the draft and asking the server whether answers are saved.
 * quiz: show the quiz (fresh or restored).
 * saved: the quiz was already submitted; the caller should move on to career paths.
 * error: a retake couldn't load the saved answers (retry with reload).
 */
export type QuizDraftPhase = 'loading' | 'quiz' | 'saved' | 'error';

/**
 * Quiz state in a reducer, mirrored to AsyncStorage per user so closing the
 * app resumes where they left off. Storage failures never block the quiz.
 *
 * Answers already saved on the server win over any local draft: a user who
 * finished the quiz and closed the app before picking a path resumes on
 * career paths instead of answering 14 questions again. Nothing is written
 * until that check is done, so a blank draft can never shadow saved answers.
 */
export function useQuizDraft(
  userId: string | undefined,
  prefillName: string,
  hasSavedAnswers: () => Promise<boolean>,
  /** Retake: start from these saved answers instead of a draft, and keep no draft. */
  loadRetake?: () => Promise<SavedQuiz>,
) {
  const [state, dispatch] = useReducer(quizReducer, prefillName, (name) => initialQuizState(newSeed(), name.slice(0, 80)));
  const [phase, setPhase] = useState<QuizDraftPhase>(userId || loadRetake ? 'loading' : 'quiz');
  const [saved, setSaved] = useState<SavedQuiz | null>(null);
  const [attempt, setAttempt] = useState(0);
  const finished = useRef(!!loadRetake);

  useEffect(() => {
    if (!loadRetake) return;
    let active = true;
    loadRetake()
      .then((s) => {
        if (!active) return;
        setSaved(s);
        dispatch({ type: 'restore', state: { step: 0, answers: s.answers, seed: newSeed() } });
        setPhase('quiz');
      })
      .catch(() => active && setPhase('error'));
    return () => {
      active = false;
    };
  }, [loadRetake, attempt]);

  useEffect(() => {
    if (!userId || loadRetake) return;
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
  }, [userId, hasSavedAnswers, loadRetake]);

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

  const reload = useCallback(() => {
    setPhase('loading');
    setAttempt((n) => n + 1);
  }, []);

  return { state, dispatch, phase, clearDraft, saved, reload };
}
