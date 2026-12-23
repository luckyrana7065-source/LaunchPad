import { mapUserJobDetail, mapUserJobRow, mapUserJobRows, parseFit, toFitScore } from './mappers';
import { addPicked, moveImage } from './tray-logic';
import { explainComponent, FIT_COMPONENT_ORDER } from './fit-copy';
import { scanMessageAt } from './components/scan-progress-logic';

const row = (over: Record<string, unknown> = {}) => ({
  job_id: 'j1',
  fit_score: 72,
  tracker_status: 'applied',
  created_at: '2026-12-10T10:00:00Z',
  jobs: { id: 'j1', title: ' Data Analyst ', company_name: 'Acme', location: 'Pune', created_at: '2026-12-01T00:00:00Z' },
  ...over,
});

describe('job list mapping', () => {
  it('maps a joined row', () => {
    expect(mapUserJobRow(row())).toEqual({
      jobId: 'j1',
      title: 'Data Analyst',
      company: 'Acme',
      location: 'Pune',
      fitScore: 72,
      fitVersion: 1,
      trackerStatus: 'applied',
      addedAt: '2026-12-10T10:00:00Z',
      appliedAt: null,
      nextFollowupAt: null,
      interviewDates: [],
      hasAppliedResume: false,
    });
  });
  it('reads which fit formula the saved score came from', () => {
    expect(mapUserJobRow(row({ fit_version: '2' }))?.fitVersion).toBe(2);
    expect(mapUserJobRow(row({ fit_version: null }))?.fitVersion).toBe(1);
  });
  it('accepts the join as an array and survives partial data', () => {
    const m = mapUserJobRow(row({ jobs: [{ id: 'j1', title: null }], fit_score: null, tracker_status: 'weird', created_at: null }));
    expect(m).toMatchObject({ title: 'Untitled role', company: null, fitScore: null, trackerStatus: 'saved', addedAt: '' });
  });
  it('drops rows without a job and sorts newest first', () => {
    const list = mapUserJobRows([
      row({ job_id: 'a', jobs: { id: 'a', title: 'A' }, created_at: '2026-12-01T00:00:00Z' }),
      row({ jobs: null }),
      'junk',
      row({ job_id: 'b', jobs: { id: 'b', title: 'B' }, created_at: '2026-12-15T00:00:00Z' }),
    ]);
    expect(list.map((i) => i.jobId)).toEqual(['b', 'a']);
    expect(mapUserJobRows(null)).toEqual([]);
  });
  it('clamps and rounds scores', () => {
    expect(toFitScore('88.6')).toBe(89);
    expect(toFitScore(140)).toBe(100);
    expect(toFitScore('x')).toBeNull();
  });
});

const fitJson = {
  score: 64,
  components: { requiredSkills: 0.5, preferredSkills: 1, experience: 2, education: 'x', keywords: 0.3 },
  matchedSkills: ['SQL', 5],
  missingRequiredSkills: ['Python'],
  missingPreferredSkills: [],
  knockouts: [{ id: 'experience_gap', penalty: 10, message: 'Needs 3+ years' }, { id: 'bogus', message: 'x' }],
  formulaVersion: 1,
};

describe('fit and detail mapping', () => {
  it('parses a stored fit defensively', () => {
    const fit = parseFit(fitJson)!;
    expect(fit.score).toBe(64);
    expect(fit.components).toEqual({ requiredSkills: 0.5, preferredSkills: 1, experience: 1, education: 0, keywords: 0.3, location: 0 });
    expect(fit.matchedSkills).toEqual(['SQL']);
    expect(fit.knockouts).toEqual([{ id: 'experience_gap', penalty: 10, message: 'Needs 3+ years' }]);
    expect(parseFit(null)).toBeNull();
    expect(parseFit({ score: 'n/a' })).toBeNull();
  });
  it('maps the detail row with numeric strings and an unsafe apply URL', () => {
    const d = mapUserJobDetail({
      fit_breakdown: fitJson,
      tracker_status: 'interview',
      applied_at: null,
      jobs: { id: 'j1', title: 'Analyst', salary_min: '500000.00', required_skills: ['SQL', null], apply_url: 'http://x.com', work_mode: 'mars' },
    })!;
    expect(d.job.salary_min).toBe(500000);
    expect(d.job.required_skills).toEqual(['SQL']);
    expect(d.job.apply_url).toBeNull();
    expect(d.job.work_mode).toBe('unknown');
    expect(d.trackerStatus).toBe('interview');
    expect(mapUserJobDetail({ jobs: null })).toBeNull();
  });
  it('explains every component in plain English', () => {
    const fit = parseFit(fitJson)!;
    const job = mapUserJobDetail({ jobs: { id: 'j', title: 'T', required_skills: ['SQL', 'Python'], experience_min: 2 } })!.job;
    for (const key of FIT_COMPONENT_ORDER) expect(explainComponent(key, fit, job).length).toBeGreaterThan(10);
    expect(explainComponent('requiredSkills', fit, job)).toBe('You have 1 of the 2 must-have skills they list.');
    expect(FIT_COMPONENT_ORDER[0]).toBe('requiredSkills');
  });
});

describe('tray logic', () => {
  const a = { id: 'a', uri: 'u1' };
  const b = { id: 'b', uri: 'u2' };
  const c = { id: 'c', uri: 'u3' };
  it('adds up to the max and skips duplicates', () => {
    expect(addPicked([a], [a, b, c, { id: 'd', uri: 'u4' }], 3)).toEqual([a, b, c]);
  });
  it('reorders', () => {
    expect(moveImage([a, b, c], 'c', -1)).toEqual([a, c, b]);
    expect(moveImage([a, b, c], 'a', -1)).toEqual([a, b, c]);
  });
});

it('rotates scan messages, then reassures on slow reads', () => {
  expect(scanMessageAt(0)).toBe('Reading your screenshot…');
  expect(scanMessageAt(3500)).toBe('Finding the job title and company…');
  expect(scanMessageAt(29_000)).toBe('Working out your fit…');
  expect(scanMessageAt(31_000)).toMatch(/few more seconds/);
});

describe('application fields', () => {
  it('maps interview dates (valid, unique, oldest first), notes and the résumé sent', () => {
    const d = mapUserJobDetail({
      jobs: { id: 'j1', title: 'Analyst' },
      tracker_status: 'interview',
      interview_dates: ['2026-12-30T05:00:00+00:00', 'bad', '2026-12-24T05:00:00Z', '2026-12-30T05:00:00Z'],
      next_followup_at: '2026-12-28T04:30:00Z',
      notes: 'Called HR',
      applied_resume_id: 'r1',
      applied_resume_title: 'Main',
    });
    expect(d?.interviewDates).toEqual(['2026-12-24T05:00:00.000Z', '2026-12-30T05:00:00.000Z']);
    expect(d?.appliedResume).toEqual({ id: 'r1', title: 'Main' });
    expect([d?.notes, d?.nextFollowupAt]).toEqual(['Called HR', '2026-12-28T04:30:00Z']);
    const bare = mapUserJobDetail({ jobs: { id: 'j1', title: 'Analyst' } });
    expect([bare?.interviewDates, bare?.notes, bare?.appliedResume]).toEqual([[], '', null]);
  });

  it('keeps the frozen résumé even after the original is deleted', () => {
    expect(mapUserJobDetail({ jobs: { id: 'j1' }, applied_resume_id: null, applied_resume_title: 'Old' })?.appliedResume).toEqual({ id: null, title: 'Old' });
  });
});
