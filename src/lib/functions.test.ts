import { fetchFunction, invokeFunction } from './functions';

const mockInvoke = jest.fn();
const mockRefresh = jest.fn();
const mockSignOut = jest.fn();
const mockGetSession = jest.fn();
const mockFetch = jest.fn();

jest.mock('./supabase', () => ({
  functionsBaseUrl: 'https://x.supabase.co/functions/v1',
  publishableKey: 'public',
  supabase: {
    functions: { invoke: (...a: unknown[]) => mockInvoke(...a) },
    auth: { getSession: () => mockGetSession(), refreshSession: () => mockRefresh(), signOut: (...a: unknown[]) => mockSignOut(...a) },
  },
}));
jest.mock('expo/fetch', () => ({ fetch: (...a: unknown[]) => mockFetch(...a) }));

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

  it.each([
    ['the network dropped', { name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 }],
    ['the sign-in server is busy', { name: 'AuthRetryableFetchError', message: 'busy', status: 503 }],
  ])('stays signed in when the refresh failed only because %s', async (_why, error) => {
    mockInvoke.mockResolvedValueOnce(unauthorized);
    mockRefresh.mockResolvedValueOnce({ error });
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

describe('fetchFunction', () => {
  beforeEach(() => mockFetch.mockReset());

  it('sends the person’s own token', async () => {
    mockGetSession.mockResolvedValue({ data: { session: { access_token: 'mine', user: { id: 'u1' } } }, error: null });
    mockFetch.mockResolvedValue({ status: 200 });
    await expect(fetchFunction('resume-ai', { a: 1 })).resolves.toEqual({ status: 200 });
    expect(mockFetch.mock.calls[0]).toEqual(['https://x.supabase.co/functions/v1/resume-ai', expect.objectContaining({ body: '{"a":1}', headers: expect.objectContaining({ Authorization: 'Bearer mine', apikey: 'public' }) })]);
  });

  it('sends nothing while the token can’t be renewed', async () => {
    const offline = Object.assign(new Error('Network request failed'), { name: 'AuthRetryableFetchError', status: 0 });
    mockGetSession.mockResolvedValue({ data: { session: null }, error: offline });
    await expect(fetchFunction('resume-ai', {})).rejects.toBe(offline);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
