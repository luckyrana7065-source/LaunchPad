// write_summary with stream: true answers Server-Sent Events. These tests drive the handler with
// a fake streaming client: no network, no Supabase.
import Anthropic from '@anthropic-ai/sdk';
import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1';
import { type AiCallRecord, setAiCallRecorder } from '../_shared/ai-calls.ts';
import { setClaudeClientForTests } from '../_shared/claude.ts';
import { FEATURE_MODELS, hasServerFallback } from '../_shared/models.ts';

const SUMMARY_MODEL = FEATURE_MODELS.resume_summary;
import { promptVersion } from '../_shared/contracts/ai-feedback.ts';
import { LIMITS } from '../_shared/contracts/resume.ts';
import { cleanSummaryText } from './guards.ts';
import { createResumeAiHandler } from './handler.ts';
import { SUMMARY_PLAIN_TEXT_OUTPUT, SUMMARY_SYSTEM, summaryStreamSystem } from './prompts.ts';
import { captureConsole, fakeClaude, fakeClaudeStream, fakeDeps, post, readSse, SAMPLE_RESUME, type SseEvent } from './test-helpers.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STREAM_REQ = { action: 'write_summary', resume: SAMPLE_RESUME, stream: true };
const DELTAS = ['  Information Technology', ' student with SQL', ' and Python experience', ' from a Zoho internship.  '];

/** Runs one request to the end of its body, console captured, ai_calls rows collected. */
async function run(req: Request, deps = fakeDeps().deps) {
  const records: AiCallRecord[] = [];
  setAiCallRecorder((r) => {
    records.push(r);
    return Promise.resolve();
  });
  try {
    const { result, lines } = await captureConsole(async () => {
      const res = await createResumeAiHandler(deps)(req);
      const isSse = res.headers.get('content-type')?.startsWith('text/event-stream') ?? false;
      return { res, events: isSse ? await readSse(res) : null, json: isSse ? null : await res.json() };
    });
    return { ...result, lines, records };
  } finally {
    setAiCallRecorder(null);
    setClaudeClientForTests(null);
  }
}

const names = (events: SseEvent[] | null) => (events ?? []).map((e) => e.event);
const streamedText = (events: SseEvent[] | null) =>
  (events ?? [])
    .filter((e) => e.event === 'delta')
    .map((e) => (e.data as { text: string }).text)
    .join('');

// ---- event order and content ---------------------------------------------------

Deno.test('stream: meta first, then the deltas in order, then done with the cleaned summary', async () => {
  fakeClaudeStream(() => ({ deltas: DELTAS }));
  const { res, events } = await run(post(STREAM_REQ));
  assertEquals(res.status, 200);
  assertStringIncludes(res.headers.get('content-type')!, 'text/event-stream');
  assertEquals(res.headers.get('cache-control'), 'no-store');
  assertEquals(res.headers.get('access-control-allow-origin'), '*');
  assertEquals(names(events), ['meta', 'delta', 'delta', 'delta', 'delta', 'done']);
  assertEquals(streamedText(events), DELTAS.join(''));
  assertEquals(events!.at(-1)!.data, { summary: 'Information Technology student with SQL and Python experience from a Zoho internship.' });
});

Deno.test('stream: meta carries a fresh call id and the version of the plain-text prompt, matching the ai_calls row', async () => {
  fakeClaudeStream(() => ({ deltas: ['IT student.'] }));
  const { events, records } = await run(post(STREAM_REQ));
  const meta = events![0].data as { callId: string; promptVersion: string };
  assert(UUID.test(meta.callId));
  assertEquals(meta.promptVersion, promptVersion(summaryStreamSystem()));
  assert(meta.promptVersion !== promptVersion(SUMMARY_SYSTEM), 'the streaming prompt has its own version');
  assertEquals(records.length, 1);
  assertEquals(records[0].callId, meta.callId);
  assertEquals(records[0].promptVersion, meta.promptVersion);

  fakeClaudeStream(() => ({ deltas: ['IT student.'] }));
  const again = await run(post(STREAM_REQ));
  assert((again.events![0].data as { callId: string }).callId !== meta.callId);
});

Deno.test('stream: usage is recorded when the stream ends, against the right user and feature', async () => {
  fakeClaudeStream(() => ({ deltas: ['IT student.'], usage: { input_tokens: 2100, output_tokens: 90, cache_read_input_tokens: 0 } }));
  const { records } = await run(post(STREAM_REQ));
  const r = records[0];
  assertEquals([r.outcome, r.userId, r.feature, r.requestedModel], ['ok', 'user-123', 'resume_summary', SUMMARY_MODEL]);
  assertEquals([r.inputTokens, r.outputTokens, r.stopReason], [2100, 90, 'end_turn']);
});

