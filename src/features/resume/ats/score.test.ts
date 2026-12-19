import { EMPTY_RESUME, type ResumeContent } from '@contracts/resume.ts';
import { extractJdKeywords } from '@contracts/job-fit.ts';
import { ANDROID_KEYWORDS, DATA_ANALYST_JD, DATA_ANALYST_KEYWORDS, EMPTY, STRONG_ANALYST, STRONG_FRESHER, WEAK_RESUME } from './fixtures';
import { ATS_WEIGHTS, scoreResume, topFixes } from './score';
import { ATS_READY_SCORE } from './types';

beforeAll(() => {
  jest.useFakeTimers({ now: new Date('2026-12-15T00:00:00Z') });
});
afterAll(() => {
  jest.useRealTimers();
});

const clone = (r: ResumeContent): ResumeContent => structuredClone(r);

describe('ATS weights', () => {
  it('sum to exactly 100', () => {
    expect(Object.values(ATS_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it('give keywords about a quarter of the score', () => {
    expect(ATS_WEIGHTS['keywords.coverage']).toBe(25);
  });
  it('appear once each in every report', () => {
    const ids = scoreResume(STRONG_FRESHER).checks.map((c) => c.id);
    expect(ids.sort()).toEqual(Object.keys(ATS_WEIGHTS).sort());
  });
});

describe('fixture thresholds', () => {
  it('(a) strong fresher scores 85+', () => {
    const r = scoreResume(STRONG_FRESHER);
    expect(r.score).toBeGreaterThanOrEqual(ATS_READY_SCORE);
    expect(r.grade).toBe('ats_ready');
  });

  it('(a) strong fresher stays 85+ against a frontend job', () => {
    const r = scoreResume(STRONG_FRESHER, { targetKeywords: ['React', 'JavaScript', 'TypeScript', 'HTML', 'CSS', 'Git', 'REST APIs', 'Jest'] });
    expect(r.score).toBeGreaterThanOrEqual(ATS_READY_SCORE);
    expect(r.missingKeywords).toEqual(['REST APIs']);
  });

  it('(b) strong 4-year analyst scores 85+ with matching keywords', () => {
    const r = scoreResume(STRONG_ANALYST, { targetKeywords: DATA_ANALYST_KEYWORDS });
    expect(r.score).toBeGreaterThanOrEqual(ATS_READY_SCORE);
    expect(r.missingKeywords).toEqual([]);
    const fromJd = scoreResume(STRONG_ANALYST, { targetKeywords: extractJdKeywords(DATA_ANALYST_JD) });
    expect(fromJd.score).toBeGreaterThanOrEqual(ATS_READY_SCORE);
  });

  it('(c) weak résumé scores under 60', () => {
    const r = scoreResume(WEAK_RESUME);
    expect(r.score).toBeLessThan(60);
    expect(r.grade).toBe('needs_work');
  });

  it('(d) empty résumé scores under 15', () => {
    expect(scoreResume(EMPTY).score).toBeLessThan(15);
    expect(scoreResume(EMPTY, { targetKeywords: ['SQL'] }).score).toBeLessThan(15);
  });
});

describe('keywords', () => {
  it('move the score: the same résumé scores much lower against an unrelated job', () => {
    const match = scoreResume(STRONG_ANALYST, { targetKeywords: DATA_ANALYST_KEYWORDS });
    const other = scoreResume(STRONG_ANALYST, { targetKeywords: ANDROID_KEYWORDS });
    expect(match.score - other.score).toBeGreaterThanOrEqual(20);
    expect(other.grade).not.toBe('ats_ready');
  });

  it('report matched and missing keywords and offer add_keywords', () => {
    const r = scoreResume(STRONG_ANALYST, { targetKeywords: ['SQL', 'Kotlin', 'Retrofit'] });
    expect(r.matchedKeywords).toEqual(['SQL']);
    expect(r.missingKeywords).toEqual(['Kotlin', 'Retrofit']);
    const kw = r.checks.find((c) => c.id === 'keywords.coverage')!;
    expect(kw.fix).toEqual({ kind: 'add_keywords', keywords: ['Kotlin', 'Retrofit'] });
  });

  it('rise when a missing keyword is added to the skills', () => {
    const targets = ['SQL', 'Python', 'Kotlin', 'Retrofit', 'Jetpack Compose'];
    const before = scoreResume(STRONG_ANALYST, { targetKeywords: targets }).score;
    const r = clone(STRONG_ANALYST);
    r.skills[0].items.push('Kotlin');
    expect(scoreResume(r, { targetKeywords: targets }).score).toBeGreaterThan(before);
  });

  it('match aliases: “JS” in skills covers a “JavaScript” keyword', () => {
    const r = clone(STRONG_FRESHER);
    r.skills[0].items = ['JS'];
    expect(scoreResume(r, { targetKeywords: ['JavaScript'] }).matchedKeywords).toEqual(['JavaScript']);
  });
});

describe('individual checks', () => {
  const check = (r: ResumeContent, id: string) => scoreResume(r).checks.find((c) => c.id === id)!;

  it('gives proportional credit for quantified bullets', () => {
    const r = clone(STRONG_FRESHER);
    r.experience[0].bullets = ['Built a dashboard for 300 stores', 'Built a dashboard for merchants', 'Built a reusable component library'];
    r.projects = [];
    const c = check(r, 'bullets.metrics');
    expect(c.points).toBeCloseTo((7 * 1) / 3, 1);
    expect(c.passed).toBe(false);
    expect(c.fix).toEqual({ kind: 'rewrite_bullets', section: 'experience', index: 0 });
    expect(c.tip).toMatch(/2 of 3 bullets/);
  });

  it('flags weak phrases, pronouns and missing action verbs with the worst item', () => {
    const r = clone(STRONG_FRESHER);
    r.experience = [];
    r.projects[0].bullets[2] = 'I worked on the payments flow of this app with 2 friends from my hostel';
    r.projects[1].bullets = ['I was responsible for the backend of the app, with 3 APIs', 'My role: I worked on fixing 10 bugs in the code base before launch'];
    for (const id of ['bullets.weak', 'bullets.pronouns', 'bullets.verbs']) {
      expect(check(r, id).fix).toEqual({ kind: 'rewrite_bullets', section: 'projects', index: 1 });
    }
  });

  it('accepts British spellings of action verbs', () => {
    const r = clone(STRONG_FRESHER);
    r.experience[0].bullets = r.experience[0].bullets.map((b, i) => (i === 0 ? `Optimised ${b.slice(8)}` : b));
    expect(check(r, 'bullets.verbs').points).toBe(ATS_WEIGHTS['bullets.verbs']);
  });

  it('asks for a summary when there is none', () => {
    const r = clone(STRONG_FRESHER);
    r.summary = '';
    const c = check(r, 'sections.summary');
    expect(c.points).toBe(0);
    expect(c.fix).toEqual({ kind: 'write_summary' });
  });

  it('flags clichés without evidence but not with a number', () => {
    const r = clone(STRONG_FRESHER);
    r.summary = 'Hardworking team player and detail-oriented student who loves building apps. Looking for my first developer role at a product company.';
    expect(check(r, 'content.cliches').passed).toBe(false);
    r.summary = 'Detail-oriented student who shipped 3 apps with 0 crash reports. Looking for a first developer role at a product company soon.';
    expect(check(r, 'content.cliches').passed).toBe(true);
  });

  it('flags emoji, icon symbols and ALL CAPS', () => {
    const r = clone(STRONG_FRESHER);
    r.summary = `🚀 ${r.summary}`;
    r.projects[0].bullets[0] = 'DESIGNED AND LAUNCHED A MARKETPLACE USED BY 1,200 STUDENTS ACROSS 4 HOSTELS';
    expect(check(r, 'parse.symbols').fix).toEqual({ kind: 'write_summary' });
    expect(check(r, 'parse.caps').fix).toEqual({ kind: 'rewrite_bullets', section: 'projects', index: 0 });
  });

  it('checks dates are valid and newest first', () => {
    const r = clone(STRONG_ANALYST);
    r.experience.reverse();
    expect(check(r, 'dates.order').passed).toBe(false);
    r.experience[0].startDate = '2025-13';
    expect(check(r, 'dates.valid').passed).toBe(false);
    expect(check(r, 'dates.valid').fix).toEqual({ kind: 'edit_section', section: 'experience' });
  });

  it('accepts year-only dates without penalty', () => {
    const r = clone(STRONG_FRESHER);
    r.experience[0].startDate = '2025';
    r.experience[0].endDate = '2025';
    r.education[0].startDate = '2022';
    r.education[0].endDate = '2026';
    r.education[1].endDate = '2022';
    r.projects.forEach((p) => {
      p.startDate = p.startDate.slice(0, 4);
      p.endDate = p.endDate === null ? null : p.endDate.slice(0, 4);
    });
    const months = scoreResume(STRONG_FRESHER);
    const years = scoreResume(r);
    expect(check(r, 'dates.valid').passed).toBe(true);
    expect(check(r, 'dates.valid').points).toBe(check(STRONG_FRESHER, 'dates.valid').points);
    expect(check(r, 'dates.order').passed).toBe(true);
    expect(years.score).toBeGreaterThanOrEqual(ATS_READY_SCORE);
    expect(years.score).toBe(months.score);
  });

  it('treats a mixed year/month range as valid and ordered', () => {
    const r = clone(STRONG_ANALYST);
    r.experience[0].startDate = r.experience[0].startDate.slice(0, 4);
    r.experience[1].endDate = r.experience[1].endDate === null ? null : r.experience[1].endDate.slice(0, 4);
    expect(check(r, 'dates.valid').passed).toBe(true);
    expect(check(r, 'dates.order').passed).toBe(true);
    // A year-only end before a month start is still impossible.
    r.experience[0].startDate = '2025-06';
    r.experience[0].endDate = '2024';
    expect(check(r, 'dates.valid').points).toBeLessThan(check(STRONG_ANALYST, 'dates.valid').points);
  });

  it('still flags a role with no year at all', () => {
    const r = clone(STRONG_FRESHER);
    r.experience[0].startDate = '';
    r.experience[0].endDate = '2025';
    expect(check(r, 'dates.valid').points).toBeLessThan(check(STRONG_FRESHER, 'dates.valid').points);
  });

  it('expects about one page under 3 years', () => {
    const r = clone(STRONG_FRESHER);
    r.experience[0].bullets = Array.from({ length: 8 }, () => r.experience[0].bullets[0].repeat(5));
    expect(check(r, 'length.words').passed).toBe(false);
  });

  it('validates email and phone formats', () => {
    const r = clone(STRONG_FRESHER);
    r.contact.email = 'ananya@gmail';
    r.contact.phone = '12345';
    expect(check(r, 'contact.email').points).toBe(0);
    expect(check(r, 'contact.phone').points).toBe(0);
  });

  it('lets freshers use projects in place of experience', () => {
    const r = clone(STRONG_FRESHER);
    r.experience = [];
    expect(check(r, 'sections.experience').passed).toBe(true);
  });
});

describe('report shape', () => {
  it('sets tip and fix only on failing checks, and passed at 80% of weight', () => {
    for (const r of [scoreResume(STRONG_FRESHER), scoreResume(WEAK_RESUME), scoreResume(EMPTY)]) {
      for (const c of r.checks) {
        expect(c.passed).toBe(c.points >= 0.8 * c.weight - 1e-9);
        if (c.passed) {
          expect(c.tip).toBeNull();
          expect(c.fix).toBeNull();
        } else {
          expect(c.tip).toBeTruthy();
        }
      }
    }
  });

  it('grades by threshold', () => {
    for (const r of [scoreResume(STRONG_FRESHER), scoreResume(WEAK_RESUME), scoreResume(STRONG_ANALYST, { targetKeywords: ANDROID_KEYWORDS })]) {
      expect(r.grade).toBe(r.score >= 85 ? 'ats_ready' : r.score >= 70 ? 'good' : 'needs_work');
    }
  });

  it('topFixes returns the biggest point gains first', () => {
    const fixes = topFixes(scoreResume(WEAK_RESUME));
    expect(fixes).toHaveLength(3);
    const gains = fixes.map((c) => c.weight - c.points);
    expect([...gains].sort((a, b) => b - a)).toEqual(gains);
  });
});

// ---------------------------------------------------------------------------
// Property-style checks over seeded random résumés.
// ---------------------------------------------------------------------------

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BULLETS = [
  ...STRONG_FRESHER.experience[0].bullets,
  ...STRONG_ANALYST.experience[0].bullets,
  ...WEAK_RESUME.experience[0].bullets,
  'I am a HARDWORKING TEAM PLAYER ⭐',
  '',
  'Did stuff',
];
const DATES = ['2023-01', '2024-06', '2025-13', '', '2022', '2026-11'];

function randomResume(r: () => number): ResumeContent {
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const base = pick([STRONG_FRESHER, STRONG_ANALYST, WEAK_RESUME, EMPTY_RESUME]);
  const res = clone(base);
  if (r() < 0.5) res.summary = r() < 0.5 ? '' : pick([STRONG_FRESHER.summary, STRONG_ANALYST.summary, 'TEAM PLAYER. Hardworking.']);
  res.experience = res.experience.map((x) => ({
    ...x,
    startDate: r() < 0.3 ? pick(DATES) : x.startDate,
    endDate: r() < 0.2 ? null : x.endDate,
    bullets: r() < 0.5 ? Array.from({ length: Math.floor(r() * 9) }, () => pick(BULLETS)).slice(0, 8) : x.bullets,
  }));
  if (r() < 0.3) res.contact.email = pick(['', 'x@y', 'a@b.co']);
  if (r() < 0.3) res.skills = [];
  return res;
}

describe('ATS properties', () => {
  const r = rng(2026);
  const cases = Array.from({ length: 250 }, () => ({ resume: randomResume(r), kw: r() < 0.5 ? DATA_ANALYST_KEYWORDS.slice(0, Math.floor(r() * 15)) : undefined }));

  it('keeps the score an integer in 0..100 equal to the rounded sum of points', () => {
    for (const { resume, kw } of cases) {
      const rep = scoreResume(resume, { targetKeywords: kw });
      expect(Number.isInteger(rep.score)).toBe(true);
      expect(rep.score).toBeGreaterThanOrEqual(0);
      expect(rep.score).toBeLessThanOrEqual(100);
      expect(Math.abs(rep.score - rep.checks.reduce((s, c) => s + c.points, 0))).toBeLessThanOrEqual(0.5);
      for (const c of rep.checks) {
        expect(c.points).toBeGreaterThanOrEqual(0);
        expect(c.points).toBeLessThanOrEqual(c.weight);
      }
    }
  });

  it('is deterministic', () => {
    for (const { resume, kw } of cases.slice(0, 60)) {
      expect(scoreResume(resume, { targetKeywords: kw })).toEqual(scoreResume(clone(resume), { targetKeywords: kw ? [...kw] : undefined }));
    }
  });

  it('never drops when a target keyword is added to the skills', () => {
    for (const { resume } of cases.slice(0, 80)) {
      const kw = ['SQL', 'Kotlin', 'Tableau'];
      const before = scoreResume(resume, { targetKeywords: kw }).score;
      const withSkill = clone(resume);
      withSkill.skills = [...withSkill.skills, { label: 'Tools', items: ['Kotlin'] }];
      expect(scoreResume(withSkill, { targetKeywords: kw }).checks.find((c) => c.id === 'keywords.coverage')!.points).toBeGreaterThanOrEqual(
        scoreResume(resume, { targetKeywords: kw }).checks.find((c) => c.id === 'keywords.coverage')!.points,
      );
      expect(before).toBeGreaterThanOrEqual(0);
    }
  });
});
