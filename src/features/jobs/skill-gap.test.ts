import type { JobFitResult } from '@contracts/job';
import { gapSkills, learnUrl, MAX_GAP_SKILLS } from './skill-gap';

const fit = (required: string[], preferred: string[]): JobFitResult => ({
  score: 50,
  components: { requiredSkills: 0, preferredSkills: 0, experience: 1, role: 1, education: 1, keywords: 1, location: 1 },
  matchedSkills: [],
  missingRequiredSkills: required,
  missingPreferredSkills: preferred,
  knockouts: [],
  formulaVersion: 1,
});

describe('gapSkills', () => {
  it('lists missing must-haves first, then nice-to-haves, capped', () => {
    expect(gapSkills(fit(['SQL'], ['Python']))).toEqual([
      { name: 'SQL', required: true },
      { name: 'Python', required: false },
    ]);
    expect(gapSkills(fit(['a', 'b', 'c', 'd', 'e'], ['f', 'g', 'h'])).length).toBe(MAX_GAP_SKILLS);
    expect(gapSkills(null)).toEqual([]);
  });
});

describe('learnUrl', () => {
  it('searches for beginner lessons, safely encoded', () => {
    expect(learnUrl(' C++ ')).toBe('https://www.youtube.com/results?search_query=C%2B%2B%20tutorial%20for%20beginners');
  });
});
