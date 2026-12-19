// claudeStream: text as it is written, one public.ai_calls row per call, the same error codes as claudeJson.
import Anthropic from '@anthropic-ai/sdk';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { type AiCallRecord, setAiCallRecorder } from './ai-calls.ts';
import { AiCallCancelled, claudeStream, setClaudeClientForTests } from './claude.ts';
import { HttpError } from './http.ts';
import { captureConsole, fakeClaudeStream, type FakeStreamScript } from '../resume-ai/test-helpers.ts';

async function stream(script: FakeStreamScript, signal?: AbortSignal) {
  const calls = fakeClaudeStream(() => script);
  const records: AiCallRecord[] = [];
  setAiCallRecorder((r) => {
    records.push(r);
    return Promise.resolve();
  });
  const deltas: string[] = [];
  try {
    const { result } = await captureConsole(() =>
      claudeStream({ system: 's', content: [], feature: 'resume_summary', userId: 'u1', callId: 'c1', signal, onText: (d) => deltas.push(d) }).then(
        (text) => ({ text, error: null as unknown }),
        (error) => ({ text: null, error }),
      ),
    );
    return { ...result, deltas, records, calls };
  } finally {
    setAiCallRecorder(null);
    setClaudeClientForTests(null);
  }
}

Deno.test('claudeStream: hands each delta over and returns the joined text', async () => {
  const { text, deltas, records } = await stream({ deltas: ['One', ' two', ' three.'] });
  assertEquals(deltas, ['One', ' two', ' three.']);
  assertEquals(text, 'One two three.');
  assertEquals(records.map((r) => [r.outcome, r.callId, r.userId]), [['ok', 'c1', 'u1']]);
});

Deno.test('claudeStream: a broken stream (SDK error, not an API error) is ai_unavailable and invalid_output', async () => {
  const { error, records } = await stream({ deltas: ['One'], failAfter: { deltas: 1, error: new Anthropic.AnthropicError('stream ended early') } });
  assertEquals(error instanceof HttpError && [error.status, error.code], [502, 'ai_unavailable']);
  assertEquals(records.map((r) => r.outcome), ['invalid_output']);
});

Deno.test('claudeStream: a 400 from the provider is unreadable, like claudeJson', async () => {
  const { error, records } = await stream({ error: new Anthropic.BadRequestError(400, { type: 'error' }, 'bad', new Headers()) });
  assertEquals(error instanceof HttpError && [error.status, error.code], [422, 'unreadable']);
  assertEquals(records.map((r) => [r.outcome, r.providerStatus]), [['bad_input', 400]]);
});

Deno.test('claudeStream: an already-stopped signal never calls the model', async () => {
  const ctl = new AbortController();
  ctl.abort();
  const { error, calls, records } = await stream({ deltas: ['One'] }, ctl.signal);
  assertEquals(error instanceof AiCallCancelled, true);
  assertEquals(calls.length, 0);
  assertEquals(records.length, 0);
});

Deno.test('claudeStream: stopping mid-stream cancels and records what was spent', async () => {
  const ctl = new AbortController();
  const p = stream({ deltas: ['One', ' two', ' three'], delayMs: 15 }, ctl.signal);
  setTimeout(() => ctl.abort(), 25);
  const { error, deltas, records } = await p;
  assertEquals(error instanceof AiCallCancelled, true);
  assertEquals(deltas.length < 3, true);
  assertEquals(records[0].stopReason, 'client_cancelled');
  assertEquals(records[0].inputTokens, 1200);
});

Deno.test('claudeStream: an error that is not the provider\'s is rethrown untouched', async () => {
  const boom = new RangeError('boom');
  const { error } = await stream({ error: boom });
  await assertRejects(() => Promise.reject(error), RangeError, 'boom');
});
