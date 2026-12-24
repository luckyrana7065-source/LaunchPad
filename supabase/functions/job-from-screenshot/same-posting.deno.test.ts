import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { type NormalizedJob, normalizeJob, UNTITLED_ROLE } from './normalize.ts';
import { mergeReadings, samePosting, textOverlap } from './same-posting.ts';
import { extracted } from './testing.ts';

const NOW = new Date('2026-12-24T12:00:00Z');
const FULL = `We are hiring a data analyst to join our merchandising team in the city office. You will build weekly sales reports for 120 stores and help category managers decide what to stock next season.
Requirements
Strong SQL with joins and window functions
Power BI or Tableau for dashboards
Good to have
Python and basic statistics for forecasting demand across every region we serve`;
const PART = FULL.split('\n').slice(0, 4).join('\n');
const OTHER = 'Our finance team wants a careful person who reconciles vendor invoices each month, prepares tax filings with the auditors, answers questions from suppliers by phone, and keeps the ledger clean before every quarterly close and yearly audit. You should know accounting standards well and enjoy explaining numbers to colleagues who do not work with them.';
const job = (x: Partial<NormalizedJob> = {}): NormalizedJob => ({ ...normalizeJob(extracted({ descriptionText: FULL }), NOW), ...x });

Deno.test('the same text is the same posting, however the header was shown', () => {
  const a = job();
  assert(samePosting(a, job({ location: 'Bangalore' })));
  assert(samePosting(a, job({ location: null, company_name: null })));
  assert(samePosting(a, job({ company_name: 'Acme Analytics Pvt. Ltd.' })));
  assert(samePosting(a, job({ company_name: 'AA Global' }))); // word for word the same: a short name for the company
  assert(samePosting(a, job({ title: 'Data Analyst (Merchandising)' })));
  assert(samePosting(a, job({ title: UNTITLED_ROLE })));
  assert(samePosting(a, job({ description_text: PART, company_name: null })));
});

Deno.test('another city, level, title, company or text is another job', () => {
  const a = job();
  assertFalse(samePosting(a, job({ location: 'Pune' })));
  assertFalse(samePosting(job({ experience_min: 2 }), job({ experience_min: 5 })));
  assertFalse(samePosting(a, job({ title: 'Business Analyst' })));
  assertFalse(samePosting(job({ title: 'Manager, Data' }), job({ title: 'Senior Manager, Data' })));
  assertFalse(samePosting(a, job({ company_name: 'Zentrix Labs', description_text: `${PART}\nYou will also travel to stores every month and train new managers on the reports we build for them` })));
  assertFalse(samePosting(a, job({ description_text: OTHER })));
});

Deno.test('with little text, only the same title at the same company counts', () => {
  assert(samePosting(job(), job({ description_text: 'Apply today' })));
  assertFalse(samePosting(job(), job({ description_text: 'Apply today', company_name: null })));
  assertEquals(textOverlap(FULL, 'Apply today'), null);
});

Deno.test('the fuller reading decides what the job asks for, whichever came first', () => {
  const full = job({ required_skills: ['SQL', 'Power BI or Tableau'], preferred_skills: ['Python'], experience_min: 3, location: null });
  const part = job({ description_text: PART, required_skills: ['SQL'], preferred_skills: [], experience_min: null, experience_max: null });
  const [ab, ba] = [mergeReadings(full, part), mergeReadings(part, full)];
  assertEquals(ab, ba);
  assertEquals([ab.required_skills, ab.experience_min, ab.location, ab.description_text], [['SQL', 'Power BI or Tableau'], 3, 'Bengaluru, Karnataka', FULL]);
});

Deno.test('reading the same post again keeps the first reading; a new deadline or pay is taken', () => {
  const first = job({ required_skills: ['SQL', 'Python'] });
  const again = job({ required_skills: ['SQL'], deadline: '2027-01-20', salary_max: 900000 });
  const m = mergeReadings(again, first);
  assertEquals([m.required_skills, m.deadline, m.salary_max], [['SQL', 'Python'], '2027-01-20', 900000]);
});

Deno.test('a rewritten post says what it says now', () => {
  const m = mergeReadings(job({ description_text: OTHER, required_skills: ['Accounting'] }), job());
  assertEquals([m.required_skills, m.description_text], [['Accounting'], OTHER]);
  // Much shorter and different: more likely another part of the page than a new version.
  assertEquals(mergeReadings(job({ description_text: 'Perks and how to apply', required_skills: [] }), job()), job());
});
