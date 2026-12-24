import { completeAnswers } from './fixtures';
import { deserializeDraft, draftKey, DRAFT_MAX_AGE_MS, openQuiz, OPEN_WAIT_MS, serializeDraft, type Draft } from './draft';

const NOW = 1_800_000_000_000;

describe('draft', () => {
  const draft = { step: 6, seed: 1234, answers: completeAnswers() };

  it('round-trips', () => {
    expect(deserializeDraft(serializeDraft(draft, NOW), NOW)).toEqual(draft);
  });

  it('keys drafts by user', () => {
    expect(draftKey('u1')).not.toBe(draftKey('u2'));
    expect(draftKey('u1')).toContain('u1');
  });

  it('rejects empty, corrupt and foreign JSON', () => {
    expect(deserializeDraft(null, NOW)).toBeNull();
    expect(deserializeDraft('', NOW)).toBeNull();
    expect(deserializeDraft('{not json', NOW)).toBeNull();
    expect(deserializeDraft('{"hello":1}', NOW)).toBeNull();
    expect(deserializeDraft('[]', NOW)).toBeNull();
  });

  it('rejects drafts with wrong enums, types or steps', () => {
    const bad = (patch: object) => {
      const json = JSON.parse(serializeDraft(draft, NOW));
      return deserializeDraft(JSON.stringify({ ...json, ...patch }), NOW);
    };
    expect(bad({ version: 0 })).toBeNull();
    expect(bad({ step: 14 })).toBeNull();
    expect(bad({ step: -1 })).toBeNull();
    expect(bad({ answers: { ...draft.answers, currentStatus: 'astronaut' } })).toBeNull();
    expect(bad({ answers: { ...draft.answers, dailyMinutes: 15 } })).toBeNull();
    expect(bad({ answers: { ...draft.answers, riasecSwipes: { zz: 1 } } })).toBeNull();
    expect(bad({ answers: { ...draft.answers, riasecSwipes: { r1: 5 } } })).toBeNull();
    expect(bad({ answers: { ...draft.answers, workValues: ['salary', 'nap time'] } })).toBeNull();
    const { fullName: _omit, ...missing } = draft.answers;
    expect(bad({ answers: missing })).toBeNull();
  });

  it('accepts a half-typed name (the step itself validates it)', () => {
    const d = { ...draft, answers: completeAnswers({ fullName: 'A1' }) };
    expect(deserializeDraft(serializeDraft(d, NOW), NOW)?.answers.fullName).toBe('A1');
  });

  it('drops drafts that are too old or from the future', () => {
    expect(deserializeDraft(serializeDraft(draft, NOW - DRAFT_MAX_AGE_MS - 1), NOW)).toBeNull();
    expect(deserializeDraft(serializeDraft(draft, NOW + 3_600_000), NOW)).toBeNull();
  });
});

describe('opening the quiz', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const draft: Draft = { step: 6, seed: 1234, answers: completeAnswers() };
  const never = new Promise<never>(() => {});
  /** What the person saw, in order, after `ms`. */
  const seen = async (opts: { draft?: Draft | null; saved: Promise<boolean> }, ms = 0) => {
    const steps: unknown[] = [];
    openQuiz({ draft: Promise.resolve(opts.draft ?? null), hasSavedAnswers: opts.saved, onOpen: (d) => steps.push(d ?? 'blank'), onSaved: () => steps.push('career paths') });
    await jest.advanceTimersByTimeAsync(ms);
    return steps;
  };
  const after = (ms: number, saved: boolean) => new Promise<boolean>((r) => setTimeout(() => r(saved), ms));

  it('goes on to career paths when the answers are already saved', async () => {
    expect(await seen({ saved: Promise.resolve(true) })).toEqual(['career paths']);
  });

  it('opens blank, or where they left off, when nothing is saved', async () => {
    expect(await seen({ saved: Promise.resolve(false) })).toEqual(['blank']);
    expect(await seen({ draft, saved: Promise.resolve(false) })).toEqual([draft]);
  });

  it('opens a draft at once, without waiting for the network', async () => {
    expect(await seen({ draft, saved: never })).toEqual([draft]);
  });

  it('without a draft, waits a few seconds and no longer', async () => {
    expect(await seen({ saved: never }, OPEN_WAIT_MS - 1)).toEqual([]);
    expect(await seen({ saved: never }, OPEN_WAIT_MS)).toEqual(['blank']);
  });

  it('still moves on when the network answers late that they are saved', async () => {
    expect(await seen({ saved: after(12_000, true) }, 12_000)).toEqual(['blank', 'career paths']);
    expect(await seen({ saved: after(12_000, false) }, 12_000)).toEqual(['blank']);
  });

  it('opens when the check or the phone’s storage fails', async () => {
    const steps: unknown[] = [];
    openQuiz({ draft: Promise.reject(new Error('storage')), hasSavedAnswers: Promise.reject(new Error('offline')), onOpen: (d) => steps.push(d), onSaved: () => steps.push('saved') });
    await jest.advanceTimersByTimeAsync(0);
    expect(steps).toEqual([null]);
  });

  it('does nothing after the screen has gone', async () => {
    const onOpen = jest.fn();
    openQuiz({ draft: Promise.resolve(draft), hasSavedAnswers: Promise.resolve(true), onOpen, onSaved: onOpen })();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(onOpen).not.toHaveBeenCalled();
  });
});
