import { InterviewError, interviewErrorMessage } from './errors';

describe('interviewErrorMessage', () => {
  const quota = new InterviewError('quota_exceeded');

  it('tells a used-up round, last try and month of answer checks apart', () => {
    expect(interviewErrorMessage(quota, 'start')).toBe('You’ve used this month’s practice rounds. They come back on the 1st.');
    expect(interviewErrorMessage(quota, 'feedback')).toMatch(/all 3 tries on this question/);
    expect(interviewErrorMessage(quota, 'answers')).toMatch(/this month’s answer checks\. They come back on the 1st/);
    expect(interviewErrorMessage(quota)).toBe('You’ve reached this month’s limit for this. It comes back on the 1st.');
  });

  it('explains the monthly spending cap wherever it comes from', () => {
    for (const context of ['start', 'feedback', 'answers', 'other'] as const) {
      expect(interviewErrorMessage(new InterviewError('monthly_cap'), context)).toBe('You’ve used this month’s AI help. It comes back on the 1st.');
    }
  });
});
