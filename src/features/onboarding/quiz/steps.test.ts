import { EMPTY_ANSWERS, INTEREST_CARDS } from '../types';
import { completeAnswers } from './fixtures';
import { clearedFieldsFor, firstInvalidStep, isOptional, isStepValid, STEP_COUNT, STEP_IDS } from './steps';

describe('steps', () => {
  it('has the 14 questions in order', () => {
    expect(STEP_COUNT).toBe(14);
    expect(STEP_IDS[0]).toBe('name');
    expect(STEP_IDS[13]).toBe('resume');
  });

  it('accepts a complete quiz on every step', () => {
    const a = completeAnswers();
    for (const s of STEP_IDS) expect([s, isStepValid(s, a)]).toEqual([s, true]);
    expect(firstInvalidStep(a)).toBeNull();
  });

  it('treats optional steps as valid when empty', () => {
    for (const s of STEP_IDS.filter(isOptional)) expect([s, isStepValid(s, EMPTY_ANSWERS)]).toEqual([s, true]);
  });

  it('requires the required steps', () => {
    for (const s of ['name', 'status', 'education', 'experience', 'interests', 'values', 'time', 'resume'] as const) {
      expect([s, isStepValid(s, EMPTY_ANSWERS)]).toEqual([s, false]);
    }
    expect(firstInvalidStep(EMPTY_ANSWERS)).toBe(0);
  });

  it('validates names', () => {
    expect(isStepValid('name', completeAnswers({ fullName: '   ' }))).toBe(false);
    expect(isStepValid('name', completeAnswers({ fullName: 'R2D2' }))).toBe(false);
    expect(isStepValid('name', completeAnswers({ fullName: 'Ñandú O’Brien'.replace('’', "'") }))).toBe(true);
    expect(isStepValid('name', completeAnswers({ fullName: 'प्रिया' }))).toBe(true);
  });

  it('needs every interest card answered', () => {
    const swipes = { ...completeAnswers().riasecSwipes };
    delete swipes[INTEREST_CARDS[5].id];
    expect(isStepValid('interests', completeAnswers({ riasecSwipes: swipes }))).toBe(false);
  });

  it('allows 1 to 3 work values', () => {
    expect(isStepValid('values', completeAnswers({ workValues: [] }))).toBe(false);
    expect(isStepValid('values', completeAnswers({ workValues: ['salary'] }))).toBe(true);
    expect(isStepValid('values', completeAnswers({ workValues: ['salary', 'growth', 'remote', 'prestige'] }))).toBe(false);
  });

  it('limits text lengths and the year range', () => {
    expect(isStepValid('education', completeAnswers({ fieldOfStudy: 'x'.repeat(121) }))).toBe(false);
    expect(isStepValid('location', completeAnswers({ preferredCity: 'x'.repeat(121) }))).toBe(false);
    expect(isStepValid('graduation', completeAnswers({ graduationYear: 1900 }))).toBe(false);
  });

  it('clears only the skipped step’s fields', () => {
    expect(clearedFieldsFor('location')).toEqual({ preferredCity: '', openToRelocate: null, remotePreferred: null });
    expect(clearedFieldsFor('salary')).toEqual({ expectedSalary: null });
    expect(clearedFieldsFor('name')).toEqual({});
  });
});
