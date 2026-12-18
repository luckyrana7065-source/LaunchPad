import { completeAnswers } from './fixtures';
import { initialQuizState, quizReducer, type QuizState } from './reducer';
import { LAST_STEP, STEP_IDS } from './steps';

const at = (step: number, answers = completeAnswers()): QuizState => ({ step, direction: 1, seed: 7, answers });

describe('quizReducer', () => {
  it('starts on step 0 with the prefilled name', () => {
    const s = initialQuizState(42, 'Asha');
    expect(s).toMatchObject({ step: 0, seed: 42, direction: 1 });
    expect(s.answers.fullName).toBe('Asha');
  });

  it('patches answers', () => {
    const s = quizReducer(initialQuizState(1), { type: 'patch', patch: { fullName: 'Ravi' } });
    expect(s.answers.fullName).toBe('Ravi');
  });

  it('moves forward only from a valid step', () => {
    const blocked = quizReducer(initialQuizState(1), { type: 'next' });
    expect(blocked.step).toBe(0);
    const moved = quizReducer(initialQuizState(1, 'Ravi'), { type: 'next' });
    expect(moved).toMatchObject({ step: 1, direction: 1 });
  });

  it('does not go past the last step or before the first', () => {
    expect(quizReducer(at(LAST_STEP), { type: 'next' }).step).toBe(LAST_STEP);
    expect(quizReducer(at(0), { type: 'back' }).step).toBe(0);
    expect(quizReducer(at(3), { type: 'back' })).toMatchObject({ step: 2, direction: -1 });
  });

  it('keeps the seed when going back and forth', () => {
    let s = at(7);
    s = quizReducer(s, { type: 'back' });
    s = quizReducer(s, { type: 'next' });
    expect(s.seed).toBe(7);
  });

  it('skips optional steps and clears their answers', () => {
    const s = quizReducer(at(STEP_IDS.indexOf('salary')), { type: 'skip' });
    expect(s.step).toBe(STEP_IDS.indexOf('salary') + 1);
    expect(s.answers.expectedSalary).toBeNull();
  });

  it('refuses to skip required steps', () => {
    const step = STEP_IDS.indexOf('status');
    const s = quizReducer(at(step, completeAnswers({ currentStatus: null })), { type: 'skip' });
    expect(s.step).toBe(step);
  });

  it('ranks work values by tap order, removes on second tap, caps at 3', () => {
    let s = at(7, completeAnswers({ workValues: [] }));
    s = quizReducer(s, { type: 'toggleWorkValue', id: 'growth' });
    s = quizReducer(s, { type: 'toggleWorkValue', id: 'salary' });
    s = quizReducer(s, { type: 'toggleWorkValue', id: 'remote' });
    s = quizReducer(s, { type: 'toggleWorkValue', id: 'prestige' });
    expect(s.answers.workValues).toEqual(['growth', 'salary', 'remote']);
    s = quizReducer(s, { type: 'toggleWorkValue', id: 'growth' });
    expect(s.answers.workValues).toEqual(['salary', 'remote']);
  });

  it('caps interested roles at 10', () => {
    let s = at(8, completeAnswers({ interestedRoleIds: [] }));
    for (let i = 0; i < 12; i++) s = quizReducer(s, { type: 'toggleRole', id: `role-${i}` });
    expect(s.answers.interestedRoleIds).toHaveLength(10);
    s = quizReducer(s, { type: 'toggleRole', id: 'role-0' });
    expect(s.answers.interestedRoleIds).not.toContain('role-0');
  });

  it('restores a draft but never lands past an incomplete step', () => {
    const answers = completeAnswers({ workValues: [] });
    const s = quizReducer(initialQuizState(1), { type: 'restore', state: { step: 12, seed: 99, answers } });
    expect(s.step).toBe(STEP_IDS.indexOf('values'));
    expect(s.seed).toBe(99);
    const ok = quizReducer(initialQuizState(1), { type: 'restore', state: { step: 99, seed: 5, answers: completeAnswers() } });
    expect(ok.step).toBe(LAST_STEP);
  });
});
