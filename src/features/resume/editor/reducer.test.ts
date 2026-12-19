import { EMPTY_RESUME, LIMITS, ResumeContentSchema, type ResumeContent } from '@contracts/resume.ts';
import { canAdd, canAddBullet, editorReducer, moveInArray, type EditorAction } from './reducer';

const run = (actions: EditorAction[], start: ResumeContent = EMPTY_RESUME) => actions.reduce(editorReducer, start);

describe('editorReducer', () => {
  it('never mutates the previous state', () => {
    const frozen = JSON.parse(JSON.stringify(EMPTY_RESUME));
    run([{ type: 'addItem', section: 'experience' }, { type: 'setText', field: 'headline', value: 'Analyst' }]);
    expect(EMPTY_RESUME).toEqual(frozen);
  });

  it('sets contact and text fields, clipped to the limits', () => {
    const c = run([
      { type: 'setContact', field: 'fullName', value: 'Asha Verma' },
      { type: 'setContact', field: 'phone', value: '9'.repeat(100) },
      { type: 'setText', field: 'summary', value: 'x'.repeat(LIMITS.summary + 50) },
    ]);
    expect(c.contact.fullName).toBe('Asha Verma');
    expect(c.contact.phone).toHaveLength(40);
    expect(c.summary).toHaveLength(LIMITS.summary);
    expect(ResumeContentSchema.safeParse(c).success).toBe(true);
  });

  it('adds, updates and removes items', () => {
    let c = run([{ type: 'addItem', section: 'experience' }, { type: 'addItem', section: 'experience' }]);
    expect(c.experience).toHaveLength(2);
    expect(c.experience[0].bullets).toEqual(['']);
    c = editorReducer(c, { type: 'updateItem', section: 'experience', index: 1, patch: { title: 'Intern', endDate: null } });
    expect(c.experience[1]).toMatchObject({ title: 'Intern', endDate: null });
    c = editorReducer(c, { type: 'removeItem', section: 'experience', index: 0 });
    expect(c.experience).toHaveLength(1);
    expect(c.experience[0].title).toBe('Intern');
  });

  it('ignores out-of-range indexes', () => {
    const c = run([{ type: 'addItem', section: 'projects' }]);
    expect(editorReducer(c, { type: 'removeItem', section: 'projects', index: 5 })).toBe(c);
    expect(editorReducer(c, { type: 'updateItem', section: 'projects', index: -1, patch: { name: 'x' } })).toBe(c);
    expect(editorReducer(c, { type: 'setBullet', section: 'projects', index: 0, bullet: 9, value: 'x' })).toBe(c);
    expect(editorReducer(c, { type: 'moveItem', section: 'projects', from: 0, to: 3 })).toBe(c);
  });

  it('handles contact links as a list section', () => {
    let c = run([{ type: 'addItem', section: 'links' }]);
    c = editorReducer(c, { type: 'updateItem', section: 'links', index: 0, patch: { label: 'GitHub', url: 'https://github.com/asha' } });
    expect(c.contact.links).toEqual([{ label: 'GitHub', url: 'https://github.com/asha' }]);
  });

  it('reorders items and bullets', () => {
    let c = run([
      { type: 'addItem', section: 'education' },
      { type: 'updateItem', section: 'education', index: 0, patch: { institution: 'A' } },
      { type: 'addItem', section: 'education' },
      { type: 'updateItem', section: 'education', index: 1, patch: { institution: 'B' } },
      { type: 'moveItem', section: 'education', from: 1, to: 0 },
    ]);
    expect(c.education.map((e) => e.institution)).toEqual(['B', 'A']);

    c = run(
      [
        { type: 'addItem', section: 'experience' },
        { type: 'setBullet', section: 'experience', index: 0, bullet: 0, value: 'one' },
        { type: 'addBullet', section: 'experience', index: 0, value: 'two' },
        { type: 'moveBullet', section: 'experience', index: 0, from: 1, to: 0 },
      ],
      c,
    );
    expect(c.experience[0].bullets).toEqual(['two', 'one']);
    c = editorReducer(c, { type: 'removeBullet', section: 'experience', index: 0, bullet: 0 });
    expect(c.experience[0].bullets).toEqual(['one']);
  });

  it('respects item limits', () => {
    let c = EMPTY_RESUME;
    for (let i = 0; i < LIMITS.experience + 3; i++) c = editorReducer(c, { type: 'addItem', section: 'experience' });
    expect(c.experience).toHaveLength(LIMITS.experience);
    expect(canAdd(c, 'experience')).toBe(false);
    for (let i = 0; i < LIMITS.links + 2; i++) c = editorReducer(c, { type: 'addItem', section: 'links' });
    expect(c.contact.links).toHaveLength(LIMITS.links);
    for (let i = 0; i < LIMITS.languages + 2; i++) c = editorReducer(c, { type: 'addString', section: 'languages', value: `L${i}` });
    expect(c.languages).toHaveLength(LIMITS.languages);
    expect(ResumeContentSchema.safeParse(c).success).toBe(true);
  });

  it('respects the bullet limit and bullet length', () => {
    let c = run([{ type: 'addItem', section: 'projects' }]);
    for (let i = 0; i < 20; i++) c = editorReducer(c, { type: 'addBullet', section: 'projects', index: 0, value: 'y'.repeat(500) });
    expect(c.projects[0].bullets).toHaveLength(LIMITS.bulletsPerItem);
    expect(c.projects[0].bullets[1]).toHaveLength(LIMITS.bullet);
    expect(canAddBullet(c, 'projects', 0)).toBe(false);
    expect(canAddBullet(c, 'projects', 4)).toBe(false);
  });

  it('edits string lists', () => {
    let c = run([
      { type: 'addString', section: 'achievements', value: 'Won a hackathon' },
      { type: 'addString', section: 'achievements' },
      { type: 'setString', section: 'achievements', index: 1, value: 'Top 5% in JEE' },
      { type: 'moveString', section: 'achievements', from: 1, to: 0 },
    ]);
    expect(c.achievements).toEqual(['Top 5% in JEE', 'Won a hackathon']);
    c = editorReducer(c, { type: 'removeString', section: 'achievements', index: 0 });
    expect(c.achievements).toEqual(['Won a hackathon']);
  });

  it('adds skills without duplicates and within the group limit', () => {
    let c = run([{ type: 'addItem', section: 'skills' }]);
    c = editorReducer(c, { type: 'addSkill', group: 0, value: ' Python ' });
    c = editorReducer(c, { type: 'addSkill', group: 0, value: 'python' });
    c = editorReducer(c, { type: 'addSkill', group: 0, value: '   ' });
    expect(c.skills[0].items).toEqual(['Python']);
    for (let i = 0; i < 40; i++) c = editorReducer(c, { type: 'addSkill', group: 0, value: `S${i}` });
    expect(c.skills[0].items).toHaveLength(LIMITS.skillsPerGroup);
    c = editorReducer(c, { type: 'removeSkill', group: 0, skill: 0 });
    expect(c.skills[0].items).not.toContain('Python');
  });

  it('adds missing keywords to a skills group, creating one if needed', () => {
    let c = editorReducer(EMPTY_RESUME, { type: 'addKeywords', keywords: ['SQL', 'Excel', 'sql', ''] });
    expect(c.skills).toEqual([{ label: 'Skills', items: ['SQL', 'Excel'] }]);
    c = editorReducer(c, { type: 'addKeywords', keywords: ['Excel', 'Power BI'] });
    expect(c.skills[0].items).toEqual(['SQL', 'Excel', 'Power BI']);
  });

  it('adds a new skills group with a keyword, skipping skills already listed', () => {
    let c = editorReducer(EMPTY_RESUME, { type: 'addKeywords', keywords: ['SQL'] });
    c = editorReducer(c, { type: 'addSkillGroup', label: ' Other skills ', items: ['Tableau', 'sql', 'tableau', ' '] });
    expect(c.skills).toEqual([
      { label: 'Skills', items: ['SQL'] },
      { label: 'Other skills', items: ['Tableau'] },
    ]);
    // Every skill already there: nothing changes.
    expect(editorReducer(c, { type: 'addSkillGroup', label: 'Again', items: ['SQL'] })).toBe(c);
    // An empty group is still allowed when asked for with no items.
    expect(editorReducer(c, { type: 'addSkillGroup', label: 'Empty', items: [] }).skills).toHaveLength(3);
    expect(ResumeContentSchema.safeParse(c).success).toBe(true);
  });

  it('stops adding skills groups at the limit', () => {
    let c = EMPTY_RESUME;
    for (let i = 0; i < LIMITS.skillGroups + 2; i++) c = editorReducer(c, { type: 'addSkillGroup', label: `G${i}`, items: [`Skill ${i}`] });
    expect(c.skills).toHaveLength(LIMITS.skillGroups);
  });

  it('adds a contact link, filling an empty row first and never twice', () => {
    let c = run([{ type: 'addItem', section: 'links' }]);
    expect(c.contact.links).toEqual([{ label: '', url: '' }]);
    c = editorReducer(c, { type: 'addLink', label: 'LinkedIn', url: 'https://www.linkedin.com/in/asha' });
    expect(c.contact.links).toEqual([{ label: 'LinkedIn', url: 'https://www.linkedin.com/in/asha' }]);
    expect(editorReducer(c, { type: 'addLink', label: 'LinkedIn', url: 'linkedin.com/in/asha/' })).toBe(c);
    expect(editorReducer(c, { type: 'addLink', label: 'GitHub', url: '  ' })).toBe(c);
    c = editorReducer(c, { type: 'addLink', label: 'GitHub', url: 'https://github.com/asha' });
    expect(c.contact.links.map((l) => l.label)).toEqual(['LinkedIn', 'GitHub']);
    expect(ResumeContentSchema.safeParse(c).success).toBe(true);
  });

  it('stops adding links at the limit and clips long ones', () => {
    let c = EMPTY_RESUME;
    for (let i = 0; i < LIMITS.links + 2; i++) c = editorReducer(c, { type: 'addLink', label: `Site ${i}`, url: `https://site${i}.com/${'x'.repeat(400)}` });
    expect(c.contact.links).toHaveLength(LIMITS.links);
    expect(c.contact.links[0].url).toHaveLength(LIMITS.textMedium);
    expect(ResumeContentSchema.safeParse(c).success).toBe(true);
  });

  it('moveInArray returns the same array for no-ops', () => {
    const xs = [1, 2, 3];
    expect(moveInArray(xs, 1, 1)).toBe(xs);
    expect(moveInArray(xs, 0, 2)).toEqual([2, 3, 1]);
  });
});

