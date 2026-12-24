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

Deno.test('experience: a figure under an "Experience" heading counts, company talk doesn’t', () => {
  assertEquals(years('Qualification\n- B.Tech\nExperience\n- Backend Development (3+ years)\nWhat we look for\nCurious people'), [3, null]);
  assertEquals(years('About us\nMinimum 25 years of experience in the market\nRequirements\nMinimum 2 years of experience'), [2, null]);
});

const POST = `About us: we use Java and React.
Key Responsibilities:
- Build RAG pipelines and prepare weekly sales reports
Requirements
• Strong SQL (joins, window functions)
• MS Excel: pivot tables, VLOOKUP
• Power BI or Tableau for dashboards
• Objection handling
Good to have
• Python (pandas)
Perks
• AWS training`;
const lists = (text: string, required: string[], preferred: string[] = []) => {
  const j = groundJob(read(text, { required_skills: required, preferred_skills: preferred }));
  return [j.required_skills, j.preferred_skills];
};

Deno.test('skills: the post’s own requirements are the list, however the model read them', () => {
  const want = [['SQL', 'Microsoft Excel', 'Power BI or Tableau', 'Objection handling'], ['Python', 'Retrieval-Augmented Generation']];
  assertEquals(lists(POST, ['SQL', 'Objection handling']), want);
  // Details of a listed skill, soft skills nobody asked for, and a plus read as a must.
  assertEquals(lists(POST, ['Pivot Tables', 'Window functions', 'Python', 'Dashboards', 'Teamwork', 'Java', 'AWS', 'Objection handling']), want);
  assertEquals(lists(POST, ['Power BI', 'Tableau', 'Objection handling'], ['SQL']), want);
});

Deno.test('skills: the model’s wording of the same skill is kept, and doing it twice changes nothing', () => {
  const once = groundJob(read(POST, { required_skills: ['MS Excel', 'Tableau or Power BI'] }));
  assertEquals(once.required_skills, ['SQL', 'MS Excel', 'Tableau or Power BI']);
  assertEquals(groundJob(once), once);
});

Deno.test('skills: a vague post gives what it names, not the model’s summaries of it', () => {
  const vague = 'Your key responsibilities\nSkilled in leveraging AI tools and frameworks to design innovative technical architectures.\nExperience\n- Backend Development (3+ years)\nWhat we look for\nPeople who are agile, curious and mindful.';
  const want = [['Backend Development', 'Artificial Intelligence'], []];
  const sorted = ([r, p]: string[][]) => [[...r].sort().reverse(), p];
  assertEquals(sorted(lists(vague, ['AI-driven consulting', 'AI tools and frameworks', 'Technical architecture', 'Agile'])), want);
  assertEquals(sorted(lists(vague, [])), want);
});

Deno.test('skills: a post with no list and no reading stays empty; one with no known skill keeps the model’s list', () => {
  assertEquals(lists('Come and build things with us. Great team.', []), [[], []]);
  assertEquals(lists('Requirements\nICU care\nVentilator handling', ['ICU care', 'Ventilator handling']), [['ICU care', 'Ventilator handling'], []]);
});

Deno.test('skills: a module is kept with its product, and must and plus in one line are told apart', () => {
  assertEquals(lists('Must have skills : SAP ABAP\nGood to have skills : SAP HANA\nProficiency in SAP.', []), [['SAP ABAP'], ['SAP HANA']]);
  assertEquals(lists('Must have: SQL, Excel. Good to have: Python.', []), [['SQL', 'Microsoft Excel'], ['Python']]);
});
