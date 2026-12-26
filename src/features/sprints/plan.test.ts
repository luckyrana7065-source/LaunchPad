import type { SkillGap, StreakState } from '@contracts/sprint';
import { indiaDay, jobMoments, levelFor, nextStep, skillForJob, skillProgress, skillStages, openSprintToday, reasonFor, streakToday, suggestedSkill, type NextStepInput } from './plan';
import type { JobListItem } from '@/features/jobs/types';
import type { SprintHistoryItem } from './types';

const TODAY = '2026-12-22';
const s = (over: Partial<SprintHistoryItem>): SprintHistoryItem => ({
  id: 'x',
  skillId: 'sql',
  skillName: 'SQL',
  level: 0,
  minutes: 10,
  completed: true,
  day: '2026-12-20',
  ...over,
});
const gap = (over: Partial<SkillGap>): SkillGap => ({
  skillId: 'sql',
  name: 'SQL',
  fromGoal: false,
  jobs: 2,
  weight: 2,
  ...over,
});
const streak = (over: Partial<StreakState> = {}): StreakState => ({
  current: 2,
  longest: 4,
  doneToday: false,
  freezeAvailable: true,
  lastDay: '2026-12-21',
  ...over,
});

describe('skill stages', () => {
  const badge = (skillId: string, name: string) => ({ skillId, name, earnedAt: '2026-12-21T10:00:00Z' });
  const history = [
    s({ id: '5', skillId: 'py', skillName: 'Python', level: 0, completed: false }),
    s({ id: '4', skillId: 'sql', skillName: 'SQL', level: 2 }),
    s({ id: '3', skillId: 'xl', skillName: 'Excel', level: 1 }),
    s({ id: '2', skillId: 'xl', skillName: 'Excel', level: 0 }),
    s({ id: '1', skillId: 'bi', skillName: 'Power BI', level: 0 }),
  ];

  it('Basics done is Learning, Practice done (or Prove it not passed) is Practised, the badge is Verified', () => {
    expect(skillStages([badge('sql', 'SQL')], history)).toEqual([
      { skillId: 'sql', name: 'SQL', stage: 'verified' },
      { skillId: 'xl', name: 'Excel', stage: 'practised' },
      { skillId: 'bi', name: 'Power BI', stage: 'learning' },
    ]);
    expect(skillStages([], history)[0]).toEqual({ skillId: 'sql', name: 'SQL', stage: 'practised' });
  });

  it('a sprint started but not finished counts for nothing; a badge with no sprint in the history comes last', () => {
    const stages = skillStages([badge('tab', 'Tableau')], history);
    expect(stages.map((x) => x.skillId)).not.toContain('py');
    expect(stages.at(-1)).toEqual({ skillId: 'tab', name: 'Tableau', stage: 'verified' });
    expect(skillStages([], [])).toEqual([]);
  });

  it('gives Job Fit the verified and practised names', () => {
    expect(skillProgress([badge('sql', 'SQL')], history)).toEqual({ verified: ['SQL'], practised: ['Excel'] });
  });
});

describe('indiaDay', () => {
  it('rolls over at midnight in India, not UTC', () => {
    expect(indiaDay(new Date('2026-12-21T18:29:00Z'))).toBe('2026-12-21');
    expect(indiaDay(new Date('2026-12-21T18:30:00Z'))).toBe('2026-12-22');
  });
});

describe('a streak saved earlier', () => {
  const at = (day: string) => new Date(`${day}T06:00:00Z`);
  const saved = streak({ current: 3, doneToday: true, lastDay: TODAY });

  it('is still right the same day', () => {
    expect(streakToday(saved, at(TODAY))).toBe(saved);
  });
  it('the next day still stands, with today’s sprint to do', () => {
    expect(streakToday(saved, at('2026-12-23'))).toEqual({ ...saved, doneToday: false });
  });
  it('after a missed day only the server knows (a free day may have saved it)', () => {
    expect(streakToday(saved, at('2026-12-24'))).toBeUndefined();
  });
  it('someone without one yet has none to lose', () => {
    const none = streak({ current: 0, longest: 0, lastDay: null });
    expect(streakToday(none, at(TODAY))).toBe(none);
  });
});

