import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { ResumeContent } from '../_shared/contracts/resume.ts';
import { bulletRefList, tailorContent } from './prompts.ts';
import { TailorOutputSchema } from './schemas.ts';
import { finalizeTailor, unsupportedSkills } from './tailor.ts';
import { SAMPLE_RESUME } from './test-helpers.ts';

const RESUME: ResumeContent = {
  ...SAMPLE_RESUME,
  summary: 'IT student who builds SQL reports.',
  experience: [
    { ...SAMPLE_RESUME.experience[0], bullets: ['Built SQL reports on customer churn for the support team', 'Cleaned survey data in Excel'] },
  ],
  projects: [{ name: 'Churn study', role: '', link: '', startDate: '2024', endDate: '2024', bullets: ['Analysed churn with Python and pandas'] }],
};
const JOB = { requiredSkills: ['SQL', 'Tableau', 'Communication'], preferredSkills: ['Power BI'] };
const out = (o: Partial<{ summary: { improved: string; why: string } | null; bullets: { ref: string; improved: string; why: string }[] }>) =>
  TailorOutputSchema.parse({ summary: null, bullets: [], ...o });

Deno.test('bulletRefList numbers experience then project bullets from 1, skipping blanks', () => {
  const r = { ...RESUME, experience: [{ ...RESUME.experience[0], bullets: ['A first bullet', '  ', 'A third bullet'] }] };
  assertEquals(bulletRefList(r).map((b) => b.ref), ['E1.1', 'E1.3', 'P1.1']);
});

Deno.test('tailorContent leaves out contact details and lists bullet refs and the job', () => {
  const text = JSON.stringify(tailorContent(RESUME, { title: 'Data Analyst', company: 'Kavya', requiredSkills: ['SQL'], preferredSkills: [], keywords: ['dashboards'] }));
  assert(!text.includes('priya.r@example.in') && !text.includes('98450'));
  assert(text.includes('E1.2 (Data Analyst Intern, Zoho): Cleaned survey data in Excel'));
  assert(text.includes('Must-have skills: SQL') && text.includes('Nice-to-have skills: none given'));
});

Deno.test('unsupportedSkills flags tools the résumé never shows, not ones it does or soft skills', () => {
  assertEquals(unsupportedSkills('Built Tableau reports from SQL data', RESUME, JOB), ['Tableau']);
  assertEquals(unsupportedSkills('Built churn dashboards in SQL', RESUME, JOB), ['Dashboard Development']);
  assertEquals(unsupportedSkills('Built churn reports in SQL and Excel', RESUME, JOB), []);
  assertEquals(unsupportedSkills('Communicated churn findings to the support team', RESUME, JOB), []);
  assertEquals(unsupportedSkills('Automated reports with Power BI', RESUME, JOB), ['Power BI']);
});

Deno.test("the job's word for work the résumé describes is kept; a tool it never names is not", () => {
  const job = { requiredSkills: ['Data Cleaning', 'Tableau'], preferredSkills: [] };
  assertEquals(unsupportedSkills('Handled data cleaning of survey responses in Excel', RESUME, job), []);
  assertEquals(unsupportedSkills('Handled data cleaning in Tableau', RESUME, job), ['Tableau']);
  const res = finalizeTailor(RESUME, job, out({ bullets: [{ ref: 'E1.2', improved: 'Handled data cleaning of survey responses in Excel', why: "The job's words." }] }));
  assertEquals([res.changes.length, res.removed], [1, 0]);
  assertEquals(unsupportedSkills('Wrote short notes on survey responses in Excel', RESUME, job), []);
});

Deno.test('finalizeTailor keeps faithful changes, drops invented skills and placeholders, uses résumé originals', () => {
  const res = finalizeTailor(RESUME, JOB, out({
    summary: { improved: 'IT student who builds SQL reports on customer churn for support teams.', why: 'Leads with SQL.' },
    bullets: [
      { ref: 'P1.1', improved: 'Analysed customer churn with Python and pandas.', why: 'Names the outcome.' },
      { ref: 'E1.1', improved: 'Built SQL reports and Tableau dashboards on customer churn', why: 'Adds Tableau.' },
      { ref: 'e1.2', improved: 'Cleaned [N] survey responses in Excel for reporting', why: 'Adds a number.' },
      { ref: 'E9.9', improved: 'Unknown bullet text here', why: 'No such bullet.' },
      { ref: 'P1.1', improved: 'Repeated reference should be ignored', why: 'Duplicate.' },
    ],
  }));
  assertEquals(res.removed, 2);
  assertEquals(res.changes.map((c) => c.kind), ['summary', 'bullet']);
  const b = res.changes[1];
  assert(b.kind === 'bullet');
  assertEquals([b.section, b.item, b.bullet, b.original], ['projects', 0, 0, 'Analysed churn with Python and pandas']);
  assertEquals(b.improved, 'Analysed customer churn with Python and pandas');
});

Deno.test('finalizeTailor drops unchanged text and sorts bullets in résumé order', () => {
  const res = finalizeTailor(RESUME, JOB, out({
    summary: { improved: 'IT student who builds SQL reports.', why: 'Same.' },
    bullets: [
      { ref: 'P1.1', improved: 'Analysed customer churn patterns with Python and pandas', why: 'x' },
      { ref: 'E1.2', improved: 'Cleaned and validated survey data in Excel for churn reporting', why: 'y' },
    ],
  }));
  assertEquals(res.removed, 0);
  assertEquals(res.changes.map((c) => (c.kind === 'bullet' ? `${c.section}:${c.item}.${c.bullet}` : c.kind)), ['experience:0.1', 'projects:0.0']);
});
