import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { CandidateRecords } from '../job-from-screenshot/candidate.ts';
import { EMPTY_RESUME, type ResumeContent } from '../_shared/contracts/resume.ts';
import type { JobSummary } from '../_shared/contracts/job.ts';
import { FakeStore } from '../job-from-screenshot/testing.ts';
import { atStage, gains, jobNamesSkill, type MatchBefore, matchChange, readMatchBefore } from './match.ts';

const NOW = new Date('2026-12-23T00:00:00Z');
const USER = 'user-1';

function job(id: string, fields: Partial<JobSummary> = {}): JobSummary {
  return {
    id,
    title: 'Junior Data Analyst',
    company_name: 'Acme',
    location: 'Bengaluru',
    work_mode: 'onsite',
    employment_type: 'full_time',
    required_skills: ['SQL', 'Power BI', 'MS Excel', 'Python'],
    preferred_skills: [],
    experience_min: 0,
    experience_max: 1,
    education: null,
    salary_min: null,
    salary_max: null,
    salary_currency: null,
    salary_period: null,
    description_text: 'Write SQL, build Power BI dashboards and keep MS Excel trackers. Some Python.',
    apply_url: null,
    deadline: null,
    created_at: '2026-12-01T00:00:00Z',
    ...fields,
  };
}

/** A fresher whose résumé lists SQL, Excel and Python, and shows none of them in use. */
const RESUME: ResumeContent = { ...EMPTY_RESUME, headline: 'Data Analyst', skills: [{ label: 'Skills', items: ['SQL', 'MS Excel', 'Python'] }] };
const records = (progress = { verified: [] as string[], practised: [] as string[] }): CandidateRecords => ({
  main: { id: 'r1', content: RESUME },
  copies: [],
  skillNames: [],
  onboarding: { education_level: 3, experience_level: 'none', preferred_city: 'Bengaluru', open_to_relocate: null, remote_preferred: null },
  progress,
});
const before = (jobs: JobSummary[], progress?: { verified: string[]; practised: string[] }): MatchBefore => ({ jobs, records: records(progress) });

Deno.test('a job names a skill in its lists, its title or its description', () => {
  assert(jobNamesSkill(job('a'), 'Power BI'));
  assert(jobNamesSkill(job('a', { required_skills: [], description_text: 'You will build Power BI reports.' }), 'Power BI'));
  assert(jobNamesSkill(job('a', { title: 'Power BI Developer', required_skills: [], description_text: null }), 'Power BI'));
  assert(jobNamesSkill(job('a'), 'Excel'), 'the same skill in other words');
  assert(!jobNamesSkill(job('a'), 'Figma'));
});

Deno.test('atStage changes only that skill', () => {
  const src = { resume: null, skillNames: [], onboarding: null, progress: { verified: ['Tableau'], practised: ['SQL', 'Excel'] } };
  assertEquals(atStage(src, 'SQL', 'verified').progress, { verified: ['Tableau', 'SQL'], practised: ['Excel'] });
  assertEquals(atStage(src, 'sql', null).progress, { verified: ['Tableau'], practised: ['Excel'] });
  assertEquals(atStage(src, 'Python', 'learning').progress, { verified: ['Tableau'], practised: ['SQL', 'Excel'] });
});

Deno.test('verifying a missing skill raises the jobs that ask for it, and the new scores are to be saved', () => {
  const b = before([job('a'), job('b', { company_name: null })]);
  const { match, save } = matchChange(b, 'Power BI', 'practised', 'verified', NOW);
  assertEquals(save.map((s) => s.jobId), ['a', 'b']);
  assertEquals(match?.kind, 'now');
  assertEquals(match?.count, 2);
  for (const j of match!.jobs) assert(j.after > j.before, `${j.jobId}: ${j.before} → ${j.after}`);
  assertEquals(save[0].fit?.skills?.find((s) => s.name === 'Power BI')?.evidence, 'verified');
  assertEquals(match!.jobs.find((j) => j.jobId === 'b')?.company, null);
});

Deno.test('Basics or Practice on a skill the person doesn’t list: nothing saved, and what verifying would do', () => {
  // Learning counts the same as nothing: no re-score at all.
  const basics = matchChange(before([job('a')]), 'Power BI', null, 'learning', NOW);
  assertEquals(basics.save, []);
  assertEquals(basics.match?.kind, 'ifVerified');
  assert(basics.match!.jobs[0].after > basics.match!.jobs[0].before);
  // Practised is re-scored and saved, but a skill not listed gains nothing from it.
  const practice = matchChange(before([job('a')]), 'Power BI', 'learning', 'practised', NOW);
  assertEquals(practice.save.length, 1);
  assertEquals(practice.save[0].fit?.skills?.find((s) => s.name === 'Power BI')?.evidence, 'missing');
  assertEquals(practice.match?.kind, 'ifVerified');
});

Deno.test('practising a listed skill is saved; the screen shows a rise if one shows, else what verifying would do', () => {
  const { match, save } = matchChange(before([job('a')]), 'SQL', null, 'practised', NOW);
  assertEquals(save.length, 1);
  assertEquals(save[0].fit?.skills?.find((s) => s.name === 'SQL')?.evidence, 'practised');
  assert(match !== null);
  assert(match.jobs.every((j) => j.after > j.before));
});

Deno.test('a skill already verified: no change, nothing saved', () => {
  const b = before([job('a')], { verified: ['Power BI'], practised: [] });
  assertEquals(matchChange(b, 'Power BI', 'verified', 'verified', NOW), { match: null, save: [] });
});

Deno.test('the biggest gains first, at most three named, all counted', () => {
  const scored = (scores: number[]) => scores.map((score, i) => ({ job: job(`j${i}`, { title: `Job ${i}` }), fit: { score } as never }));
  const up = gains(scored([50, 60, 70, 80, 90]), scored([55, 70, 71, 80, 98]));
  assertEquals(up.map((j) => j.jobId), ['j1', 'j4', 'j0', 'j2']);
  const b = before([1, 2, 3, 4].map((i) => job(`k${i}`, { title: `Analyst ${i}` })));
  const { match } = matchChange(b, 'Power BI', 'practised', 'verified', NOW);
  assertEquals(match?.jobs.length, 3);
  assertEquals(match?.count, 4);
});

Deno.test('readMatchBefore: only open, checked jobs that name the skill', async () => {
  const store = new FakeStore();
  const a = store.addJob({ fingerprint: null, title: 'Data Analyst', required_skills: ['Power BI'] });
  const b = store.addJob({ fingerprint: null, title: 'Designer', required_skills: ['Figma'], description_text: null });
  const c = store.addJob({ fingerprint: null, title: 'BI Analyst', required_skills: ['Power BI'] });
  const d = store.addJob({ fingerprint: null, title: 'Analyst', required_skills: ['Power BI'] });
  const link = (id: string, tracker_status = 'saved', unlocked = true) =>
    store.userJobs.push({ user_id: USER, job_id: id, fit_score: null, fit_breakdown: null, tracker_status, fit_unlocked_at: unlocked ? '2026-12-18T00:00:00Z' : null });
  link(a.id);
  link(b.id);
  link(c.id, 'rejected');
  link(d.id, 'saved', false);
  store.progress[USER] = { verified: ['SQL'], practised: [] };
  const got = await readMatchBefore(store, USER, 'Power BI');
  assertEquals(got?.jobs.map((j) => j.id), [a.id]);
  assertEquals(got?.records.progress, { verified: ['SQL'], practised: [] });
  assertEquals(await readMatchBefore(store, USER, 'Kotlin'), null);
});
