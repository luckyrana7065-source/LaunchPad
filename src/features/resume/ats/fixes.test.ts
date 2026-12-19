import { EMPTY_RESUME, LIMITS, type ResumeContent, type ResumeSkillGroup } from '@contracts/resume.ts';
import { editorReducer } from '../editor/reducer';
import { STRONG_ANALYST, STRONG_FRESHER, WEAK_RESUME } from './fixtures';
import {
  canAddLink,
  fieldText,
  findGaps,
  fixActionKind,
  fixesInPlace,
  fixSection,
  locatePlaceholder,
  OTHER_GROUP_LABEL,
  profileLinkFromInput,
  sameTextField,
  skillGroupChoices,
  skillKind,
  suggestLinkKind,
  suggestSkillGroup,
} from './fixes';
import { scoreResume } from './score';
import type { AtsFixAction } from './types';

beforeAll(() => {
  jest.useFakeTimers({ now: new Date('2026-12-15T00:00:00Z') });
});
afterAll(() => {
  jest.useRealTimers();
});

const clone = (r: ResumeContent): ResumeContent => structuredClone(r);

function withGaps(): ResumeContent {
  const r = clone(STRONG_FRESHER);
  r.summary = 'Fresher who cut load time by [X]% for [number] users.';
  r.experience = [];
  r.projects[0].bullets = ['Built a dashboard used by [number] students across campus clubs', 'Wrote tests for every screen'];
  r.achievements = ['Won [prize] at a hackathon'];
  return r;
}

describe('fix descriptors', () => {
  it('map every kind to one action', () => {
    const cases: [AtsFixAction, string][] = [
      [{ kind: 'add_keywords', keywords: ['SQL'] }, 'add_keyword'],
      [{ kind: 'add_keywords', keywords: ['SQL', 'Excel'] }, 'go_to_section'],
      [{ kind: 'add_link', suggested: 'linkedin' }, 'add_link'],
      [{ kind: 'fill_placeholder', field: { section: 'summary' }, placeholder: '[X]', start: 0, end: 3 }, 'fill_placeholder'],
      [{ kind: 'rewrite_bullets', section: 'projects', index: 0 }, 'improve_bullets'],
      [{ kind: 'write_summary' }, 'write_summary'],
      [{ kind: 'edit_section', section: 'education' }, 'go_to_section'],
    ];
    for (const [fix, kind] of cases) expect(fixActionKind(fix)).toBe(kind);
  });

  it('only keyword and link fixes change the résumé in place', () => {
    expect(fixesInPlace({ kind: 'add_keywords', keywords: ['SQL'] })).toBe(true);
    expect(fixesInPlace({ kind: 'add_link', suggested: 'github' })).toBe(true);
    expect(fixesInPlace({ kind: 'add_keywords', keywords: ['SQL', 'Excel'] })).toBe(false);
    expect(fixesInPlace({ kind: 'edit_section', section: 'skills' })).toBe(false);
  });

  it('point at the section they open', () => {
    expect(fixSection({ kind: 'edit_section', section: 'headline' })).toBe('summary');
    expect(fixSection({ kind: 'add_link', suggested: 'linkedin' })).toBe('contact');
    expect(fixSection({ kind: 'fill_placeholder', field: { section: 'achievements', index: 0 }, placeholder: '[x]', start: 0, end: 3 })).toBe('achievements');
    expect(fixSection({ kind: 'add_keywords', keywords: [] })).toBe('skills');
  });

  it('are plain data (survive a JSON round trip)', () => {
    for (const c of scoreResume(withGaps(), { targetKeywords: ['SQL', 'Tableau'] }).checks) {
      if (c.fix) expect(JSON.parse(JSON.stringify(c.fix))).toEqual(c.fix);
    }
  });

  it('every failing check offers a fix, passed checks none', () => {
    const report = scoreResume(WEAK_RESUME, { targetKeywords: ['SQL', 'Excel', 'Power BI'] });
    for (const c of report.checks) {
      if (c.passed) expect(c.fix).toBeNull();
    }
    expect(report.checks.filter((c) => !c.passed && c.fix).length).toBeGreaterThan(5);
  });
});

