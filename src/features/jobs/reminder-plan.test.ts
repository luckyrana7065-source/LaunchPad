import { MAX_REMINDERS, planReminders, type ReminderJob } from './reminder-plan';

const NOW = new Date(2026, 11, 22, 14, 0);
const base: ReminderJob = { jobId: 'j1', title: 'Data Analyst', company: 'Acme', trackerStatus: 'applied', nextFollowupAt: null, interviewDates: [], deadline: null };

describe('planReminders', () => {
  it('reminds at the follow-up time, naming the job', () => {
    const at = new Date(2026, 11, 29, 10);
    const [r] = planReminders([{ ...base, nextFollowupAt: at.toISOString() }], NOW);
    expect(r.id).toBe(`job:j1:fu:${at.getTime()}`);
    expect(r.at).toEqual(at);
    expect(r.body).toContain('Data Analyst at Acme');
  });

  it('reminds the evening before and an hour before an interview', () => {
    const at = new Date(2026, 11, 24, 11);
    const plan = planReminders([{ ...base, trackerStatus: 'interview', interviewDates: [at.toISOString()] }], NOW);
    expect(plan.map((p) => p.at)).toEqual([new Date(2026, 11, 23, 19), new Date(2026, 11, 24, 10)]);
    expect(plan[0].title).toBe('Interview tomorrow at 11:00 AM');
  });

  it('skips the evening reminder for an early-morning interview that would come too close, and past times', () => {
    const early = new Date(2026, 11, 23, 0, 30); // 30 min after midnight: 7 PM is only 5.5 h before
    expect(planReminders([{ ...base, interviewDates: [early.toISOString()] }], NOW)).toHaveLength(2);
    const tooEarly = new Date(2026, 11, 22, 21, 30); // tonight: the evening before has passed
    expect(planReminders([{ ...base, interviewDates: [tooEarly.toISOString()] }], NOW).map((p) => p.id.endsWith(':soon'))).toEqual([true]);
    expect(planReminders([{ ...base, nextFollowupAt: new Date(2026, 11, 1).toISOString() }], NOW)).toEqual([]);
  });

  it('reminds the morning before a saved job closes, or on the last morning, once', () => {
    const saved = { ...base, trackerStatus: 'saved' as const };
    const plan = planReminders([{ ...saved, deadline: '2026-12-31' }], NOW);
    expect(plan.map((p) => [p.at, p.title])).toEqual([[new Date(2026, 11, 30, 10), 'Applications close tomorrow']]);
    // Added this afternoon, closing tomorrow: this morning has gone, so tomorrow morning.
    expect(planReminders([{ ...saved, deadline: '2026-12-23' }], NOW).map((p) => [p.at, p.title])).toEqual([[new Date(2026, 11, 23, 10), 'Last day to apply']]);
    expect(planReminders([{ ...saved, deadline: '2026-12-22' }, { ...saved, deadline: '2026-12-01' }, { ...saved, deadline: 'soon' }], NOW)).toEqual([]);
    expect(planReminders([{ ...base, deadline: '2026-12-31' }], NOW)).toEqual([]); // already applied
  });

  it('plans nothing for closed applications, and caps the total', () => {
    expect(planReminders([{ ...base, trackerStatus: 'withdrawn', nextFollowupAt: new Date(2026, 11, 29).toISOString() }], NOW)).toEqual([]);
    const many = Array.from({ length: 80 }, (_, i) => ({ ...base, jobId: `j${i}`, nextFollowupAt: new Date(2026, 11, 23 + (i % 20), 10).toISOString() }));
    expect(planReminders(many, NOW)).toHaveLength(MAX_REMINDERS);
  });
});