describe('levels and open sprints', () => {
  it('moves up one level per finished sprint, ignoring unfinished ones', () => {
    expect(levelFor('sql', [])).toBe(0);
    expect(levelFor('sql', [s({ level: 0 }), s({ level: 1, completed: false })])).toBe(1);
    expect(levelFor('sql', [s({ level: 0 }), s({ level: 1 }), s({ level: 2 })])).toBe(2);
    expect(levelFor('excel', [s({ level: 1 })])).toBe(0);
  });

  it('finds today’s unfinished sprint at the current level only', () => {
    const open = s({ id: 'o', level: 1, completed: false, day: TODAY });
    expect(openSprintToday([open, s({ level: 0 })], TODAY)?.id).toBe('o');
    expect(openSprintToday([s({ level: 0, completed: false, day: '2026-12-21' })], TODAY)).toBeNull();
    // Started at basics, then finished basics in another sprint: the old one is no longer next.
    expect(openSprintToday([s({ level: 0, completed: false, day: TODAY }), s({ level: 0 })], TODAY)).toBeNull();
  });
});

describe('suggestedSkill', () => {
  it('picks up today’s open sprint first, then the top gap without a badge', () => {
    const open = s({
      skillId: 'excel',
      skillName: 'Excel',
      completed: false,
      day: TODAY,
    });
    expect(suggestedSkill([gap({})], [], [open], TODAY)).toMatchObject({
      skillId: 'excel',
      level: 0,
      gap: null,
    });
    expect(suggestedSkill([gap({}), gap({ skillId: 'py', name: 'Python' })], [{ skillId: 'sql', name: 'SQL', earnedAt: '' }], [], TODAY)).toMatchObject({
      skillId: 'py',
    });
    expect(suggestedSkill([gap({})], [], [s({ level: 0 })], TODAY)).toMatchObject({ skillId: 'sql', level: 1 });
    expect(suggestedSkill([], [], [], TODAY)).toBeNull();
  });

  it('explains the suggestion', () => {
    expect(reasonFor(gap({ fromGoal: true, jobs: 3 }))).toEqual({
      key: 'reason.goalAndJobs',
      count: 3,
    });
    expect(reasonFor(gap({ jobs: 1 }))).toEqual({
      key: 'reason.jobs',
      count: 1,
    });
    expect(reasonFor(gap({ fromGoal: true, jobs: 0 }))).toEqual({
      key: 'reason.goal',
      count: 0,
    });
    expect(reasonFor(null).key).toBe('reason.picked');
  });
});