describe('score engine fixes', () => {
  it('a missing link gets an "add link" fix, GitHub for coders and LinkedIn otherwise', () => {
    const coder = clone(STRONG_FRESHER);
    coder.contact.links = [];
    expect(scoreResume(coder).checks.find((c) => c.id === 'contact.links')?.fix).toEqual({ kind: 'add_link', suggested: 'github' });
    const analyst = clone(STRONG_ANALYST);
    analyst.contact.links = [];
    analyst.skills = [{ label: 'Tools', items: ['Excel', 'Power BI', 'Tableau'] }];
    analyst.projects = [];
    analyst.headline = 'Data Analyst';
    expect(scoreResume(analyst).checks.find((c) => c.id === 'contact.links')?.fix).toEqual({ kind: 'add_link', suggested: 'linkedin' });
  });

  it('a full link list sends the user to Contact instead', () => {
    const r = clone(STRONG_FRESHER);
    r.contact.links = Array.from({ length: LIMITS.links }, () => ({ label: 'Site', url: '' }));
    r.contact.links = r.contact.links.map((l) => ({ ...l, url: 'x' }));
    expect(canAddLink(r)).toBe(false);
    expect(scoreResume(r).checks.find((c) => c.id === 'contact.links')?.fix).toEqual({ kind: 'edit_section', section: 'contact' });
  });

  it('bullets without numbers but with a placeholder: the fix is to fill it in', () => {
    const report = scoreResume(withGaps());
    const metrics = report.checks.find((c) => c.id === 'bullets.metrics');
    expect(metrics?.passed).toBe(false);
    expect(metrics?.fix).toEqual({
      kind: 'fill_placeholder',
      field: { section: 'projects', index: 0, bullet: 0 },
      placeholder: '[number]',
      start: 26,
      end: 34,
    });
  });

  it('report lists the gaps', () => {
    expect(scoreResume(withGaps()).gaps.map((g) => g.placeholder)).toEqual(['[X]', '[number]', '[number]', '[prize]']);
    expect(scoreResume(STRONG_FRESHER).gaps).toEqual([]);
  });
});

describe('findGaps', () => {
  it('finds every placeholder in reading order with its exact range', () => {
    const r = withGaps();
    const gaps = findGaps(r);
    expect(gaps).toHaveLength(4);
    for (const g of gaps) {
      const text = fieldText(r, g.fix.field) ?? '';
      expect(text.slice(g.fix.start, g.fix.end)).toBe(g.placeholder);
    }
    expect(gaps[0].fix.field).toEqual({ section: 'summary' });
    expect(gaps[3].fix.field).toEqual({ section: 'achievements', index: 0 });
    expect(gaps[1].context).toContain('cut load time');
  });

  it('clips long context', () => {
    const r = clone(EMPTY_RESUME);
    r.summary = `${'word '.repeat(40)}[number]`;
    expect(findGaps(r)[0].context.length).toBeLessThanOrEqual(64);
  });
});

describe('locatePlaceholder', () => {
  it('finds the placeholder again after the text moved', () => {
    const r = withGaps();
    const fix = findGaps(r)[1].fix; // second placeholder in the summary: "[number]"
    r.summary = `Hello. ${r.summary}`;
    const at = locatePlaceholder(r, fix);
    expect(at && r.summary.slice(at.start, at.end)).toBe('[number]');
  });

  it('returns null once it is filled in, or the field is gone', () => {
    const r = withGaps();
    const fix = findGaps(r)[3].fix;
    r.achievements = ['Won first prize at a hackathon'];
    expect(locatePlaceholder(r, fix)).toBeNull();
    r.achievements = [];
    expect(locatePlaceholder(r, fix)).toBeNull();
  });

  it('compares fields', () => {
    expect(sameTextField({ section: 'summary' }, { section: 'summary' })).toBe(true);
    expect(sameTextField({ section: 'projects', index: 0, bullet: 1 }, { section: 'projects', index: 0, bullet: 1 })).toBe(true);
    expect(sameTextField({ section: 'projects', index: 0, bullet: 1 }, { section: 'experience', index: 0, bullet: 1 })).toBe(false);
    expect(sameTextField({ section: 'achievements', index: 1 }, { section: 'achievements', index: 2 })).toBe(false);
  });
});

