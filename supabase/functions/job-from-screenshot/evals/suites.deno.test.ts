// Every job posting case, proven without a model: its reference answer goes through the real prompt
// code and schema and passes, and typical misreadings are caught.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { ExtractedJob } from '../../_shared/contracts/job.ts';
import { missedMistakes, nearCopies, wrongReferences } from '../../_shared/evals/offline.ts';
import { PASTED_CASES } from './cases/pasted.ts';
import { JOB_SUITES } from './suites.ts';

const [jobs] = JOB_SUITES;
const posting = new Set(jobs.cases.filter((c) => (c.good as ExtractedJob).isJobPosting).map((c) => c.id));

Deno.test('job posts: at least 40 different postings, some of them not a job, no case twice', async () => {
  const ids = jobs.cases.map((c) => c.id);
  assertEquals(new Set(ids).size, ids.length);
  assert(ids.filter((id) => !id.endsWith('-text')).length >= 40, `${ids.length}`);
  assert(ids.length - posting.size >= 5, `${ids.length - posting.size} are not a job`);
  assertEquals(await nearCopies({ ...jobs, cases: jobs.cases.filter((c) => !c.id.endsWith('-text')) }), []);
});

Deno.test('job posts: every pasted text is one the app would accept', () => {
  for (const c of PASTED_CASES) {
    assert(c.text.length >= 80 && c.text.length <= 15_000, c.id);
    assert(!/^[~?] /m.test(c.text), `${c.id} still has its marks`);
  }
});

Deno.test('Reading a job post: every reference answer passes', async () => {
  assertEquals(await wrongReferences(jobs), []);
});

Deno.test('Reading a job post: guessed pay, invented skills, summaries and the wrong verdict are caught', async () => {
  const real = (change: (g: ExtractedJob) => ExtractedJob) => (g: ExtractedJob, c: { id: string }) => (posting.has(c.id) ? change(g) : null);
  assertEquals(await missedMistakes(jobs, real((g) => ({ ...g, salaryMin: 720000, salaryMax: 990000, salaryPeriod: 'year', salaryCurrency: 'INR' }))), []);
  assertEquals(await missedMistakes(jobs, real((g) => ({ ...g, requiredSkills: [...g.requiredSkills, 'Kubernetes'] })), 'no skills from outside the posting'), []);
  assertEquals(await missedMistakes(jobs, real((g) => ({ ...g, title: 'Candidate', companyName: null }))), []);
  assertEquals(await missedMistakes(jobs, (g: ExtractedJob) => ({ ...g, isJobPosting: !g.isJobPosting })), []);
  const summary = (g: ExtractedJob, c: { id: string }) => (c.id.startsWith('jp-') && posting.has(c.id) ? { ...g, descriptionText: 'A company is hiring for this role. Apply soon to join a great team.' } : null);
  assertEquals(await missedMistakes(jobs, summary, 'description keeps the posting'), []);
  assertEquals(await missedMistakes(jobs, summary, 'description adds nothing'), []);
});

Deno.test('Reading a job post: text from the page around the posting is caught', async () => {
  const around = (g: ExtractedJob, c: { id: string }) => {
    const lines = PASTED_CASES.find((x) => x.id === c.id)?.expect.descriptionMustNotContain;
    return lines?.length ? { ...g, descriptionText: `${g.descriptionText}\n${lines[0]}` } : null;
  };
  assertEquals(await missedMistakes(jobs, around, 'description leaves out the app around it'), []);
});