Deno.test('stream: the request uses the feature\'s model and the same settings as the JSON path, in plain text', async () => {
  const calls = fakeClaudeStream(() => ({ deltas: ['IT student.'] }));
  await run(post({ ...STREAM_REQ, targetRoleTitle: 'Data Analyst', jobKeywords: ['SQL'] }));
  const p = calls[0].params;
  assertEquals(p.model, SUMMARY_MODEL);
  // A refusal fallback is asked for only where the model has one (not Haiku).
  const fallback = hasServerFallback(SUMMARY_MODEL);
  assertEquals(p.betas, fallback ? ['server-side-fallback-2026-07-01'] : undefined);
  assertEquals(p.fallbacks, fallback ? 'default' : undefined);
  assertEquals(p.max_tokens, 4000);
  assertEquals(p.output_config, { effort: 'low' }); // no JSON format
  assertEquals(p.system, summaryStreamSystem());
  assert(p.system.startsWith(SUMMARY_SYSTEM), 'same rules, only the output section is added');
  assert(p.system.endsWith(SUMMARY_PLAIN_TEXT_OUTPUT));
  const text = p.messages[0].content.map((b: { text: string }) => b.text).join('\n');
  assertStringIncludes(text, 'Data Analyst');
  for (const secret of ['priya.r@example.in', '98450', 'github.com/priyar', 'Priya Raghavan']) assert(!text.includes(secret), secret);
  assert(calls[0].signal instanceof AbortSignal, 'the call can be stopped');
});

Deno.test('stream: the final text is trimmed, unwrapped and cut to the summary limit', async () => {
  const long = 'Commerce graduate with Tally and GST filing experience from a family business. '.repeat(12);
  fakeClaudeStream(() => ({ deltas: ['Summary: "', long, '"'] }));
  const { events } = await run(post(STREAM_REQ));
  const done = events!.at(-1)!;
  assertEquals(done.event, 'done');
  const summary = (done.data as { summary: string }).summary;
  assert(summary.length <= LIMITS.summary);
  assert(summary.startsWith('Commerce graduate'));
  assert(summary.endsWith('business.'), 'cut at a full sentence');
});

// ---- failures, refunds and quota ----------------------------------------------------

Deno.test('stream: an error mid-stream sends error after the partial text, with no done, and refunds', async () => {
  const { deps, rpcCalls } = fakeDeps();
  fakeClaudeStream(() => ({
    deltas: DELTAS,
    failAfter: { deltas: 2, error: new Anthropic.APIConnectionError({ message: 'socket closed' }) },
  }));
  const { events, records } = await run(post(STREAM_REQ), deps);
  assertEquals(names(events), ['meta', 'delta', 'delta', 'error']);
  assertEquals(events!.at(-1)!.data, { error: 'ai_unavailable' });
  assertEquals(rpcCalls.map((c) => c.fn), ['consume_ai_quota', 'refund_ai_quota']);
  assertEquals(records.map((r) => r.outcome), ['provider_error']);
});

Deno.test('stream: a refusal by the whole fallback chain is ai_unavailable, refunds and is recorded as a refusal', async () => {
  const { deps, rpcCalls } = fakeDeps();
  fakeClaudeStream(() => ({ deltas: ['IT student'], stopReason: 'refusal' }));
  const { events, records } = await run(post(STREAM_REQ), deps);
  assertEquals(names(events), ['meta', 'delta', 'error']);
  assertEquals(events!.at(-1)!.data, { error: 'ai_unavailable' });
  assertEquals(rpcCalls.map((c) => c.fn), ['consume_ai_quota', 'refund_ai_quota']);
  assertEquals(records.map((r) => r.outcome), ['refusal']);
});

Deno.test('stream: a mid-stream fallback keeps streaming and is recorded as a fallback', async () => {
  fakeClaudeStream(() => ({
    deltas: ['IT student', ' with SQL skills.'],
    model: 'fallback-model',
    usage: {
      input_tokens: 500,
      output_tokens: 40,
      iterations: [
        { type: 'message', model: SUMMARY_MODEL, input_tokens: 500, output_tokens: 5 },
        { type: 'fallback_message', model: 'fallback-model', input_tokens: 500, output_tokens: 40 },
      ],
    },
  }));
  const { events, records } = await run(post(STREAM_REQ));
  assertEquals(names(events), ['meta', 'delta', 'delta', 'done']);
  assertEquals(records[0].fellBack, true);
  assertEquals(records[0].servedModel, 'fallback-model');
});