describe('profileLinkFromInput', () => {
  it('accepts full links, links without https and bare usernames', () => {
    expect(profileLinkFromInput('linkedin', 'https://www.linkedin.com/in/asha-verma/')).toEqual({ ok: true, label: 'LinkedIn', url: 'https://www.linkedin.com/in/asha-verma' });
    expect(profileLinkFromInput('linkedin', 'linkedin.com/in/asha-verma')).toEqual({ ok: true, label: 'LinkedIn', url: 'https://linkedin.com/in/asha-verma' });
    expect(profileLinkFromInput('linkedin', 'in.linkedin.com/in/asha')).toMatchObject({ ok: true });
    expect(profileLinkFromInput('github', 'asha-v')).toEqual({ ok: true, label: 'GitHub', url: 'https://github.com/asha-v' });
    expect(profileLinkFromInput('github', '@asha-v')).toEqual({ ok: true, label: 'GitHub', url: 'https://github.com/asha-v' });
    expect(profileLinkFromInput('github', 'http://github.com/asha')).toEqual({ ok: true, label: 'GitHub', url: 'https://github.com/asha' });
  });

  it('rejects empty, broken, unsafe and wrong-site input', () => {
    expect(profileLinkFromInput('linkedin', '  ')).toEqual({ ok: false, error: 'empty' });
    expect(profileLinkFromInput('linkedin', 'my linkedin')).toEqual({ ok: false, error: 'invalid' });
    expect(profileLinkFromInput('linkedin', 'javascript:alert(1)')).toEqual({ ok: false, error: 'invalid' });
    expect(profileLinkFromInput('linkedin', 'linkedin.com')).toEqual({ ok: false, error: 'invalid' });
    expect(profileLinkFromInput('linkedin', 'linkedin.com/in/')).toEqual({ ok: false, error: 'invalid' });
    expect(profileLinkFromInput('linkedin', 'github.com/asha')).toEqual({ ok: false, error: 'wrong_site' });
    expect(profileLinkFromInput('github', 'notgithub.com/asha')).toEqual({ ok: false, error: 'wrong_site' });
    expect(profileLinkFromInput('github', `github.com/${'a'.repeat(400)}`)).toEqual({ ok: false, error: 'invalid' });
  });

  it('suggests GitHub only for people who code', () => {
    expect(suggestLinkKind(STRONG_FRESHER)).toBe('github');
    expect(suggestLinkKind({ ...clone(EMPTY_RESUME), headline: 'Sales Executive', skills: [{ label: 'Skills', items: ['Negotiation', 'Excel'] }] })).toBe('linkedin');
  });
});

describe('skills groups', () => {
  const groups: ResumeSkillGroup[] = [
    { label: 'Tools', items: ['Excel', 'Power BI', 'SQL'] },
    { label: 'Soft skills', items: ['Communication', 'Teamwork'] },
  ];

  it('knows technical and soft skills', () => {
    expect(skillKind('Tableau')).toBe('T');
    expect(skillKind('leadership')).toBe('S');
    expect(skillKind('Underwater basket weaving')).toBeNull();
  });

  it('puts a skill where skills of its kind already are', () => {
    expect(suggestSkillGroup(groups, 'Tableau')).toMatchObject({ kind: 'group', index: 0 });
    expect(suggestSkillGroup(groups, 'Leadership')).toMatchObject({ kind: 'group', index: 1 });
  });

  it('goes by the group name when no skill of that kind is there yet', () => {
    expect(suggestSkillGroup([{ label: 'Tools', items: [] }, { label: 'Soft skills', items: [] }], 'Leadership')).toMatchObject({ index: 1 });
    expect(suggestSkillGroup([{ label: 'Soft skills', items: [] }, { label: 'Tools', items: [] }], 'Python')).toMatchObject({ index: 1 });
  });

  it('unknown terms go to "Other", or a new Other group', () => {
    expect(suggestSkillGroup(groups, 'Underwater basket weaving')).toEqual({ kind: 'new', label: OTHER_GROUP_LABEL });
    expect(suggestSkillGroup([...groups, { label: 'Other', items: ['X'] }], 'Underwater basket weaving')).toMatchObject({ kind: 'group', index: 2 });
    expect(suggestSkillGroup([], 'SQL')).toEqual({ kind: 'new', label: OTHER_GROUP_LABEL });
  });

  it('never suggests a full group', () => {
    const full = [{ label: 'Tools', items: ['Excel', ...Array.from({ length: LIMITS.skillsPerGroup - 1 }, (_, i) => `Tool ${i}`)] }];
    expect(suggestSkillGroup(full, 'Tableau')).toEqual({ kind: 'new', label: OTHER_GROUP_LABEL });
    const maxed = Array.from({ length: LIMITS.skillGroups }, () => ({ label: 'Full', items: full[0].items }));
    expect(suggestSkillGroup(maxed, 'Tableau')).toBeNull();
  });

  it('lists the best fit first, every group, and a new group', () => {
    const { best, choices } = skillGroupChoices(groups, 'Leadership');
    expect(best).toMatchObject({ kind: 'group', index: 1 });
    expect(choices.map((c) => (c.kind === 'new' ? 'new' : c.index))).toEqual([1, 0, 'new']);
    // An existing "Other skills" group is not offered twice.
    expect(skillGroupChoices([...groups, { label: 'Other skills', items: [] }], 'X').choices.filter((c) => c.kind === 'new')).toHaveLength(0);
  });

  it('the editor action adds the keyword exactly where the user chose', () => {
    const r = { ...clone(EMPTY_RESUME), skills: groups };
    const { best } = skillGroupChoices(r.skills, 'Tableau');
    if (best?.kind !== 'group') throw new Error('expected a group');
    const next = editorReducer(r, { type: 'addSkill', group: best.index, value: 'Tableau' });
    expect(next.skills[0].items).toContain('Tableau');
    expect(next.skills[1].items).not.toContain('Tableau');
  });
});