describe('nextStep', () => {
  const now = new Date('2026-12-22T06:00:00Z');
  const base: NextStepInput = { resumeCount: 1, jobCount: 3, interview: null, followUp: null, deadline: null, streak: streak(), skill: null, minutes: 10, hasOpenSprint: false, now };
  const m = (at: string) => ({ jobId: 'j', title: 'Analyst', company: 'Acme', at });

  it('asks for a résumé first, but not before résumés have loaded', () => {
    expect(nextStep({ ...base, resumeCount: 0 }).kind).toBe('resume');
    expect(nextStep({ ...base, resumeCount: null }).kind).toBe('sprint');
  });

  it('puts an interview in the next 3 days first, even with a follow-up overdue', () => {
    expect(nextStep({ ...base, interview: m('2026-12-23T05:00:00Z'), followUp: m('2026-12-20T05:00:00Z') })).toMatchObject({ kind: 'interview', jobId: 'j' });
    expect(nextStep({ ...base, interview: m('2026-12-30T05:00:00Z') }).kind).toBe('sprint');
  });

  it('puts a due follow-up before the sprint, not a future one', () => {
    expect(nextStep({ ...base, followUp: m('2026-12-21T05:00:00Z') }).kind).toBe('followUp');
    expect(nextStep({ ...base, followUp: m('2026-12-25T05:00:00Z') }).kind).toBe('sprint');
  });

  it('puts a saved job closing within 2 days before a follow-up, but after a near interview', () => {
    const closing = (day: number) => m(new Date(2026, 11, day, 23, 59).toISOString());
    const today = { ...base, now: new Date(2026, 11, 22, 12) };
    expect(nextStep({ ...today, deadline: closing(24), followUp: m('2026-12-20T05:00:00Z') })).toMatchObject({ kind: 'deadline', jobId: 'j' });
    expect(nextStep({ ...today, deadline: closing(25) }).kind).toBe('sprint');
    expect(nextStep({ ...today, deadline: closing(22), interview: m(new Date(2026, 11, 23, 11).toISOString()) }).kind).toBe('interview');
  });

  it('suggests the sprint until it is done, then a first job, then nothing', () => {
    expect(nextStep(base)).toMatchObject({ kind: 'sprint', resume: false, minutes: 10 });
    expect(nextStep({ ...base, streak: streak({ doneToday: true }), hasOpenSprint: true })).toMatchObject({ kind: 'sprint', resume: true });
    expect(nextStep({ ...base, streak: streak({ doneToday: true }), jobCount: 0 }).kind).toBe('scan');
    expect(nextStep({ ...base, streak: streak({ doneToday: true }) }).kind).toBe('done');
  });

  it('without a streak loaded, still offers the sprint rather than "done"', () => {
    expect(nextStep({ ...base, streak: null }).kind).toBe('sprint');
    expect(nextStep({ ...base, streak: null, jobCount: 0 }).kind).toBe('scan');
  });
});

describe('jobMoments', () => {
  const now = new Date('2026-12-22T06:00:00Z');
  const job = (over: Partial<JobListItem>): JobListItem => ({
    jobId: 'a', title: 'A', company: null, location: null, fitScore: null, fitVersion: 2, fitUnlocked: true, trackerStatus: 'applied', addedAt: '2026-12-01T00:00:00Z',
    appliedAt: null, nextFollowupAt: null, interviewDates: [], deadline: null, hasAppliedResume: false, ...over,
  });

  it('finds the soonest interview and the earliest follow-up separately, ignoring closed applications', () => {
    const out = jobMoments(
      [
        job({ jobId: 'f', nextFollowupAt: '2026-12-19T05:00:00Z' }),
        job({ jobId: 'i2', trackerStatus: 'interview', interviewDates: ['2026-12-26T05:00:00Z'] }),
        job({ jobId: 'i1', trackerStatus: 'interview', interviewDates: ['2026-12-23T05:00:00Z'], nextFollowupAt: '2026-12-24T05:00:00Z' }),
        job({ jobId: 'd2', trackerStatus: 'saved', deadline: '2026-12-30' }),
        job({ jobId: 'd1', trackerStatus: 'saved', deadline: '2026-12-25', nextFollowupAt: '2026-12-26T05:00:00Z' }),
        job({ jobId: 'x', trackerStatus: 'rejected', nextFollowupAt: '2026-12-01T05:00:00Z' }),
      ],
      now,
    );
    expect(out.interview?.jobId).toBe('i1');
    expect(out.followUp?.jobId).toBe('f');
    expect(out.deadline?.jobId).toBe('d1');
  });
});

describe('skillForJob', () => {
  const gap = (name: string, weight: number) => ({ skillId: name, name, fromGoal: false, jobs: 1, weight });
  it("picks the person's biggest gap among the job's missing skills, matching names loosely", () => {
    const gaps = [gap('Power BI', 5), gap('SQL', 4), gap('C++', 2)];
    expect(skillForJob(gaps, ['sql', 'Excel'])?.name).toBe('SQL');
    expect(skillForJob(gaps, ['c++', 'power-bi'])?.name).toBe('Power BI');
    expect(skillForJob(gaps, ['Excel'])).toBeNull();
    expect(skillForJob([], ['SQL'])).toBeNull();
  });
});