/** Drag-to-reorder sends one move from the start slot to the drop slot, often several places away. */
describe('moves from drag and drop', () => {
  const titled = (...titles: string[]): ResumeContent =>
    titles.reduce<ResumeContent>(
      (c, title, i) =>
        run([
          { type: 'addItem', section: 'experience' },
          { type: 'updateItem', section: 'experience', index: i, patch: { title } },
        ], c),
      EMPTY_RESUME,
    );

  it('moves an item several places down or up in one action', () => {
    const c = titled('A', 'B', 'C', 'D');
    const titles = (x: ResumeContent) => x.experience.map((e) => e.title);
    expect(titles(editorReducer(c, { type: 'moveItem', section: 'experience', from: 0, to: 3 }))).toEqual(['B', 'C', 'D', 'A']);
    expect(titles(editorReducer(c, { type: 'moveItem', section: 'experience', from: 3, to: 1 }))).toEqual(['A', 'D', 'B', 'C']);
  });

  it('ignores a drop where it started and out-of-range indexes', () => {
    const c = titled('A', 'B');
    expect(editorReducer(c, { type: 'moveItem', section: 'experience', from: 1, to: 1 })).toBe(c);
    expect(editorReducer(c, { type: 'moveItem', section: 'experience', from: 0, to: 2 })).toBe(c);
    expect(editorReducer(c, { type: 'moveItem', section: 'experience', from: -1, to: 0 })).toBe(c);
  });

  it('moves bullets inside one item only', () => {
    let c = titled('A', 'B');
    c = run([
      { type: 'setBullet', section: 'experience', index: 0, bullet: 0, value: 'one' },
      { type: 'addBullet', section: 'experience', index: 0, value: 'two' },
      { type: 'addBullet', section: 'experience', index: 0, value: 'three' },
      { type: 'setBullet', section: 'experience', index: 1, bullet: 0, value: 'other' },
    ], c);
    const moved = editorReducer(c, { type: 'moveBullet', section: 'experience', index: 0, from: 2, to: 0 });
    expect(moved.experience[0].bullets).toEqual(['three', 'one', 'two']);
    expect(moved.experience[1]).toBe(c.experience[1]);
    expect(editorReducer(c, { type: 'moveBullet', section: 'experience', index: 0, from: 0, to: 3 })).toBe(c);
    expect(editorReducer(c, { type: 'moveBullet', section: 'experience', index: 5, from: 0, to: 1 })).toBe(c);
  });

  it('moves strings, skill groups, education and certifications', () => {
    const c = run([
      { type: 'addString', section: 'languages', value: 'Hindi' },
      { type: 'addString', section: 'languages', value: 'English' },
      { type: 'addString', section: 'languages', value: 'Tamil' },
      { type: 'addItem', section: 'skills' },
      { type: 'addItem', section: 'skills' },
      { type: 'updateItem', section: 'skills', index: 1, patch: { label: 'Tools' } },
      { type: 'addItem', section: 'certifications' },
      { type: 'addItem', section: 'certifications' },
      { type: 'updateItem', section: 'certifications', index: 0, patch: { name: 'SQL basics' } },
    ]);
    expect(editorReducer(c, { type: 'moveString', section: 'languages', from: 0, to: 2 }).languages).toEqual(['English', 'Tamil', 'Hindi']);
    expect(editorReducer(c, { type: 'moveItem', section: 'skills', from: 1, to: 0 }).skills[0].label).toBe('Tools');
    expect(editorReducer(c, { type: 'moveItem', section: 'certifications', from: 0, to: 1 }).certifications[1].name).toBe('SQL basics');
    expect(ResumeContentSchema.safeParse(editorReducer(c, { type: 'moveString', section: 'languages', from: 2, to: 0 })).success).toBe(true);
  });
});
