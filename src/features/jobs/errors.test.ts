import { AI_ERROR_CODES } from '@contracts/ai-api';
import { friendlyJobError, JobError, readFunctionError } from './errors';

const httpError = (status: number, body: unknown, asText = false) => {
  const response = new Response(asText ? String(body) : JSON.stringify(body), { status });
  return Object.assign(new Error('Edge Function returned a non-2xx status code'), { name: 'FunctionsHttpError', context: response });
};

describe('readFunctionError', () => {
  it('reads the { error } code from a FunctionsHttpError response', async () => {
    expect(await readFunctionError(httpError(429, { error: 'quota_exceeded' }))).toBe('quota_exceeded');
    expect(await readFunctionError(httpError(422, { error: 'not_a_job_posting' }))).toBe('not_a_job_posting');
    expect(await readFunctionError(httpError(500, { error: 'internal_error', error_id: 'x' }))).toBe('internal_error');
  });
  it('falls back to the status when the body is not ours', async () => {
    expect(await readFunctionError(httpError(503, '<html>bad gateway</html>', true))).toBe('ai_unavailable');
    expect(await readFunctionError(httpError(429, { message: 'Too many requests' }))).toBe('ai_unavailable'); // not "you've used today's matches"
    expect(await readFunctionError(httpError(413, { message: 'too big' }))).toBe('payload_too_large');
    expect(await readFunctionError(httpError(401, {}))).toBe('unauthorized');
    expect(await readFunctionError(httpError(418, { error: 'teapot' }))).toBe('internal_error');
  });
  it('maps fetch, relay, abort and app errors', async () => {
    expect(await readFunctionError(Object.assign(new Error('Failed to send'), { name: 'FunctionsFetchError' }))).toBe('network');
    expect(await readFunctionError(new TypeError('Network request failed'))).toBe('network');
    expect(await readFunctionError(Object.assign(new Error('relay'), { name: 'FunctionsRelayError' }))).toBe('ai_unavailable');
    expect(await readFunctionError(Object.assign(new Error('aborted'), { name: 'AbortError' }))).toBe('cancelled');
    expect(await readFunctionError(new JobError('image_too_large'))).toBe('image_too_large');
    expect(await readFunctionError(Object.assign(new Error('x'), { code: 'not_configured' }))).toBe('not_configured');
    expect(await readFunctionError(null)).toBe('internal_error');
  });
});

describe('friendlyJobError', () => {
  it('has copy for every server code', () => {
    for (const code of AI_ERROR_CODES) {
      const e = friendlyJobError(code);
      expect(e.title.length).toBeGreaterThan(3);
      expect(e.message.length).toBeGreaterThan(10);
    }
  });
  it('talks about the text, not screenshots, when the post was pasted', () => {
    expect(friendlyJobError('not_a_job_posting', 'text').message).not.toMatch(/screenshot/i);
    expect(friendlyJobError('unreadable', 'text').message).not.toMatch(/screenshot/i);
    // A server that can't read text yet: point to what works.
    expect(friendlyJobError('bad_request', 'text')).toMatchObject({ action: 'pick_other', message: expect.stringMatching(/use a screenshot/i) });
    expect(friendlyJobError('network', 'text')).toEqual(friendlyJobError('network'));
  });
  it('explains the monthly limit', () => {
    expect(friendlyJobError('quota_exceeded').message).toBe('You’ve used this month’s Job Fit checks (scanning a job uses one too). They come back on the 1st. The free plan has 3 a month, Pro 150.');
  });
  it('explains the monthly spending cap, and that the rest still works', () => {
    expect(friendlyJobError('monthly_cap')).toMatchObject({ title: 'AI help is used up for this month', action: 'dismiss' });
  });
  it('offers other screenshots when it was not a job post', () => {
    expect(friendlyJobError('not_a_job_posting').action).toBe('pick_other');
    expect(friendlyJobError('ai_unavailable').action).toBe('retry');
  });
});
