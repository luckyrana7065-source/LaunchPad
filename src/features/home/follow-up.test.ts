import type { UserJobDetail } from '@/features/jobs/types';
import { answerFollowUp } from './follow-up';

const mockUpdate = jest.fn();
const mockSync = jest.fn();
jest.mock('@/features/jobs/api', () => ({ updateApplication: (...a: unknown[]) => mockUpdate(...a) }));
jest.mock('@/features/jobs/reminders', () => ({ syncJobReminders: (...a: unknown[]) => mockSync(...a) }));

const NOW = new Date(2026, 11, 28, 16, 20);
const detail = (nextFollowupAt: string | null) =>
  ({ job: { id: 'j1', title: 'Analyst', company_name: 'Acme', deadline: null }, trackerStatus: 'applied', nextFollowupAt, interviewDates: [] }) as unknown as UserJobDetail;

beforeEach(() => {
  mockUpdate.mockReset().mockImplementation(async (_id: string, patch: { nextFollowupAt: string | null }) => detail(patch.nextFollowupAt));
  mockSync.mockReset();
});

it('done: clears the follow-up and its reminder', async () => {
  await answerFollowUp('j1', 'done', NOW);
  expect(mockUpdate).toHaveBeenCalledWith('j1', { nextFollowupAt: null });
  expect(mockSync).toHaveBeenCalledWith(expect.objectContaining({ jobId: 'j1', nextFollowupAt: null }), { ask: false }, NOW);
});

it('later: a week from today at 10 AM, across the new year', async () => {
  await answerFollowUp('j1', 'later', NOW);
  expect(mockUpdate).toHaveBeenCalledWith('j1', { nextFollowupAt: new Date(2027, 0, 4, 10).toISOString() });
});

it('a failed save is reported and leaves the reminder alone', async () => {
  mockUpdate.mockRejectedValue(new Error('offline'));
  await expect(answerFollowUp('j1', 'done', NOW)).rejects.toThrow('offline');
  expect(mockSync).not.toHaveBeenCalled();
});
