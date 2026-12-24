// claudeJson: each feature's model, one public.ai_calls row per call whatever the outcome, and the
// error codes the app knows. Calls go to a fake transport in place of the Claude bridge.
import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { z } from 'zod';
import { type AiCallRecord, setAiCallRecorder } from './ai-calls.ts';
import { claudeJson, type ClaudeRequest, newAiMeta, resolveModel, setClaudeTransportForTests, setModelOverride } from './claude.ts';
import { BridgeFailure, type BridgeUsage, setBridgeConfigForTests } from './claude-bridge.ts';
import { promptVersion } from './contracts/ai-feedback.ts';
import { HttpError } from './http.ts';
import { DEFAULT_MODEL } from './models.ts';

// 'resume_ai' is not a feature in models.ts, so these calls go to the default model.
const CLAUDE_MODEL = DEFAULT_MODEL;
const Schema = z.object({ ok: z.boolean() });
const USAGE: BridgeUsage = { inputTokens: 3000, outputTokens: 800, cacheReadTokens: 0, cacheWriteTokens: 0 };

/** A fake transport: answer gets the request and returns { output, servedModel?, usage? } or throws. */
function install(answer: (req: ClaudeRequest) => Promise<{ output: unknown; servedModel?: string; usage?: BridgeUsage }>) {
  const requests: ClaudeRequest[] = [];
  setClaudeTransportForTests({
    json: async (req) => {
      requests.push(req);
      const a = await answer(req);
      return { output: a.output, servedModel: a.servedModel ?? req.model, usage: a.usage ?? USAGE, costUsd: 0.01, stopReason: 'end_turn' };
    },
    stream: () => Promise.reject(new Error('not used')),
  });
  const records: AiCallRecord[] = [];
  setAiCallRecorder((r) => {
    records.push(r);
    return Promise.resolve();
  });
  return { records, requests };
}

function reset() {
  setClaudeTransportForTests(null);
  setAiCallRecorder(null);
}

const call = () => claudeJson({ system: 's', content: [], schema: Schema, feature: 'resume_ai', userId: 'user-1' });

// claudeJson writes a usage line to the console on every call.
function quietly<T>(fn: () => Promise<T>): Promise<T> {
  const log = console.log;
  const error = console.error;
  console.log = () => {};
  console.error = () => {};
  return fn().finally(() => {
    console.log = log;
    console.error = error;
  });
}

