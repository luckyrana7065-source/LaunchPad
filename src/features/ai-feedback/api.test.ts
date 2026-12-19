const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));

// eslint-disable-next-line import/first
import { resetPrivacyPrefsForTests, updatePrivacyPrefs } from '@/lib/privacy/preferences';
// eslint-disable-next-line import/first
import { clipExample, parseMeta, sendImplicitFeedback, submitAiFeedback } from './api';

const CALL = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const META = { callId: CALL, promptVersion: '5dc2d3f5' };

beforeEach(() => {
  mockRpc.mockReset();
  mockRpc.mockResolvedValue({ data: null, error: null });
  resetPrivacyPrefsForTests();
});

describe('parseMeta', () => {
  it('keeps a well-formed meta and nothing else', () => {
    expect(parseMeta({ ...META, extra: 1 })).toEqual(META);
  });
  it.each([undefined, null, {}, { callId: 'abc', promptVersion: '5dc2d3f5' }, { callId: CALL, promptVersion: 'NOT HEX' }, { callId: CALL }])(
    'rejects %p',
    (v) => expect(parseMeta(v)).toBeUndefined(),
  );
});

describe('clipExample', () => {
  it('masks contact details and cuts to the database limit', () => {
    const ex = clipExample('Call me on +91 98450 12345 or priya.r@example.in', 'x'.repeat(9000));
    expect(ex.input).not.toContain('98450');
    expect(ex.input).not.toContain('priya.r@');
    expect(ex.output).toHaveLength(8000);
  });
});

describe('submitAiFeedback', () => {
  it('sends every field to the database function', async () => {
    const ok = await submitAiFeedback({
      callId: CALL,
      feature: 'resume_rewrite',
      verdict: 'thumbs_down',
      itemIndex: 1,
      reason: 'made_up',
      example: { input: 'a', output: 'b' },
    });
    expect(ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith('submit_ai_feedback', {
      p_call_id: CALL,
      p_feature: 'resume_rewrite',
      p_verdict: 'thumbs_down',
      p_item_index: 1,
      p_reason: 'made_up',
      p_example: { input: 'a', output: 'b' },
    });
  });

  it('sends nulls for what was not given', async () => {
    await submitAiFeedback({ callId: CALL, feature: 'resume_summary', verdict: 'thumbs_up' });
    expect(mockRpc.mock.calls[0][1]).toMatchObject({ p_item_index: null, p_reason: null, p_example: null });
  });

  it('never sends something the database would refuse', async () => {
    expect(await submitAiFeedback({ callId: CALL, feature: 'resume_summary', verdict: 'thumbs_up', reason: 'too_long' })).toBe(false);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('tries once more when the answer has not been logged yet', async () => {
    jest.useFakeTimers();
    try {
      mockRpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'unknown ai call' } });
      const p = submitAiFeedback({ callId: CALL, feature: 'resume_summary', verdict: 'thumbs_up' });
      await jest.advanceTimersByTimeAsync(1500);
      expect(await p).toBe(true);
      expect(mockRpc).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('gives up quietly on other errors and when offline', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: '54000', message: 'too much feedback today' } });
    expect(await submitAiFeedback({ callId: CALL, feature: 'resume_summary', verdict: 'thumbs_up' })).toBe(false);
    mockRpc.mockRejectedValueOnce(new TypeError('Network request failed'));
    expect(await submitAiFeedback({ callId: CALL, feature: 'resume_summary', verdict: 'thumbs_up' })).toBe(false);
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });
});

describe('sendImplicitFeedback', () => {
  it('records used and dismissed suggestions while usage stats are on', () => {
    sendImplicitFeedback({ meta: META, feature: 'resume_rewrite' }, 'accepted', 2);
    expect(mockRpc).toHaveBeenCalledWith('submit_ai_feedback', expect.objectContaining({ p_verdict: 'accepted', p_item_index: 2 }));
  });

  it('sends nothing when usage stats are off', async () => {
    await updatePrivacyPrefs({ analytics: false });
    sendImplicitFeedback({ meta: META, feature: 'resume_rewrite' }, 'rejected', 0);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('does nothing for an answer that cannot be rated', () => {
    sendImplicitFeedback(undefined, 'accepted');
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
