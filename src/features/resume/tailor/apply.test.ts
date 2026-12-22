import type { TailorChange } from '@contracts/ai-api.ts';
import { STRONG_ANALYST } from '../ats/fixtures';
import { applyTailorChanges, changeOwner, tailoredTitle } from './apply';

const R = STRONG_ANALYST;
const firstBullet = R.experience[0].bullets[0];
const CHANGES: TailorChange[] = [
  { kind: 'summary', original: R.summary, improved: 'A new summary for this job.', why: 'x' },
  { kind: 'bullet', section: 'experience', item: 0, bullet: 0, original: firstBullet, improved: 'A tailored first bullet', why: 'y' },
];

describe('applyTailorChanges', () => {
  it('applies only accepted changes and never mutates the input', () => {
    const out = applyTailorChanges(R, CHANGES, new Set([1]));
    expect(out.summary).toBe(R.summary);
    expect(out.experience[0].bullets[0]).toBe('A tailored first bullet');
    expect(out.experience[0].bullets.slice(1)).toEqual(R.experience[0].bullets.slice(1));
    expect(R.experience[0].bullets[0]).toBe(firstBullet);
  });

  it('applies everything when all are accepted', () => {
    const out = applyTailorChanges(R, CHANGES, new Set([0, 1]));
    expect(out.summary).toBe('A new summary for this job.');
  });

  it('skips a change whose original no longer matches the résumé', () => {
    const edited = { ...R, experience: [{ ...R.experience[0], bullets: ['Rewritten by hand', ...R.experience[0].bullets.slice(1)] }, ...R.experience.slice(1)] };
    expect(applyTailorChanges(edited, CHANGES, new Set([1])).experience[0].bullets[0]).toBe('Rewritten by hand');
  });

  it('ignores a change pointing past the end of a list', () => {
    const bad: TailorChange = { kind: 'bullet', section: 'projects', item: 99, bullet: 0, original: 'x', improved: 'y', why: '' };
    expect(applyTailorChanges(R, [bad], new Set([0]))).toBe(R);
  });
});

describe('tailoredTitle', () => {
  it('names the job and company within the title limit', () => {
    expect(tailoredTitle({ title: 'Junior Data Analyst', company_name: 'Kavya Retail' })).toBe('Junior Data Analyst – Kavya Retail');
    expect(tailoredTitle({ title: '  Analyst ', company_name: null })).toBe('Analyst');
    const long = tailoredTitle({ title: 'A'.repeat(70), company_name: 'B'.repeat(30) });
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('changeOwner', () => {
  it('names the role or project a bullet belongs to', () => {
    expect(changeOwner(R, CHANGES[0])).toBeNull();
    expect(changeOwner(R, CHANGES[1])).toBe(`${R.experience[0].title} · ${R.experience[0].company}`);
  });
});