Deno.test('each call goes to its feature\'s model, with the schema as JSON Schema and the effort', async () => {
  const { requests } = install(() => Promise.resolve({ output: { ok: true } }));
  try {
    await quietly(() => claudeJson({ system: 's', content: [], schema: Schema, feature: 'resume_structure' }));
    await quietly(() => claudeJson({ system: 's', content: [], schema: Schema, feature: 'resume_rewrite', effort: 'medium' }));
    await quietly(() => claudeJson({ system: 's', content: [], schema: Schema, feature: 'prompt_improver' }));
    assertEquals(requests.map((r) => r.model), ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-5']);
    assertEquals(requests.map((r) => r.effort), ['low', 'medium', 'low']);
    assertEquals((requests[0].schema as { type: string }).type, 'object');
  } finally {
    reset();
  }
});

Deno.test('an eval run can send every feature to one model', () => {
  try {
    setModelOverride('claude-sonnet-5-6');
    assertEquals([resolveModel('resume_structure'), resolveModel('interview_feedback')], ['claude-sonnet-5-6', 'claude-sonnet-5-6']);
  } finally {
    setModelOverride(null);
  }
  assertEquals(resolveModel('resume_structure'), 'claude-haiku-5-5');
});

Deno.test('a successful call is recorded with tokens, no cost (a subscription) and the user', async () => {
  const { records } = install(() => Promise.resolve({ output: { ok: true } }));
  try {
    assertEquals(await quietly(call), { ok: true });
    assertEquals(records.length, 1);
    const r = records[0];
    assertEquals([r.outcome, r.userId, r.feature, r.servedModel, r.fellBack], ['ok', 'user-1', 'resume_ai', CLAUDE_MODEL, false]);
    assertEquals([r.inputTokens, r.outputTokens, r.costMicros], [3000, 800, 0]);
    assertEquals(r.latencyMs >= 0, true);
  } finally {
    reset();
  }
});

Deno.test('an answer that breaks the schema is ai_unavailable and recorded as invalid output', async () => {
  const { records } = install(() => Promise.resolve({ output: { ok: 'yes' } }));
  try {
    await assertRejects(() => quietly(call), HttpError, 'ai_unavailable');
    assertEquals(records.map((r) => r.outcome), ['invalid_output']);
  } finally {
    reset();
  }
});

Deno.test('bridge failures become the codes the app knows and are recorded', async () => {
  const cases: [BridgeFailure, number, string, string][] = [
    [new BridgeFailure('refusal'), 422, 'ai_unavailable', 'refusal'],
    [new BridgeFailure('truncated'), 422, 'unreadable', 'truncated'],
    [new BridgeFailure('bad_input', 400), 422, 'unreadable', 'bad_input'],
    [new BridgeFailure('invalid_output'), 502, 'ai_unavailable', 'invalid_output'],
    [new BridgeFailure('unavailable', 500), 503, 'ai_unavailable', 'provider_error'],
  ];
  for (const [failure, status, code, outcome] of cases) {
    const { records } = install(() => Promise.reject(failure));
    try {
      const err = await assertRejects(() => quietly(call), HttpError);
      assertEquals([err.status, err.code], [status, code], outcome);
      assertEquals([records[0].outcome, records[0].providerStatus], [outcome, failure.status]);
    } finally {
      reset();
    }
  }
});

Deno.test('an answer from another model than asked for is recorded as a fallback', async () => {
  const { records } = install(() => Promise.resolve({ output: { ok: true }, servedModel: 'other-model' }));
  try {
    await quietly(call);
    assertEquals([records[0].fellBack, records[0].servedModel], [true, 'other-model']);
  } finally {
    reset();
  }
});

Deno.test('with no bridge set up, a call is ai_unavailable and nothing else is tried', async () => {
  setBridgeConfigForTests(null);
  const records: AiCallRecord[] = [];
  setAiCallRecorder((r) => {
    records.push(r);
    return Promise.resolve();
  });
  try {
    const err = await assertRejects(() => quietly(call), HttpError);
    assertEquals([err.status, err.code], [503, 'ai_unavailable']);
    assertEquals(records.map((r) => r.outcome), ['provider_error']);
  } finally {
    setBridgeConfigForTests(undefined);
    reset();
  }
});

Deno.test('a failing recorder never breaks the AI call', async () => {
  install(() => Promise.resolve({ output: { ok: true } }));
  setAiCallRecorder(() => Promise.reject(new Error('db down')));
  try {
    assertEquals(await quietly(call), { ok: true });
    await new Promise((r) => setTimeout(r, 0)); // let the rejected write settle
  } finally {
    reset();
  }
});

Deno.test('the call id and prompt version are recorded, so feedback can be tied to the call', async () => {
  const { records } = install(() => Promise.resolve({ output: { ok: true } }));
  try {
    const meta = newAiMeta('s');
    await quietly(() => claudeJson({ system: 's', content: [], schema: Schema, feature: 'resume_ai', userId: 'user-1', callId: meta.callId }));
    assertEquals(records[0].callId, meta.callId);
    assertEquals(records[0].promptVersion, promptVersion('s'));
    assertEquals(meta.promptVersion, promptVersion('s'));
    // Without a call id the row is still written, just not ratable.
    await quietly(call);
    assertEquals(records[1].callId, null);
  } finally {
    reset();
  }
});

Deno.test('prompt versions are short, stable and change with the prompt', () => {
  assertEquals(promptVersion('abc'), promptVersion('abc'));
  assertEquals(/^[0-9a-f]{8}$/.test(promptVersion('abc')), true);
  assertEquals(promptVersion('abc') === promptVersion('abd'), false);
  assertEquals(newAiMeta('x').callId === newAiMeta('x').callId, false);
});

Deno.test('the AI can\'t be reached: after a few failures people hear "busy" at once', async () => {
  const { requests, records } = install(() => Promise.reject(new BridgeFailure('unavailable')));
  try {
    for (let i = 0; i < 4; i++) await quietly(() => assertRejects(call, HttpError));
    assertEquals(requests.length, 4);
    const err = await quietly(() => assertRejects(call, HttpError));
    assertEquals([err.status, err.code, err.retryAfter], [503, 'ai_unavailable', 20]);
    assertEquals(requests.length, 4, 'the fifth never waits for the AI');
    assertEquals(records.length, 4, 'and is not logged as an AI call');
  } finally {
    reset();
  }
});

Deno.test('answers the AI does give, even unusable ones, never count as down', async () => {
  const answers = [new BridgeFailure('truncated'), new BridgeFailure('refusal'), new BridgeFailure('invalid_output'), new BridgeFailure('bad_input')];
  const { requests } = install(() => Promise.reject(answers[requests.length % answers.length]));
  try {
    for (let i = 0; i < 12; i++) await quietly(() => assertRejects(call, HttpError));
    assertEquals(requests.length, 12);
  } finally {
    reset();
  }
});
