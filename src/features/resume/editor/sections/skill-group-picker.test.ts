import { LIMITS } from '@contracts/resume.ts';
import { canAddSkillGroup, skillGroupOptions } from './skill-group-picker';

describe('skillGroupOptions', () => {
  it('lists every group in order with a short preview of its skills', () => {
    const opts = skillGroupOptions([
      { label: 'Tools', items: ['Premiere Pro', 'CapCut', 'Canva', 'Audition'] },
      { label: ' Soft skills ', items: ['Communication'] },
    ]);
    expect(opts).toEqual([
      { index: 0, label: 'Tools', preview: 'Premiere Pro, CapCut, Canva…', full: false },
      { index: 1, label: 'Soft skills', preview: 'Communication', full: false },
    ]);
  });

  it('gives an unnamed group no label, so the screen can show its fallback name', () => {
    expect(skillGroupOptions([{ label: '  ', items: [] }])[0]).toMatchObject({ label: null, preview: '' });
  });

  it('marks a full group so it cannot be picked', () => {
    const items = Array.from({ length: LIMITS.skillsPerGroup }, (_, i) => `S${i}`);
    expect(skillGroupOptions([{ label: 'Full', items }])[0]?.full).toBe(true);
  });
});

describe('canAddSkillGroup', () => {
  it('allows a new group until the limit', () => {
    const group = { label: 'G', items: [] };
    expect(canAddSkillGroup([])).toBe(true);
    expect(canAddSkillGroup(Array.from({ length: LIMITS.skillGroups }, () => group))).toBe(false);
  });
});
