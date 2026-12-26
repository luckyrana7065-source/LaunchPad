import { AI_ERROR_CODES } from '@contracts/ai-api.ts';
import { EMPTY_RESUME } from '@contracts/resume.ts';
import {
  AiCancelled,
  AiError,
  aiErrorMessage,
  aiErrorText,
  rewriteBullets,
  structureResume,
  tailorResume,
  toAiError,
  writeSummary,
  writeSummaryStream,
  type SummaryStreamDeps,
} from './ai-client';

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
    expect(err.message).toBe(aiErrorText(code));
  });

  it('has friendly copy for every code, never the raw code', () => {
    for (const code of AI_ERROR_CODES) {
      expect(aiErrorText(code).length).toBeGreaterThan(20);
      expect(aiErrorText(code)).not.toContain(code);
    }
  });

  it('explains the monthly limit, and Pro’s daily rewrites, in words true on either plan', () => {
    const msg = aiErrorText('quota_exceeded');
    expect(msg).toMatch(/this month’s limit/);
    expect(msg).toMatch(/comes back on the 1st/);
    expect(msg).toMatch(/30 rewrites a day come back at midnight/);
  });

  it('explains the monthly spending cap', () => {
    expect(aiErrorText('monthly_cap')).toMatch(/this month’s AI help\. It comes back on the 1st/);
  });

  it('keeps the error id from 500s', async () => {
    const err = await toAiError(httpError(500, { error: 'internal_error', error_id: 'abc' }));
    expect(err).toMatchObject({ code: 'internal_error', errorId: 'abc', retryable: true });
  });

  it('falls back to the status when the body is missing or unknown', async () => {
    expect((await toAiError(httpError(429, new Error('not json')))).code).toBe('ai_unavailable'); // a gateway, not a daily limit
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
    expect(aiErrorMessage('???')).toBe(aiErrorText('internal_error'));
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
      message: aiErrorText('quota_exceeded'),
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

// ---- writeSummaryStream ------------------------------------------------------------

const META = { callId: '3f2c1a7e-1111-4222-8333-944455556666', promptVersion: 'abcd1234' };
const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
const enc = (s: string) => new TextEncoder().encode(s);

type Chunk = string | Uint8Array | Error | { wait: number };

/** A fetch Response the way expo/fetch returns one: headers, status, and a body read in chunks. */
function fakeResponse(opts: { status?: number; type?: string; chunks?: Chunk[]; json?: unknown; noBody?: boolean; signal?: AbortSignal }) {
  const status = opts.status ?? 200;
  const chunks = [...(opts.chunks ?? [])];
  const all = () => chunks.filter((c): c is string => typeof c === 'string').join('');
  let cancelled = false;
  const res = {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => (k.toLowerCase() === 'content-type' ? (opts.type ?? 'text/event-stream; charset=utf-8') : null) },
    body: opts.noBody
      ? null
      : {
          getReader: () => ({
            read: async (): Promise<{ done: boolean; value?: Uint8Array }> => {
              for (;;) {
                if (opts.signal?.aborted) throw Object.assign(new Error('The operation was aborted.'), { name: 'FetchError' });
                const c = cancelled ? undefined : chunks.shift();
                if (c === undefined) return { done: true };
                if (c instanceof Error) throw c;
                if (typeof c === 'object' && 'wait' in c) {
                  // Like expo/fetch, aborting rejects a pending read straight away.
                  await new Promise<void>((resolve) => {
                    const t = setTimeout(resolve, c.wait);
                    opts.signal?.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
                  });
                  continue;
                }
                return { done: false, value: typeof c === 'string' ? enc(c) : c };
              }
            },
            cancel: async () => {
              cancelled = true;
            },
          }),
        },
    text: async () => all(),
    json: async () => opts.json,
    clone() {
      return this;
    },
  };
  return res;
}

function streamDeps(respond: (signal?: AbortSignal) => unknown, fallback = jest.fn()) {
  const fetchFunction = jest.fn((_name: string, _body: unknown, o: { signal?: AbortSignal } = {}) => Promise.resolve(respond(o.signal)));
  return { fetchFunction, writeSummary: fallback, timeoutMs: 1000 } as SummaryStreamDeps & { fetchFunction: jest.Mock; writeSummary: jest.Mock };
}

const HAPPY = [sse('meta', META), sse('delta', { text: 'Data analyst' }), sse('delta', { text: ' with SQL.' }), sse('done', { summary: '  Data analyst with SQL.  ' })];

describe('writeSummaryStream', () => {
  it('sends the summary request with stream: true and hands over the growing text', async () => {
    const deps = streamDeps(() => fakeResponse({ chunks: HAPPY }));
    const seen: string[] = [];
    const out = await writeSummaryStream(EMPTY_RESUME, { targetRoleTitle: 'Data Analyst', jobKeywords: ['SQL'] }, (t) => seen.push(t), { deps });
    expect(deps.fetchFunction).toHaveBeenCalledWith(
      'resume-ai',
      { action: 'write_summary', resume: EMPTY_RESUME, targetRoleTitle: 'Data Analyst', jobKeywords: ['SQL'], stream: true },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(seen).toEqual(['Data analyst', 'Data analyst with SQL.']);
    expect(out).toEqual({ summary: 'Data analyst with SQL.', meta: META });
    expect(deps.writeSummary).not.toHaveBeenCalled();
  });

  it('works whatever the chunk boundaries, including UTF-8 split mid-character and CRLF', async () => {
    const text = HAPPY.join('').replace('Data analyst', 'B.Com · ₹2 lakh').replace(/\n/g, '\r\n');
    const bytes = enc(text);
    const chunks = Array.from({ length: Math.ceil(bytes.length / 7) }, (_, i) => bytes.slice(i * 7, i * 7 + 7));
    const deps = streamDeps(() => fakeResponse({ chunks }));
    const seen: string[] = [];
    const out = await writeSummaryStream(EMPTY_RESUME, {}, (t) => seen.push(t), { deps });
    expect(seen.at(-1)).toBe('B.Com · ₹2 lakh with SQL.');
    expect(out.meta).toEqual(META);
  });

  it('reads the whole body at once where the response cannot be read in pieces', async () => {
    const deps = streamDeps(() => fakeResponse({ chunks: HAPPY, noBody: true }));
    const seen: string[] = [];
    const out = await writeSummaryStream(EMPTY_RESUME, {}, (t) => seen.push(t), { deps });
    expect(out.summary).toBe('Data analyst with SQL.');
    expect(seen).toEqual(['Data analyst', 'Data analyst with SQL.']);
  });

  it('uses a JSON answer from a server that does not stream yet, without a second call', async () => {
    const deps = streamDeps(() => fakeResponse({ type: 'application/json', json: { summary: ' IT student. ', meta: META } }));
    const seen: string[] = [];
    expect(await writeSummaryStream(EMPTY_RESUME, {}, (t) => seen.push(t), { deps })).toEqual({ summary: 'IT student.', meta: META });
    expect(seen).toEqual([]);
    expect(deps.fetchFunction).toHaveBeenCalledTimes(1);
    expect(deps.writeSummary).not.toHaveBeenCalled();
  });

  it('falls back to the one-shot call when the request fails before any byte', async () => {
    const fallback = jest.fn().mockResolvedValue({ summary: 'IT student.', meta: META });
    const deps = streamDeps(() => Promise.reject(new TypeError('Network request failed')), fallback);
    expect(await writeSummaryStream(EMPTY_RESUME, { targetRoleTitle: 'Analyst' }, () => {}, { deps })).toEqual({ summary: 'IT student.', meta: META });
    expect(fallback).toHaveBeenCalledWith(EMPTY_RESUME, { targetRoleTitle: 'Analyst' });
  });

  it('a failing fallback keeps its own error code', async () => {
    const fallback = jest.fn().mockRejectedValue(new AiError('network'));
    const deps = streamDeps(() => Promise.reject(new TypeError('Network request failed')), fallback);
    await expect(writeSummaryStream(EMPTY_RESUME, {}, () => {}, { deps })).rejects.toMatchObject({ code: 'network' });
  });

  it('maps HTTP errors from before the stream to the usual codes, without falling back', async () => {
    for (const [status, body, code] of [
      [429, { error: 'quota_exceeded' }, 'quota_exceeded'],
      [401, { error: 'unauthorized' }, 'unauthorized'],
      [400, { error: 'bad_request' }, 'bad_request'],
      [503, null, 'ai_unavailable'],
    ] as const) {
      const deps = streamDeps(() => fakeResponse({ status, type: 'application/json', json: body }));
      await expect(writeSummaryStream(EMPTY_RESUME, {}, () => {}, { deps })).rejects.toMatchObject({ code });
      expect(deps.writeSummary).not.toHaveBeenCalled();
    }
  });

  it('an error event becomes its AiError, with the error id, even after some text', async () => {
    const deps = streamDeps(() =>
      fakeResponse({ chunks: [sse('meta', META), sse('delta', { text: 'Data' }), sse('error', { error: 'internal_error', error_id: 'e1' })] }),
    );
    const seen: string[] = [];
    await expect(writeSummaryStream(EMPTY_RESUME, {}, (t) => seen.push(t), { deps })).rejects.toMatchObject({ code: 'internal_error', errorId: 'e1' });
    expect(seen).toEqual(['Data']);
    const odd = streamDeps(() => fakeResponse({ chunks: [sse('error', { error: 'weird' })] }));
    await expect(writeSummaryStream(EMPTY_RESUME, {}, () => {}, { deps: odd })).rejects.toMatchObject({ code: 'ai_unavailable' });
  });

  it('a stream that ends without done, or drops mid-answer, is an error, never a half summary', async () => {
    const ended = streamDeps(() => fakeResponse({ chunks: [sse('meta', META), sse('delta', { text: 'Data' })] }));
    await expect(writeSummaryStream(EMPTY_RESUME, {}, () => {}, { deps: ended })).rejects.toMatchObject({ code: 'network' });
    const empty = streamDeps(() => fakeResponse({ chunks: [] }));
    await expect(writeSummaryStream(EMPTY_RESUME, {}, () => {}, { deps: empty })).rejects.toMatchObject({ code: 'ai_unavailable' });
    const dropped = streamDeps(() => fakeResponse({ chunks: [sse('meta', META), new TypeError('Network request failed')] }));
    await expect(writeSummaryStream(EMPTY_RESUME, {}, () => {}, { deps: dropped })).rejects.toMatchObject({ code: 'network' });
    const blank = streamDeps(() => fakeResponse({ chunks: [sse('done', { summary: '  ' })] }));
    await expect(writeSummaryStream(EMPTY_RESUME, {}, () => {}, { deps: blank })).rejects.toMatchObject({ code: 'internal_error' });
  });

  it('skips malformed events and stops reading at done', async () => {
    const deps = streamDeps(() => fakeResponse({ chunks: ['event: delta\ndata: {oops\n\n', ...HAPPY, sse('delta', { text: ' extra' })] }));
    const seen: string[] = [];
    expect((await writeSummaryStream(EMPTY_RESUME, {}, (t) => seen.push(t), { deps })).summary).toBe('Data analyst with SQL.');
    expect(seen.at(-1)).toBe('Data analyst with SQL.');
  });

  it('times out as timeout', async () => {
    const deps = streamDeps((signal) => fakeResponse({ chunks: [sse('meta', META), { wait: 5000 }], signal }));
    deps.timeoutMs = 30;
    await expect(writeSummaryStream(EMPTY_RESUME, {}, () => {}, { deps })).rejects.toMatchObject({ code: 'timeout' });
  });

  it('Stop aborts the request and rejects with AiCancelled, not an error to show', async () => {
    const ctl = new AbortController();
    let sent: AbortSignal | undefined;
    const deps = streamDeps((signal) => {
      sent = signal;
      return fakeResponse({ chunks: [sse('meta', META), sse('delta', { text: 'Data' }), { wait: 5000 }], signal });
    });
    const p = writeSummaryStream(EMPTY_RESUME, {}, () => ctl.abort(), { signal: ctl.signal, deps });
    await expect(p).rejects.toBeInstanceOf(AiCancelled);
    expect(sent?.aborted).toBe(true);
    expect(deps.writeSummary).not.toHaveBeenCalled();
  });

  it('an already-stopped signal never calls the server', async () => {
    const ctl = new AbortController();
    ctl.abort();
    const deps = streamDeps(() => fakeResponse({ chunks: HAPPY }));
    await expect(writeSummaryStream(EMPTY_RESUME, {}, () => {}, { signal: ctl.signal, deps })).rejects.toBeInstanceOf(AiCancelled);
    expect(deps.fetchFunction).not.toHaveBeenCalled();
  });
});

describe('tailorResume', () => {
  const JOB = { title: 'Data Analyst', company: 'Kavya', requiredSkills: ['SQL'], preferredSkills: [], keywords: ['dashboards'] };

  it('sends the tailor action and keeps only well-formed changes', async () => {
    mockInvoke.mockResolvedValue({
      data: {
        changes: [
          { kind: 'summary', original: '', improved: 'New summary.', why: 'Fits the job.' },
          { kind: 'bullet', section: 'experience', item: 0, bullet: 1, original: 'a', improved: 'b', why: 'c' },
          { kind: 'bullet', section: 'awards', item: 0, bullet: 0, original: 'a', improved: 'b', why: 'c' },
          { kind: 'summary', original: '', improved: 7, why: '' },
        ],
        removed: 2,
        meta: { callId: '00000000-0000-4000-8000-000000000001', promptVersion: 'abcd1234' },
      },
      error: null,
    });
    const res = await tailorResume(EMPTY_RESUME, JOB);
    expect(mockInvoke.mock.calls[0][1].body).toMatchObject({ action: 'tailor', job: { title: 'Data Analyst', company: 'Kavya', keywords: ['dashboards'] } });
    expect(res.changes.map((c) => c.kind)).toEqual(['summary', 'bullet']);
    expect(res.removed).toBe(2);
  });

  it('turns a used-up quota into the friendly error', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(429, { error: 'quota_exceeded' }) });
    await expect(tailorResume(EMPTY_RESUME, JOB)).rejects.toMatchObject({ code: 'quota_exceeded' });
  });
});
