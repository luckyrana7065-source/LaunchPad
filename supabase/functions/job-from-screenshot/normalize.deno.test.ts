import { assertEquals, assertStrictEquals } from 'jsr:@std/assert@1';
import {
  cleanApplyUrl,
  cleanCurrency,
  cleanDeadline,
  cleanLine,
  cleanMultiline,
  cleanRange,
  cleanSkills,
  JOB_LIMITS,
  normalizeJob,
  UNTITLED_ROLE,
} from './normalize.ts';
import { extracted } from './testing.ts';

const NOW = new Date('2026-12-18T12:00:00Z');

Deno.test('normalizeJob: a clean posting maps to DB columns', () => {
  const row = normalizeJob(extracted(), NOW);
  assertEquals(row.title, 'Data Analyst');
  assertEquals(row.company_name, 'Acme Analytics');
  assertEquals(row.work_mode, 'hybrid');
  assertEquals(row.employment_type, 'full_time');
  assertEquals(row.required_skills, ['SQL', 'MS Excel']);
  assertEquals(row.preferred_skills, ['Python', 'Excel']);
  assertEquals(row.salary_currency, 'INR');
  assertEquals(row.salary_period, 'year');
  assertEquals(row.apply_url, 'https://acme.example.com/careers/123');
});

Deno.test('skills: trimmed, de-duplicated case-insensitively, capped, preferred never repeats required', () => {
  assertEquals(cleanSkills(['  Python ', 'python', 'PYTHON', '', '   ', 'Power  BI']), ['Python', 'Power BI']);
  assertEquals(cleanSkills(['SQL', 'Python'], ['sql']), ['Python']);
  const many = Array.from({ length: 60 }, (_, i) => `Skill ${i}`);
  assertEquals(cleanSkills(many).length, JOB_LIMITS.skillsPerList);
  assertEquals(cleanSkills(['x'.repeat(100)])[0].length, JOB_LIMITS.skill);
  const row = normalizeJob(extracted({ requiredSkills: ['SQL'], preferredSkills: ['sql', 'Tableau'] }), NOW);
  assertEquals(row.preferred_skills, ['Tableau']);
});

Deno.test('text: control characters and NUL removed, lengths capped to DB checks', () => {
  assertEquals(cleanLine('  Data\u0000 Analyst \n ', 160), 'Data Analyst');
  assertEquals(cleanLine('   ', 160), null);
  assertEquals(cleanLine(null, 160), null);
  const row = normalizeJob(
    extracted({ title: 'T'.repeat(500), companyName: 'C'.repeat(300), location: 'L'.repeat(300), education: 'E'.repeat(500), descriptionText: 'D'.repeat(25000) }),
    NOW,
  );
  assertEquals(row.title.length, 160);
  assertEquals(row.company_name?.length, 160);
  assertEquals(row.location?.length, 160);
  assertEquals(row.education?.length, 200);
  assertEquals(row.description_text?.length, 20000);
});

Deno.test('caps never split an emoji', () => {
  const s = cleanLine('ab😀😀', 3);
  assertEquals(s, 'ab😀');
});

Deno.test('description keeps paragraphs but collapses blank runs', () => {
  assertEquals(cleanMultiline('Line 1\r\n\r\n\r\n\r\n  Line   2  \n- bullet', 1000), 'Line 1\n\nLine 2\n- bullet');
});

Deno.test('empty title falls back so the row still satisfies the title check', () => {
  assertEquals(normalizeJob(extracted({ title: '   ' }), NOW).title, UNTITLED_ROLE);
});

Deno.test('ranges: swapped when backwards, negatives and NaN dropped, rounded', () => {
  assertEquals(cleanRange(8, 5, 99, 1), [5, 8]);
  assertEquals(cleanRange(-1, 3, 99, 1), [null, 3]);
  assertEquals(cleanRange(Number.NaN, Number.POSITIVE_INFINITY, 99, 1), [null, null]);
  assertEquals(cleanRange(1.26, 2.04, 99, 1), [1.3, 2]);
  assertEquals(cleanRange(500, 1000, 99, 1), [99, 99]);
  const row = normalizeJob(extracted({ experienceMin: 5, experienceMax: 2, salaryMin: 900000, salaryMax: 300000 }), NOW);
  assertEquals([row.experience_min, row.experience_max], [2, 5]);
  assertEquals([row.salary_min, row.salary_max], [300000, 900000]);
});

Deno.test('salary: currency only kept with an amount, upper-cased ISO code', () => {
  assertEquals(cleanCurrency('inr'), 'INR');
  assertEquals(cleanCurrency('₹'), 'INR');
  assertEquals(cleanCurrency('Rupees'), null);
  assertEquals(cleanCurrency('US'), null);
  const row = normalizeJob(extracted({ salaryMin: null, salaryMax: null, salaryCurrency: 'INR', salaryPeriod: 'year' }), NOW);
  assertEquals(row.salary_currency, null);
  assertEquals(row.salary_period, null);
});

Deno.test('apply URL: https only, absolute, no credentials, length-capped', () => {
  assertEquals(cleanApplyUrl('https://jobs.example.in/apply?id=1'), 'https://jobs.example.in/apply?id=1');
  assertEquals(cleanApplyUrl('http://jobs.example.in/apply'), null);
  assertEquals(cleanApplyUrl('javascript:alert(1)'), null);
  assertEquals(cleanApplyUrl('www.example.com/apply'), null);
  assertEquals(cleanApplyUrl('https://user:pw@example.com'), null);
  assertEquals(cleanApplyUrl('https://localhost/apply'), null);
  assertEquals(cleanApplyUrl('https://example.com/a b'), null);
  assertEquals(cleanApplyUrl(`https://example.com/${'a'.repeat(600)}`), null);
});

Deno.test('deadline: real dates only, recent past allowed, far past/future dropped', () => {
  assertEquals(cleanDeadline('2026-12-31', NOW), '2026-12-31');
  assertEquals(cleanDeadline('2026-12-01', NOW), '2026-12-01'); // 17 days ago: still useful
  assertEquals(cleanDeadline('2026-10-01', NOW), null); // long gone
  assertEquals(cleanDeadline('2031-01-01', NOW), null); // misread
  assertEquals(cleanDeadline('2027-02-30', NOW), null); // not a date
  assertEquals(cleanDeadline('31/12/2026', NOW), null);
  assertEquals(cleanDeadline('2026-12-31T00:00:00Z', NOW), null);
  assertStrictEquals(cleanDeadline(null, NOW), null);
});

Deno.test('unknown enum values fall back to unknown', () => {
  const row = normalizeJob(extracted({ workMode: 'wfh' as never, employmentType: 'gig' as never }), NOW);
  assertEquals(row.work_mode, 'unknown');
  assertEquals(row.employment_type, 'unknown');
});