Deno.test('stream: a provider error before any text sends meta then error, and refunds', async () => {
  const { deps, rpcCalls } = fakeDeps();
  fakeClaudeStream(() => ({ error: Anthropic.APIError.generate(529, { type: 'error' }, 'Overloaded', new Headers()) }));
  const { events, records } = await run(post(STREAM_REQ), deps);
  assertEquals(names(events), ['meta', 'error']);
  assertEquals(events![1].data, { error: 'ai_unavailable' });
  assertEquals(rpcCalls.map((c) => c.fn), ['consume_ai_quota', 'refund_ai_quota']);
  assertEquals(records.map((r) => [r.outcome, r.providerStatus]), [['provider_error', 529]]);
});

Deno.test('stream: running out of tokens is unreadable, like the JSON path, and refunds', async () => {
  const { deps, rpcCalls } = fakeDeps();
  fakeClaudeStream(() => ({ deltas: ['IT student with'], stopReason: 'max_tokens' }));
  const { events } = await run(post(STREAM_REQ), deps);
  assertEquals(events!.at(-1)!, { event: 'error', data: { error: 'unreadable' } });
  assertEquals(rpcCalls.at(-1)!.fn, 'refund_ai_quota');
});

Deno.test('stream: an empty answer is ai_unavailable and refunds', async () => {
  const { deps, rpcCalls } = fakeDeps();
  fakeClaudeStream(() => ({ deltas: ['  ', '""'] }));
  const { events } = await run(post(STREAM_REQ), deps);
  assertEquals(events!.at(-1)!, { event: 'error', data: { error: 'ai_unavailable' } });
  assertEquals(rpcCalls.at(-1)!.fn, 'refund_ai_quota');
});

Deno.test('stream: an unexpected error is internal_error with an error id, and refunds', async () => {
  const { deps, rpcCalls } = fakeDeps();
  fakeClaudeStream(() => ({ error: new TypeError('kaboom') }));
  const { events, lines } = await run(post(STREAM_REQ), deps);
  const last = events!.at(-1)!;
  assertEquals(last.event, 'error');
  assertEquals((last.data as { error: string }).error, 'internal_error');
  assert(UUID.test((last.data as { error_id: string }).error_id));
  assert(!JSON.stringify(last.data).includes('kaboom'), 'no internal message reaches the app');
  const id = (last.data as { error_id: string }).error_id;
  assert(lines.some((l) => l.includes(id) && l.includes('TypeError')), 'the log has the error id and kind');
  assert(!lines.some((l) => l.includes('kaboom')), 'but not the message, which can carry what the person wrote');
  assertEquals(rpcCalls.at(-1)!.fn, 'refund_ai_quota');
});

Deno.test('stream: success never refunds', async () => {
  const { deps, rpcCalls } = fakeDeps();
  fakeClaudeStream(() => ({ deltas: DELTAS }));
  await run(post(STREAM_REQ), deps);
  assertEquals(rpcCalls.map((c) => c.fn), ['consume_ai_quota']);
});

Deno.test('stream: quota exhausted is a plain 429 JSON answer, before any stream or model call', async () => {
  const { deps } = fakeDeps({ quota: false });
  const calls = fakeClaudeStream(() => ({ deltas: DELTAS }));
  const { res, events, json } = await run(post(STREAM_REQ), deps);
  assertEquals(res.status, 429);
  assertEquals(events, null);
  assertEquals(json, { error: 'quota_exceeded' });
  assertEquals(calls.length, 0);
});

Deno.test('stream: auth and validation failures stay plain JSON errors and spend no quota', async () => {
  const { deps, rpcCalls } = fakeDeps();
  const bad = await run(post({ ...STREAM_REQ, resume: { headline: 'only' } }), deps);
  assertEquals([bad.res.status, bad.json], [400, { error: 'bad_request' }]);
  const anon = await run(post(STREAM_REQ, { authorization: 'Bearer nope' }), deps);
  assertEquals([anon.res.status, anon.json], [401, { error: 'unauthorized' }]);
  const notBool = await run(post({ ...STREAM_REQ, stream: 'yes' }), deps);
  assertEquals(notBool.res.status, 400);
  assertEquals(rpcCalls.length, 0);
});

