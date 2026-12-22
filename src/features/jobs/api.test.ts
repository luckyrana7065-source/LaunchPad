import { peekJobDetail, primeJobDetail, removeMyJob } from './api';
import type { UserJobDetail } from './types';

const mockCalls: [string, unknown[]][] = [];
const mockResponses: unknown[] = [];

jest.mock('@/lib/supabase', () => {
  const builder: Record<string, unknown> = {};
  for (const m of ['select', 'delete', 'eq']) {
    builder[m] = (...args: unknown[]) => {
      mockCalls.push([m, args]);
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(mockResponses.shift() ?? { data: null, error: null }).then(resolve, reject);
  return {
    assertConfigured: () => {},
    supabase: {
      auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: 'user-1' } } } }) },
      from: (table: string) => {
        mockCalls.push(['from', [table]]);
        return builder;
      },
    },
  };
});

beforeEach(() => {
  mockCalls.length = 0;
  mockResponses.length = 0;
});

describe('removeMyJob', () => {
  it('deletes only this person’s link to the job and forgets the cached copy', async () => {
    primeJobDetail({ job: { id: 'job-1' } } as UserJobDetail);
    await removeMyJob('job-1');
    expect(mockCalls).toEqual([
      ['from', ['user_jobs']],
      ['delete', []],
      ['eq', ['user_id', 'user-1']],
      ['eq', ['job_id', 'job-1']],
    ]);
    expect(peekJobDetail('job-1')).toBeNull();
  });

  it('reports a failure and keeps the cached copy', async () => {
    primeJobDetail({ job: { id: 'job-2' } } as UserJobDetail);
    mockResponses.push({ data: null, error: { message: 'permission denied', code: '42501' } }, ...Array(5).fill({ data: null, error: { message: 'permission denied', code: '42501' } }));
    await expect(removeMyJob('job-2')).rejects.toMatchObject({ code: '42501' });
    expect(peekJobDetail('job-2')).not.toBeNull();
  });
});
