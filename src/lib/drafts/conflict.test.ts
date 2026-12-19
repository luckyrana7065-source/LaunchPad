import { decideDraft, fnv1a, hashSnapshot, stableStringify, type DraftSnapshot } from './conflict';

const v1: DraftSnapshot = { content: { headline: 'Data Analyst', skills: [{ label: 'Tools', items: ['Excel', 'SQL'] }] }, template: 'classic' };
const phone: DraftSnapshot = { content: { headline: 'Data Analyst', skills: [{ label: 'Tools', items: ['Excel', 'SQL', 'Power BI'] }] }, template: 'classic' };
const laptop: DraftSnapshot = { content: { headline: 'Business Analyst', skills: [{ label: 'Tools', items: ['Excel', 'SQL'] }] }, template: 'classic' };

const T0 = '2026-12-19T09:00:00.000+00:00';
const T1 = '2026-12-19T09:30:00.000+00:00';

const draftOn = (base: DraftSnapshot, baseUpdatedAt: string, snapshot: DraftSnapshot) => ({
  baseUpdatedAt,
  baseHash: hashSnapshot(base),
  snapshot,
});

describe('stableStringify', () => {
  it('ignores key order, as the database reorders JSON keys', () => {
    expect(stableStringify({ b: 1, a: { d: [1, { y: 2, x: 1 }], c: null } })).toBe(stableStringify({ a: { c: null, d: [1, { x: 1, y: 2 }] }, b: 1 }));
  });

  it('keeps array order, which matters on a résumé', () => {
    expect(stableStringify(['a', 'b'])).not.toBe(stableStringify(['b', 'a']));
  });

  it('skips undefined fields like JSON does', () => {
    expect(stableStringify({ a: 1, b: undefined })).toBe('{"a":1}');
    expect(stableStringify(undefined)).toBe('null');
  });
});

describe('hashSnapshot', () => {
  it('is stable and 8 hex digits', () => {
    expect(hashSnapshot(v1)).toMatch(/^[0-9a-f]{8}$/);
    expect(hashSnapshot(v1)).toBe(hashSnapshot(JSON.parse(JSON.stringify(v1))));
    expect(fnv1a('')).toBe('811c9dc5');
  });

  it('changes with the content or the template', () => {
    expect(hashSnapshot(phone)).not.toBe(hashSnapshot(v1));
    expect(hashSnapshot({ ...v1, template: 'modern' })).not.toBe(hashSnapshot(v1));
  });

  it('ignores the ATS score and other fields of the row', () => {
    expect(hashSnapshot({ ...v1, ats_score: 80 } as DraftSnapshot)).toBe(hashSnapshot(v1));
  });
});

describe('decideDraft', () => {
  it('has nothing to do without a draft', () => {
    expect(decideDraft(null, { ...v1, updated_at: T0 })).toBe('none');
  });

  it('applies a draft when only this phone changed', () => {
    expect(decideDraft(draftOn(v1, T0, phone), { ...v1, updated_at: T0 })).toBe('apply');
  });

  it('applies a draft when the server moved on without content changes (a rename, a new target job)', () => {
    expect(decideDraft(draftOn(v1, T0, phone), { ...v1, updated_at: T1 })).toBe('apply');
  });

  it('reports a conflict when the content changed on another device', () => {
    expect(decideDraft(draftOn(v1, T0, phone), { ...laptop, updated_at: T1 })).toBe('conflict');
  });

  it('reports a conflict when only the template changed elsewhere', () => {
    expect(decideDraft(draftOn(v1, T0, phone), { ...v1, template: 'modern', updated_at: T1 })).toBe('conflict');
  });

  it('says "same" when the server already has the draft (it was saved, then the app closed)', () => {
    expect(decideDraft(draftOn(v1, T0, phone), { ...phone, updated_at: T1 })).toBe('same');
  });

  it('says "same" even when the other device made the identical change', () => {
    expect(decideDraft(draftOn(v1, T0, laptop), { ...laptop, updated_at: T1 })).toBe('same');
  });

  it('trusts an unchanged updated_at even if the base fingerprint is unknown', () => {
    expect(decideDraft({ baseUpdatedAt: T0, baseHash: '', snapshot: phone }, { ...v1, updated_at: T0 })).toBe('apply');
  });
});
