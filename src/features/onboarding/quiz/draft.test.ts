import { completeAnswers } from './fixtures';
import { deserializeDraft, draftKey, DRAFT_MAX_AGE_MS, serializeDraft } from './draft';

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
