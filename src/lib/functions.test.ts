import { invokeFunction } from './functions';

const mockInvoke = jest.fn();
const mockRefresh = jest.fn();
const mockSignOut = jest.fn();

jest.mock('./supabase', () => ({
  supabase: {
    functions: { invoke: (...a: unknown[]) => mockInvoke(...a) },
    auth: { refreshSession: () => mockRefresh(), signOut: (...a: unknown[]) => mockSignOut(...a) },
  },
}));

const ok = { data: { fine: true }, error: null };
const unauthorized = { data: null, error: { name: 'FunctionsHttpError', context: { status: 401 } } };
const badRequest = { data: null, error: { name: 'FunctionsHttpError', context: { status: 400 } } };

beforeEach(() => {
  mockInvoke.mockReset();
  mockRefresh.mockReset();
  mockSignOut.mockReset().mockResolvedValue({});
});

describe('invokeFunction', () => {
  it('returns the first result when it is not a 401, without refreshing', async () => {
    mockInvoke.mockResolvedValueOnce(ok);
    await expect(invokeFunction('resume-ai', { body: { a: 1 } })).resolves.toBe(ok);
    mockInvoke.mockResolvedValueOnce(badRequest);
    await expect(invokeFunction('resume-ai')).resolves.toBe(badRequest);
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('refreshes once and retries the same request after a 401', async () => {
    mockInvoke.mockResolvedValueOnce(unauthorized).mockResolvedValueOnce(ok);
    mockRefresh.mockResolvedValueOnce({ error: null });
    const opts = { body: { a: 1 } };
    await expect(invokeFunction('resume-ai', opts)).resolves.toBe(ok);
    expect(mockInvoke).toHaveBeenCalledTimes(2);
    expect(mockInvoke).toHaveBeenLastCalledWith('resume-ai', opts);
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('signs out on this device when the session cannot be refreshed', async () => {
    mockInvoke.mockResolvedValueOnce(unauthorized);
    mockRefresh.mockResolvedValueOnce({ error: { message: 'refresh_token_not_found' } });
    await expect(invokeFunction('job-rescore')).resolves.toBe(unauthorized);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('stays signed in when the refresh failed only because the network dropped', async () => {
    mockInvoke.mockResolvedValueOnce(unauthorized);
    mockRefresh.mockResolvedValueOnce({ error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' } });
    await expect(invokeFunction('job-rescore')).resolves.toBe(unauthorized);
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('retries at most once', async () => {
    mockInvoke.mockResolvedValue(unauthorized);
    mockRefresh.mockResolvedValue({ error: null });
    await expect(invokeFunction('resume-ai')).resolves.toBe(unauthorized);
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });
});
