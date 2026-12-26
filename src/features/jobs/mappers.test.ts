import { JOB_FIT_FORMULA_VERSION } from '@contracts/job';
import { mapUserJobDetail, mapUserJobRow, mapUserJobRows, parseFit, toFitScore } from './mappers';
import { addPicked, moveImage } from './tray-logic';
import { closeMatches, explainComponent, fitComponentOrder, onlyListedSkills, verifiedSkills, weightPct } from './fit-copy';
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
      fitUnlocked: false,
      trackerStatus: 'applied',
      addedAt: '2026-12-10T10:00:00Z',
      appliedAt: null,
      nextFollowupAt: null,
      interviewDates: [],
      deadline: null,
      hasAppliedResume: false,
    });
    expect(mapUserJobRow(row({ jobs: { id: 'j1', title: 'A', deadline: '2026-12-31' } }))?.deadline).toBe('2026-12-31');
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
    expect(fit.components).toEqual({ requiredSkills: 0.5, preferredSkills: 1, experience: 1, role: 0, education: 0, keywords: 0.3, location: 0 });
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
    for (const key of fitComponentOrder(fit)) expect(explainComponent(key, fit, job).length).toBeGreaterThan(10);
    expect(explainComponent('requiredSkills', fit, job)).toBe('You have 1 of the 2 must-have skills they list.');
    expect(fitComponentOrder(fit)[0]).toBe('requiredSkills');
    // Saved before formula 3: no role part to show yet.
    expect(fitComponentOrder(fit)).not.toContain('role');
  });

  it('reads a formula 3 score: its own weights, skill evidence, close matches and relevant years', () => {
    const weights = { requiredSkills: 0.28, preferredSkills: 0.1, experience: 0.2, role: 0.2, education: 0.05, keywords: 0.07, location: 0.1 };
    const fit = parseFit({
      score: 71,
      components: { requiredSkills: 0.8, preferredSkills: 1, experience: 0.9, role: 0.6, education: 1, keywords: 0.7, location: 1 },
      weights,
      band: 'senior',
      matchedSkills: ['SQL', 'Python'],
      missingRequiredSkills: ['Power BI'],
      missingPreferredSkills: [],
      skills: [
        { name: 'SQL', required: true, evidence: 'work', credit: 1, months: 30, lastUsedMonthsAgo: 0 },
        { name: 'Python', required: true, evidence: 'listed', credit: 0.75 },
        { name: 'Power BI', required: true, evidence: 'related', credit: 0.5, via: 'Tableau' },
        { name: 'Junk', evidence: 'guessed' },
      ],
      relevantYears: 4.5,
      knockouts: [{ id: 'leadership_gap', penalty: 10, message: 'This role leads a team.' }],
      formulaVersion: JOB_FIT_FORMULA_VERSION,
    })!;
    expect(fit.formulaVersion).toBe(JOB_FIT_FORMULA_VERSION);
    expect(fit.weights).toEqual(weights);
    expect(fit.band).toBe('senior');
    expect(fit.skills?.map((s) => s.name)).toEqual(['SQL', 'Python', 'Power BI']);
    expect(fit.knockouts.map((k) => k.id)).toEqual(['leadership_gap']);
    expect(fitComponentOrder(fit).slice(0, 3)).toEqual(['requiredSkills', 'experience', 'role']);
    expect(weightPct('role', fit)).toBe(20);
    expect(closeMatches(fit)).toEqual(['Power BI (you have Tableau)']);
    expect(onlyListedSkills(fit)).toEqual(['Python']);
    const job = mapUserJobDetail({ jobs: { id: 'j', title: 'T', required_skills: ['SQL', 'Python', 'Power BI'], experience_min: 4 } })!.job;
    expect(explainComponent('requiredSkills', fit, job)).toBe('You have 2 of the 3 must-have skills they list. 1 of the 2 you have is shown in your work or projects, or verified.');
    expect(explainComponent('experience', fit, job)).toMatch(/about 4.5 years of your experience as relevant/);
    expect(explainComponent('role', fit, job)).toMatch(/partly like this one/);
  });

  it('reads skills verified and practised in sprints (formula 6)', () => {
    const fit = parseFit({
      score: 64,
      components: { requiredSkills: 0.85, preferredSkills: 0.85, experience: 1, role: 0.5, education: 1, keywords: 0.5, location: 1 },
      matchedSkills: ['SQL', 'Excel', 'Python'],
      missingRequiredSkills: [],
      missingPreferredSkills: [],
      skills: [
        { name: 'SQL', required: true, evidence: 'verified', credit: 0.9 },
        { name: 'Excel', required: true, evidence: 'practised', credit: 0.8 },
        { name: 'Python', required: true, evidence: 'listed', credit: 0.75 },
      ],
      knockouts: [],
      formulaVersion: 6,
    })!;
    expect(fit.formulaVersion).toBe(6);
    expect(fit.skills?.map((s) => s.evidence)).toEqual(['verified', 'practised', 'listed']);
    expect(verifiedSkills(fit)).toEqual(['SQL']);
    // Practised but not shown in use: the "add a line that shows it" tip still applies.
    expect(onlyListedSkills(fit)).toEqual(['Excel', 'Python']);
    const job = mapUserJobDetail({ jobs: { id: 'j', title: 'T', required_skills: ['SQL', 'Excel', 'Python'] } })!.job;
    expect(explainComponent('requiredSkills', fit, job)).toBe('You have 3 of the 3 must-have skills they list. 1 of the 3 you have is shown in your work or projects, or verified.');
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
