import { wordDiff } from './diff';

const show = (before: string, after: string) => wordDiff(before, after).map((p) => `${p.kind[0]}:${p.text}`);

describe('wordDiff', () => {
  it('marks only the words that changed, merging runs', () => {
    expect(show('Made monthly sales reports in Excel', 'Built monthly sales dashboards and reports in MS Excel')).toEqual([
      'r:Made',
      'a:Built',
      's:monthly sales',
      'a:dashboards and',
      's:reports in',
      'a:MS',
      's:Excel',
    ]);
  });

  it('ignores case and trailing punctuation when matching, keeping the new spelling', () => {
    expect(show('built reports, weekly', 'Built reports weekly.')).toEqual(['s:Built reports weekly.']);
  });

  it('handles empty sides', () => {
    expect(wordDiff('', '')).toEqual([]);
    expect(show('', 'New summary here')).toEqual(['a:New summary here']);
    expect(show('Old text', '')).toEqual(['r:Old text']);
  });

  it('falls back to a plain swap for very long texts', () => {
    const long = Array.from({ length: 200 }, (_, i) => `w${i}`).join(' ');
    expect(wordDiff(long, 'short').map((p) => p.kind)).toEqual(['removed', 'added']);
  });
});