Deno.test('stream: when the app stops listening, the model is stopped and the unit is kept', async () => {
  const { deps, rpcCalls } = fakeDeps();
  const calls = fakeClaudeStream(() => ({ deltas: DELTAS, delayMs: 20 }));
  const records: AiCallRecord[] = [];
  setAiCallRecorder((r) => {
    records.push(r);
    return Promise.resolve();
  });
  try {
    await captureConsole(async () => {
      const res = await createResumeAiHandler(deps)(post(STREAM_REQ));
      const reader = res.body!.getReader();
      const first = await reader.read(); // meta
      assertStringIncludes(new TextDecoder().decode(first.value), 'event: meta');
      await reader.cancel(); // the Stop button
      await new Promise((r) => setTimeout(r, 60));
    });
  } finally {
    setAiCallRecorder(null);
    setClaudeClientForTests(null);
  }
  assertEquals(calls[0].signal?.aborted, true);
  assertEquals(rpcCalls.map((c) => c.fn), ['consume_ai_quota'], 'no refund: text was already shown');
  assertEquals(records.map((r) => [r.outcome, r.stopReason]), [['provider_error', 'client_cancelled']]);
});

Deno.test('stream: logs say how the stream ended but never carry résumé or summary text', async () => {
  fakeClaudeStream(() => ({ deltas: ['Priya is great at Zoho churn.'] }));
  const { lines } = await run(post(STREAM_REQ));
  const all = lines.join('\n');
  assertStringIncludes(all, '"stream_end":"done"');
  assertStringIncludes(all, '"stream":true');
  for (const secret of ['Priya', 'Zoho', 'priya.r@example.in', '98450']) assert(!all.includes(secret), secret);
});

// ---- back-compat ---------------------------------------------------------------------

Deno.test('without stream (or stream: false) write_summary answers one JSON body, as before', async () => {
  for (const req of [{ action: 'write_summary', resume: SAMPLE_RESUME }, { ...STREAM_REQ, stream: false }]) {
    const calls = fakeClaude(() => ({ summary: '  IT student.  ' }));
    const { res, events, json } = await run(post(req));
    assertEquals(res.status, 200);
    assertEquals(res.headers.get('content-type'), 'application/json');
    assertEquals(events, null);
    assertEquals(json.summary, 'IT student.');
    assertEquals(json.meta.promptVersion, promptVersion(SUMMARY_SYSTEM));
    assertEquals(calls[0].system, SUMMARY_SYSTEM);
  }
});

Deno.test('stream: true on another action is ignored: only the summary streams', async () => {
  fakeClaude(() => ({ bullets: [{ original: 'Did some work', improved: 'Built SQL reports for the support team', why: 'Specific.' }] }));
  const { res, events, json } = await run(post({ action: 'rewrite_bullets', bullets: ['Did some work'], context: { title: 'Intern' }, stream: true }));
  assertEquals(res.status, 200);
  assertEquals(events, null);
  assertEquals(json.bullets[0].improved, 'Built SQL reports for the support team');
});

// ---- cleanSummaryText ------------------------------------------------------------------

Deno.test('cleanSummaryText: one paragraph, no label or wrapping quotes', () => {
  assertEquals(cleanSummaryText('  B.Com graduate\n\nwith Tally.  '), 'B.Com graduate with Tally.');
  assertEquals(cleanSummaryText('Summary: B.Com graduate.'), 'B.Com graduate.');
  assertEquals(cleanSummaryText('**Professional Summary:** B.Com graduate.'), 'B.Com graduate.');
  assertEquals(cleanSummaryText('"B.Com graduate."'), 'B.Com graduate.');
  assertEquals(cleanSummaryText('“B.Com graduate.”'), 'B.Com graduate.');
  // Quotes inside the text are kept.
  assertEquals(cleanSummaryText('"Best intern" award winner with "MS Excel" skills'), '"Best intern" award winner with "MS Excel" skills');
  assertEquals(cleanSummaryText('Summary of skills is not a label'), 'Summary of skills is not a label');
  assertEquals(cleanSummaryText('   '), '');
});

Deno.test('cleanSummaryText: over the limit, cut at a sentence, else a word, never mid-word', () => {
  const sentence = 'Graduate with SQL and Excel experience. ';
  const cut = cleanSummaryText(sentence.repeat(30));
  assert(cut.length <= LIMITS.summary);
  assert(cut.endsWith('experience.'));

  const noStops = 'analytical '.repeat(80);
  const words = cleanSummaryText(noStops);
  assert(words.length <= LIMITS.summary);
  assert(words.endsWith('analytical'));

  const exact = 'a'.repeat(LIMITS.summary - 1) + '. More';
  assertEquals(cleanSummaryText(exact), 'a'.repeat(LIMITS.summary - 1) + '.');
  assertEquals(cleanSummaryText('x'.repeat(LIMITS.summary + 50)).length, LIMITS.summary);
});
