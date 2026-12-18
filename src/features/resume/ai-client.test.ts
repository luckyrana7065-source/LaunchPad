import { AI_ERROR_CODES } from '@contracts/ai-api.ts';
import { EMPTY_RESUME } from '@contracts/resume.ts';
import { AI_ERROR_MESSAGES, AiError, aiErrorMessage, rewriteBullets, structureResume, toAiError, writeSummary } from './ai-client';

const mockInvoke = jest.fn();

jest.mock('@/lib/supabase', () => ({
  assertConfigured: () => {},
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));

function httpError(status: number, body: unknown) {
  const response = {
    status,
    json: () => (body instanceof Error ? Promise.reject(body) : Promise.resolve(body)),
    clone() {
      return this;
    },
  };
  return { name: 'FunctionsHttpError', message: 'Edge Function returned a non-2xx status code', context: response };
}

beforeEach(() => mockInvoke.mockReset());

describe('toAiError', () => {
  it.each(AI_ERROR_CODES)('reads the %s code from the response body', async (code) => {
    const err = await toAiError(httpError(400, { error: code }));
    expect(err.code).toBe(code);
    expect(err.message).toBe(AI_ERROR_MESSAGES[code]);
  });

  it('has friendly copy for every code, never the raw code', () => {
    for (const code of AI_ERROR_CODES) {
      expect(AI_ERROR_MESSAGES[code].length).toBeGreaterThan(20);
      expect(AI_ERROR_MESSAGES[code]).not.toContain(code);
    }
  });

  it('explains the daily quota', () => {
    const msg = AI_ERROR_MESSAGES.quota_exceeded;
    expect(msg).toMatch(/today’s free AI credits/);
    expect(msg).toMatch(/reset tomorrow/);
    expect(msg).toMatch(/Pro/);
  });

  it('keeps the error id from 500s', async () => {
    const err = await toAiError(httpError(500, { error: 'internal_error', error_id: 'abc' }));
    expect(err).toMatchObject({ code: 'internal_error', errorId: 'abc', retryable: true });
  });

  it('falls back to the status when the body is missing or unknown', async () => {
    expect((await toAiError(httpError(429, new Error('not json')))).code).toBe('quota_exceeded');
    expect((await toAiError(httpError(413, { error: 'weird' }))).code).toBe('payload_too_large');
    expect((await toAiError(httpError(401, null))).code).toBe('unauthorized');
    expect((await toAiError(httpError(503, null))).code).toBe('ai_unavailable');
    expect((await toAiError(httpError(500, 'text'))).code).toBe('internal_error');
  });

  it('maps network, relay, timeout and unknown errors', async () => {
    expect((await toAiError({ name: 'FunctionsFetchError', context: new TypeError('Network request failed') })).code).toBe('network');
    expect((await toAiError({ name: 'FunctionsFetchError', context: { name: 'AbortError' } })).code).toBe('timeout');
    expect((await toAiError({ name: 'FunctionsRelayError', context: {} })).code).toBe('ai_unavailable');
    expect((await toAiError(new Error('boom'))).code).toBe('internal_error');
    expect(aiErrorMessage('???')).toBe(AI_ERROR_MESSAGES.internal_error);
  });
});

describe('calls', () => {
  it('structure sends the contract body and normalizes the result', async () => {
    mockInvoke.mockResolvedValue({ data: { resume: { ...EMPTY_RESUME, headline: 'Analyst', experience: 'bad' }, warnings: ['No dates', 5] }, error: null });
    const res = await structureResume({ kind: 'rough', text: 'I study B.Com at DU and did a summer internship.' }, 'Data Analyst');
    expect(mockInvoke).toHaveBeenCalledWith('resume-ai', {
      body: { action: 'structure', source: { kind: 'rough', text: 'I study B.Com at DU and did a summer internship.' }, targetRoleTitle: 'Data Analyst' },
      timeout: expect.any(Number),
    });
    expect(res.resume.headline).toBe('Analyst');
    expect(res.resume.experience).toEqual([]);
    expect(res.warnings).toEqual(['No dates']);
  });

  it('rejects requests that break the contract without calling the server', async () => {
    await expect(structureResume({ kind: 'rough', text: 'short' })).rejects.toMatchObject({ code: 'bad_request' });
    await expect(structureResume({ kind: 'pdf', base64: 'not base64!' })).rejects.toBeInstanceOf(AiError);
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('throws a friendly AiError for HTTP failures', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(429, { error: 'quota_exceeded' }) });
    await expect(rewriteBullets(['Did sales calls'], { title: 'Intern' })).rejects.toMatchObject({
      code: 'quota_exceeded',
      message: AI_ERROR_MESSAGES.quota_exceeded,
      retryable: false,
    });
  });

  it('rewrite_bullets drops malformed items', async () => {
    mockInvoke.mockResolvedValue({
      data: { bullets: [{ original: 'a b c', improved: 'Did [number] things', why: 'Numbers' }, { nope: true }] },
      error: null,
    });
    const res = await rewriteBullets(['a b c'], { title: 'Intern', jobKeywords: [] });
    expect(res.bullets).toEqual([{ original: 'a b c', improved: 'Did [number] things', why: 'Numbers' }]);
    expect(mockInvoke.mock.calls[0][1].body.context).toEqual({ title: 'Intern' });
  });

  it('write_summary requires a summary back', async () => {
    mockInvoke.mockResolvedValue({ data: { summary: '  Motivated analyst.  ' }, error: null });
    await expect(writeSummary(EMPTY_RESUME)).resolves.toEqual({ summary: 'Motivated analyst.' });
    mockInvoke.mockResolvedValue({ data: { summary: '' }, error: null });
    await expect(writeSummary(EMPTY_RESUME)).rejects.toMatchObject({ code: 'internal_error' });
  });

  it('maps a thrown fetch error', async () => {
    mockInvoke.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(writeSummary(EMPTY_RESUME)).rejects.toMatchObject({ code: 'network' });
  });
});
