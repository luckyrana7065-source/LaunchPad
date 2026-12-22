import { clearRolesCache } from '@/features/career/api';
import { clearJobCache } from '@/features/jobs/api';
import { myResumes } from '@/features/resume/api';
import { clearSprintCaches } from '@/features/sprints/api';
import { sendPhoneOtp, signOut } from './auth-actions';

// jest hoists the mocks below above these imports.
const mockSignOut = jest.fn();
const mockSignInWithOtp = jest.fn();
jest.mock('@/lib/supabase', () => ({
  assertConfigured: () => {},
  supabase: { auth: { signOut: (...a: unknown[]) => mockSignOut(...a), signInWithOtp: (...a: unknown[]) => mockSignInWithOtp(...a) } },
}));
jest.mock('@/features/jobs/reminders', () => ({ clearAllReminders: jest.fn(async () => {}) }));
jest.mock('@/features/jobs/api', () => ({ clearJobCache: jest.fn() }));
jest.mock('@/features/career/api', () => ({ clearRolesCache: jest.fn() }));
jest.mock('@/features/resume/api', () => ({ myResumes: { clear: jest.fn() } }));
jest.mock('@/features/sprints/api', () => ({ clearSprintCaches: jest.fn() }));
jest.mock('expo-apple-authentication', () => ({}));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: () => 'launchpad://auth/callback' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: () => {} }));
jest.mock('@/lib/functions', () => ({ invokeFunction: jest.fn() }));


beforeEach(() => jest.clearAllMocks());

describe('signOut', () => {
  it('signs out on this phone when the server can’t be reached', async () => {
    mockSignOut.mockResolvedValueOnce({ error: { name: 'AuthRetryableFetchError', status: 0 } }).mockResolvedValueOnce({ error: null });
    await signOut();
    expect(mockSignOut).toHaveBeenNthCalledWith(2, { scope: 'local' });
    expect(clearJobCache).toHaveBeenCalled();
    expect(clearRolesCache).toHaveBeenCalled();
    expect(myResumes.clear).toHaveBeenCalled();
    expect(clearSprintCaches).toHaveBeenCalled();
  });

  it('does one call when the server answers', async () => {
    mockSignOut.mockResolvedValue({ error: null });
    await signOut();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});

describe('sendPhoneOtp', () => {
  it('retries a returned network error, then reports it', async () => {
    const err = Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError', status: 0 });
    mockSignInWithOtp.mockResolvedValue({ error: err });
    await expect(sendPhoneOtp('+919876543210')).rejects.toBe(err);
    expect(mockSignInWithOtp.mock.calls.length).toBeGreaterThan(1);
  });

  it('does not retry a validation error', async () => {
    mockSignInWithOtp.mockResolvedValue({ error: Object.assign(new Error('Invalid phone'), { status: 400 }) });
    await expect(sendPhoneOtp('+919876543210')).rejects.toThrow('Invalid phone');
    expect(mockSignInWithOtp).toHaveBeenCalledTimes(1);
  });
});
