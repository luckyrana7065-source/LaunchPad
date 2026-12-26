import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { EMPTY_RESUME } from '../_shared/contracts/resume.ts';
import { HttpError } from '../_shared/http.ts';
import { buildCandidate, coerceResume, EXPERIENCE_LEVEL_YEARS, fitScoreColumn, loadCandidate } from './candidate.ts';
import { FakeStore, OTHER_USER, USER } from './testing.ts';

const NOW = new Date('2026-12-18T00:00:00Z');
const onboarding = {
  education_level: 3,
  experience_level: 'y1_3',
  preferred_city: ' Pune ',
  open_to_relocate: true,
  remote_preferred: false,
};

Deno.test('no résumé and no skills → null (nothing to score against)', () => {
  assertEquals(buildCandidate({ resume: null, skillNames: [], onboarding }, NOW), null);
  assertEquals(buildCandidate({ resume: null, skillNames: [], onboarding: null }, NOW), null);
});

Deno.test('skills without a résumé still score, with empty résumé text', () => {
  const c = buildCandidate({ resume: null, skillNames: ['SQL', 'sql', ' Excel '], onboarding }, NOW)!;
  assertEquals(c.skills, ['SQL', 'Excel']);
  assertEquals(c.resumeText, '');
  assertEquals(c.educationLevel, 3);
  assertEquals(c.city, 'Pune');
  assertEquals(c.openToRelocate, true);
  assertEquals(c.remotePreferred, false);
});

Deno.test('experience falls back to the onboarding level when the résumé gives none', () => {
  for (const [level, years] of Object.entries(EXPERIENCE_LEVEL_YEARS)) {
    const c = buildCandidate({ resume: EMPTY_RESUME, skillNames: [], onboarding: { ...onboarding, experience_level: level } }, NOW)!;
    assertEquals(c.yearsExperience, years, level);
  }
  assertEquals(EXPERIENCE_LEVEL_YEARS, { none: 0, internship: 0.25, lt_1: 0.5, y1_3: 2, y3_plus: 4 });
  const noLevel = buildCandidate({ resume: EMPTY_RESUME, skillNames: [], onboarding: null }, NOW)!;
  assertEquals(noLevel.yearsExperience, 0);
});

Deno.test('exact months from the quiz win over the level', () => {
  const at = (experience_months: number | null) =>
    buildCandidate({ resume: EMPTY_RESUME, skillNames: [], onboarding: { ...onboarding, experience_level: 'y3_plus', experience_months } }, NOW)!.yearsExperience;
  assertEquals(at(8 * 12), 8);
  assertEquals(at(54), 4.5);
  assertEquals(at(0), 0);
  // Answered before the quiz asked exactly: the level's years.
  assertEquals(at(null), 4);
});

Deno.test('a résumé alone (no skills) is enough to score', () => {
  const c = buildCandidate({ resume: EMPTY_RESUME, skillNames: [], onboarding: null }, NOW);
  assertEquals(c?.educationLevel, null);
  assertEquals(c?.city, null);
});

Deno.test('out-of-range education level is ignored', () => {
  const c = buildCandidate({ resume: null, skillNames: ['SQL'], onboarding: { ...onboarding, education_level: 9 } }, NOW)!;
  assertEquals(c.educationLevel, null);
});

Deno.test('coerceResume keeps valid sections of a partly broken résumé', () => {
  const content = { ...EMPTY_RESUME, headline: 'Data Analyst', skills: 'not an array', languages: ['Hindi'] };
  const r = coerceResume(content);
  assertEquals(r.headline, 'Data Analyst');
  assertEquals(r.skills, []);
  assertEquals(r.languages, ['Hindi']);
  assertEquals(coerceResume(null), EMPTY_RESUME);
  assertEquals(coerceResume([1, 2]), EMPTY_RESUME);
});

Deno.test('loadCandidate: a résumé id that is not the user’s → 404', async () => {
  const store = new FakeStore();
  store.resumes.push({ id: 'r-other', user_id: OTHER_USER, content: EMPTY_RESUME, is_primary: true, updated_at: '2026-12-01' });
  const err = await assertRejects(() => loadCandidate(store, USER, 'r-other', NOW), HttpError);
  assertEquals([err.status, err.code], [404, 'bad_request']);
});

Deno.test('loadCandidate: primary résumé wins, else most recently updated', async () => {
  const store = new FakeStore();
  store.resumes.push(
    { id: 'old', user_id: USER, content: { ...EMPTY_RESUME, headline: 'old' }, is_primary: false, updated_at: '2026-11-01' },
    { id: 'new', user_id: USER, content: { ...EMPTY_RESUME, headline: 'new' }, is_primary: false, updated_at: '2026-12-01' },
  );
  assertEquals((await store.findResume(USER))?.id, 'new');
  store.resumes.push({ id: 'primary', user_id: USER, content: EMPTY_RESUME, is_primary: true, updated_at: '2026-10-01' });
  assertEquals((await store.findResume(USER))?.id, 'primary');
  assertEquals((await loadCandidate(store, USER, undefined, NOW)) !== null, true);
});

Deno.test('fitScoreColumn rounds and clamps for the smallint check', () => {
  const fit = (score: number) => ({
    score,
    components: { requiredSkills: 0, preferredSkills: 0, experience: 0, role: 0, education: 0, keywords: 0, location: 0 },
    matchedSkills: [],
    missingRequiredSkills: [],
    missingPreferredSkills: [],
    knockouts: [],
    formulaVersion: 1 as const,
  });
  assertEquals(fitScoreColumn(fit(72.6)), 73);
  assertEquals(fitScoreColumn(fit(-5)), 0);
  assertEquals(fitScoreColumn(fit(140)), 100);
  assertEquals(fitScoreColumn(fit(Number.NaN)), null);
  assertEquals(fitScoreColumn(null), null);
});

Deno.test('year-only résumé dates count towards Job Fit experience', () => {
  const role = (startDate: string, endDate: string | null) => ({ title: 'Billing assistant', company: 'Sharma Medicals', location: '', startDate, endDate, bullets: [] });
  const resume = { ...EMPTY_RESUME, experience: [role('2022', '2024')] };
  assertEquals(buildCandidate({ resume, skillNames: [], onboarding }, NOW)!.yearsExperience, 3);
  // A year-only end in the current year stops at the current month (Dec 2026 here).
  const current = { ...EMPTY_RESUME, experience: [role('2026', '2026')] };
  assertEquals(buildCandidate({ resume: current, skillNames: [], onboarding }, NOW)!.yearsExperience, 1);
  const mixed = { ...EMPTY_RESUME, experience: [role('2025-07', '2025')] };
  assertEquals(buildCandidate({ resume: mixed, skillNames: [], onboarding }, NOW)!.yearsExperience, 0.5);
});

Deno.test('coerceResume keeps year-only dates', () => {
  const resume = { ...EMPTY_RESUME, education: [{ institution: 'IGNOU', degree: 'BCA', field: '', startDate: '2022', endDate: '2025', score: '' }] };
  assertEquals(coerceResume(resume).education[0].endDate, '2025');
});
