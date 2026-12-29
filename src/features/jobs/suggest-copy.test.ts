import { reasonText, suggestionReasons, WHY_REASONS } from './suggest-copy';

describe('reasonText', () => {
  it('says every kind of reason in words', () => {
    expect(reasonText({ kind: 'goal' })).toBe('Matches your goal');
    expect(reasonText({ kind: 'role', role: 'Business Analyst' })).toBe('Close to Business Analyst');
    expect(reasonText({ kind: 'skills', matched: ['SQL'], count: 1 })).toBe('You have SQL');
    expect(reasonText({ kind: 'skills', matched: ['SQL', 'Excel'], count: 2 })).toBe('You have SQL and Excel');
    expect(reasonText({ kind: 'skills', matched: ['SQL', 'Excel'], count: 3 })).toBe('You have SQL, Excel and 1 more');
    expect(reasonText({ kind: 'experience', years: 0.5 })).toBe('Open to freshers');
    expect(reasonText({ kind: 'experience', years: 3 })).toBe('Fits your 3 years');
    expect(reasonText({ kind: 'remote' })).toBe('Remote');
    // The card already shows the city: the reason says it is theirs.
    expect(reasonText({ kind: 'city', city: 'Pune' })).toBe('In your city');
  });
});

describe('suggestionReasons', () => {
  it('gives each reason on its own, most telling first, at most three', () => {
    const reasons = suggestionReasons([
      { kind: 'goal' },
      { kind: 'skills', matched: ['SQL', 'Excel'], count: 2 },
      { kind: 'experience', years: 1 },
      { kind: 'city', city: 'Pune' },
    ]);
    expect(reasons).toEqual(['Matches your goal', 'You have SQL and Excel', 'Fits your 1 year']);
    expect(reasons).toHaveLength(WHY_REASONS);
  });

  it('gives nothing when there is no reason', () => {
    expect(suggestionReasons([])).toEqual([]);
  });
});
