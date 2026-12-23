// claudeJson records one public.ai_calls row per call, whatever the outcome.
import Anthropic from '@anthropic-ai/sdk';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { z } from 'zod';
import { type AiCallRecord, setAiCallRecorder } from './ai-calls.ts';
import { priceFor } from './ai-cost.ts';
import { claudeJson, newAiMeta, resolveModel, setClaudeClientForTests, setModelOverride } from './claude.ts';
import { DEFAULT_MODEL } from './models.ts';

// 'resume_ai' is not a feature in models.ts, so these calls go to the default model.
const CLAUDE_MODEL = DEFAULT_MODEL;
import { promptVersion } from './contracts/ai-feedback.ts';
import { HttpError } from './http.ts';

const Schema = z.object({ ok: z.boolean() });

function install(parse: (params?: unknown) => Promise<unknown>) {
  setClaudeClientForTests({ beta: { messages: { parse } } } as unknown as Anthropic);
  const records: AiCallRecord[] = [];
  setAiCallRecorder((r) => {
    records.push(r);
    return Promise.resolve();
  });
  return records;
}

function reset() {
  setClaudeClientForTests(null);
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

Deno.test('the model in use has a price, so its cost is never logged as unknown', () => {
  assertEquals(priceFor(CLAUDE_MODEL) !== undefined, true);
});

Deno.test('each call goes to its feature\'s model; Haiku calls ask for no refusal fallback', async () => {
  const params: Record<string, unknown>[] = [];
  const records = install((p?: unknown) => {
    params.push(p as Record<string, unknown>);
    return Promise.resolve({
      model: (p as { model: string }).model,
      stop_reason: 'end_turn',
      usage: { input_tokens: 10_000, output_tokens: 2_000 },
      parsed_output: { ok: true },
    });
  });
  try {
    await quietly(() => claudeJson({ system: 's', content: [], schema: Schema, feature: 'resume_structure' }));
    await quietly(() => claudeJson({ system: 's', content: [], schema: Schema, feature: 'resume_rewrite' }));
    await quietly(() => claudeJson({ system: 's', content: [], schema: Schema, feature: 'prompt_improver' }));
    assertEquals(params.map((p) => p.model), ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-5']);
    assertEquals([params[0].betas, params[0].fallbacks], [undefined, undefined]);
    for (const p of params.slice(1)) assertEquals([p.betas, p.fallbacks], [['server-side-fallback-2026-07-01'], 'default']);
    // Priced at the model that ran, for 10,000 tokens in and 2,000 out:
    // Haiku $0.10/$0.50, Sonnet $2/$10, Opus $4/$20 per million.
    assertEquals(
      records.map((r) => [r.requestedModel, r.costMicros]),
      [['claude-haiku-5-5', 2_000], ['claude-sonnet-5-6', 40_000], ['claude-opus-5-5', 80_000]],
    );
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

Deno.test('a successful call is recorded with tokens, cost and the user', async () => {
  const records = install(() =>
    Promise.resolve({
      model: CLAUDE_MODEL,
      stop_reason: 'end_turn',
      usage: { input_tokens: 3000, output_tokens: 800, cache_read_input_tokens: 0 },
      parsed_output: { ok: true },
    }),
  );
  try {
    assertEquals(await quietly(call), { ok: true });
    assertEquals(records.length, 1);
    const r = records[0];
    assertEquals(r.outcome, 'ok');
    assertEquals(r.userId, 'user-1');
    assertEquals(r.feature, 'resume_ai');
    assertEquals(r.servedModel, CLAUDE_MODEL);
    assertEquals(r.fellBack, false);
    assertEquals(r.inputTokens, 3000);
    assertEquals(r.outputTokens, 800);
    assertEquals(typeof r.costMicros, 'number');
    assertEquals(r.latencyMs >= 0, true);
  } finally {
    reset();
  }
});

Deno.test('a refusal is recorded and still fails the request', async () => {
  const records = install(() =>
    Promise.resolve({
      model: CLAUDE_MODEL,
      stop_reason: 'refusal',
      usage: { input_tokens: 100, output_tokens: 0 },
      parsed_output: null,
    }),
  );
  try {
    await assertRejects(() => quietly(call), HttpError, 'ai_unavailable');
    assertEquals(records.map((r) => r.outcome), ['refusal']);
  } finally {
    reset();
  }
});

Deno.test('a fallback is recorded with every attempt counted', async () => {
  const records = install(() =>
    Promise.resolve({
      model: 'fallback-model',
      stop_reason: 'end_turn',
      usage: {
        input_tokens: 500,
        output_tokens: 200,
        iterations: [
          { type: 'message', model: CLAUDE_MODEL, input_tokens: 500, output_tokens: 10 },
          { type: 'fallback_message', model: 'fallback-model', input_tokens: 500, output_tokens: 200 },
        ],
      },
      parsed_output: { ok: true },
    }),
  );
  try {
    await quietly(call);
    const r = records[0];
    assertEquals(r.fellBack, true);
    assertEquals(r.servedModel, 'fallback-model');
    assertEquals(r.inputTokens, 1000);
    assertEquals(r.costMicros, null); // the fake fallback model has no price
  } finally {
    reset();
  }
});

Deno.test('a provider error is recorded with its status', async () => {
  const records = install(() =>
    Promise.reject(new Anthropic.InternalServerError(500, { type: 'error' }, 'boom', new Headers())),
  );
  try {
    await assertRejects(() => quietly(call), HttpError, 'ai_unavailable');
    assertEquals(records.map((r) => [r.outcome, r.providerStatus]), [['provider_error', 500]]);
  } finally {
    reset();
  }
});

Deno.test('a failing recorder never breaks the AI call', async () => {
  setClaudeClientForTests({
    beta: {
      messages: {
        parse: () =>
          Promise.resolve({
            model: CLAUDE_MODEL,
            stop_reason: 'end_turn',
            usage: { input_tokens: 1, output_tokens: 1 },
            parsed_output: { ok: true },
          }),
      },
    },
  } as unknown as Anthropic);
  setAiCallRecorder(() => Promise.reject(new Error('db down')));
  try {
    assertEquals(await quietly(call), { ok: true });
    await new Promise((r) => setTimeout(r, 0)); // let the rejected write settle
  } finally {
    reset();
  }
});

Deno.test('the call id and prompt version are recorded, so feedback can be tied to the call', async () => {
  const records = install(() =>
    Promise.resolve({
      model: CLAUDE_MODEL,
      stop_reason: 'end_turn',
      usage: { input_tokens: 10, output_tokens: 10 },
      parsed_output: { ok: true },
    }),
  );
  try {
    const meta = newAiMeta('s');
    await quietly(() =>
      claudeJson({ system: 's', content: [], schema: Schema, feature: 'resume_ai', userId: 'user-1', callId: meta.callId }),
    );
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
