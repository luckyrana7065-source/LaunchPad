import { familyLabel, formatLpa, humanizeSlug } from './format';

describe('formatLpa', () => {
  it('formats ranges in lakhs per annum', () => {
    expect(formatLpa(400000, 700000)).toBe('₹4–7 LPA');
    expect(formatLpa(350000, 800000)).toBe('₹3.5–8 LPA');
    expect(formatLpa(700000, 1400000)).toBe('₹7–14 LPA');
    expect(formatLpa(500000, 500000)).toBe('₹5 LPA');
  });
  it('handles missing ends', () => {
    expect(formatLpa(400000, null)).toBe('₹4+ LPA');
    expect(formatLpa(null, 700000)).toBe('Up to ₹7 LPA');
    expect(formatLpa(null, null)).toBeNull();
  });
});

describe('humanizeSlug / familyLabel', () => {
  it('makes slugs readable', () => {
    expect(humanizeSlug('power-bi')).toBe('Power BI');
    expect(humanizeSlug('sql')).toBe('SQL');
    expect(humanizeSlug('user-research')).toBe('User Research');
    expect(humanizeSlug('rust~123')).toBe('Rust');
  });
  it('labels families', () => {
    expect(familyLabel('ai')).toBe('AI & ML');
    expect(familyLabel('data')).toBe('Data');
    expect(familyLabel('cyber-security')).toBe('Cyber Security');
  });
});
