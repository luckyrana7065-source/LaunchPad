import { toFriendlyError } from './errors';
import { requireUserId } from './session';

const mockGetSession = jest.fn();
jest.mock('./supabase', () => ({ supabase: { auth: { getSession: () => mockGetSession() } } }));

it('gives the signed-in person’s id', async () => {
  mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } }, error: null });
  await expect(requireUserId()).resolves.toBe('u1');
});

it('offline with an expired token is a network error, not "sign in again"', async () => {
  mockGetSession.mockResolvedValue({ data: { session: null }, error: Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError' }) });
  const err = await requireUserId().catch((e: unknown) => e);
  expect(toFriendlyError(err).retryable).toBe(true);
});

it('a sign-in server too busy to renew the token is a server error, not "sign in again" or "offline"', async () => {
  mockGetSession.mockResolvedValue({ data: { session: null }, error: Object.assign(new Error('busy'), { name: 'AuthRetryableFetchError', status: 503 }) });
  const err = await requireUserId().catch((e: unknown) => e);
  expect(toFriendlyError(err)).toEqual({ message: expect.stringMatching(/servers/), retryable: true });
});

it('signed out asks to sign in again', async () => {
  mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
  await expect(requireUserId()).rejects.toMatchObject({ code: 'session_expired' });
});
