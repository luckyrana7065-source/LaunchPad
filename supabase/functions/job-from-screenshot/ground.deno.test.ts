import { assertEquals } from 'jsr:@std/assert@1';
import { groundJob, statedExperience } from './ground.ts';
import { type NormalizedJob, normalizeJob } from './normalize.ts';
import { extracted } from './testing.ts';

const NOW = new Date('2026-12-24T12:00:00Z');
const read = (text: string, x: Partial<NormalizedJob> = {}): NormalizedJob => ({
  ...normalizeJob(extracted({ descriptionText: text }), NOW), experience_min: null, experience_max: null, required_skills: ['Teamwork'], preferred_skills: [], ...x,
});
const years = (text: string) => {
  const y = statedExperience(text)?.years;
  return y ? [y.min, y.max] : null;
};

Deno.test('years: the figure for the whole job, not for one skill', () => {
  assertEquals(years('We need 6+ years of experience in analytics, with 3+ years leading a team.'), [6, null]);
  assertEquals(years('Experience: 2-4 years\n5+ years of experience in SQL'), [2, 4]);
  assertEquals(years('Experience: 2 years to 4 years'), [2, 4]);
  assertEquals(years('Minimum 2 years, maximum 5 years of experience'), [2, 5]);
  assertEquals(years('At least five (5) years experience'), [5, null]);
  assertEquals(years('5+ years of experience in a product company'), [5, null]);
});

Deno.test('years that are not asked of the person are left alone', () => {
  for (const t of ['We have 20 years of experience in retail', 'Our 12 years of experience shows', 'Service bond of 2 years', 'Minimum 15 years of full time education', 'Upto 3 years experience', '8 years experience is a plus', 'Reply within 5 days', '']) {
    assertEquals(years(t), null, t);
  }
  assertEquals(years('Minimum 15 years of full time education is required\nMinimum 3 year(s) of experience is required'), [3, null]);
});

Deno.test('experience: a missed or per-skill figure is put right, one from outside the text stands', () => {
  const text = '6+ years of experience in analytics, 3+ years of experience leading a team';
  const got = (x: Partial<NormalizedJob>, t = text) => {
    const j = groundJob(read(t, x));
    return [j.experience_min, j.experience_max];
  };
  assertEquals(got({}), [6, null]);
  assertEquals(got({ experience_min: 3 }), [6, null]);
  assertEquals(got({ experience_min: 6, experience_max: 9 }), [6, 9]);
  assertEquals(got({ experience_min: 0, experience_max: 1 }), [0, 1]); // a "0-1 years" label above the text
  assertEquals(got({ experience_min: 2 }, 'Experience: 2-4 years'), [2, 4]);
  assertEquals(got({ experience_min: 2 }, 'No figures here'), [2, null]);
});

const POST = `About us: we use Java and React.
Key Responsibilities:
- Build RAG pipelines and work with marketing teams
Requirements
• Strong SQL (joins, window functions)
• MS Excel: pivot tables, VLOOKUP
• Power BI or Tableau for dashboards
Good to have
• Python (pandas)
Perks
• AWS training`;

Deno.test('skills: what the requirements name and the reading missed is added; the rest of the post is not', () => {
  const j = groundJob(read(POST));
  assertEquals(j.required_skills, ['Teamwork', 'SQL', 'Microsoft Excel', 'Power BI or Tableau']);
  assertEquals(j.preferred_skills, ['Python']);
});

Deno.test('skills: nothing already read is added again, moved or removed, and doing it twice changes nothing', () => {
  const full = read(POST, { required_skills: ['SQL', 'Excel', 'Tableau or Power BI', 'Python'], preferred_skills: [] });
  assertEquals(groundJob(full), full);
  const once = groundJob(read(POST));
  assertEquals(groundJob(once), once);
});

Deno.test('skills: an empty reading stays empty, so Job Fit reads the text and says so', () => {
  const j = groundJob(read(POST, { required_skills: [] }));
  assertEquals([j.required_skills, j.preferred_skills], [[], []]);
});
