// The API transport (claude-api.ts): what it sends, how answers and errors come back, and what each
// call costs. Requests go to a fake fetch that answers like the API, so no key or network is used.
import { assert, assertAlmostEquals, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { z } from 'zod';
import { type AiCallRecord, setAiCallRecorder } from './ai-calls.ts';
import { apiSchemaOf, apiTransport, costUsdOf, setApiForTests } from './claude-api.ts';
import { claudeJson, claudeStream, type ClaudeRequest, setClaudeTransportForTests } from './claude.ts';
import { BridgeFailure, jsonSchemaOf, setBridgeConfigForTests } from './claude-bridge.ts';
import { HttpError } from './http.ts';

const CFG = { apiKey: 'test-key' };

type Reply = {
  status?: number;
  text?: string[];
  stop?: string;
  model?: string;
  usage?: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
  headers?: Record<string, string>;
  error?: unknown;
};
type Sent = { url: string; headers: Headers; body: Record<string, unknown> };

/** An answer in the API's streaming format (server-sent events). */
function sse(r: Reply, requestedModel: string): Response {
  const usage = r.usage ?? { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  const events: [string, unknown][] = [
    ['message_start', {
      type: 'message_start',
      message: { id: 'msg_1', type: 'message', role: 'assistant', model: r.model ?? requestedModel, content: [], stop_reason: null, stop_sequence: null, usage: { ...usage, output_tokens: 1 } },
    }],
  ];
  (r.text ?? []).forEach((t, i) => {
    events.push(['content_block_start', { type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } }]);
    events.push(['content_block_delta', { type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: t } }]);
    events.push(['content_block_stop', { type: 'content_block_stop', index: i }]);
  });
  events.push(['message_delta', { type: 'message_delta', delta: { stop_reason: r.stop ?? 'end_turn', stop_sequence: null }, usage: { output_tokens: usage.output_tokens } }]);
  events.push(['message_stop', { type: 'message_stop' }]);
  const body = events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('');
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream', 'request-id': 'req_1' } });
}

/** Installs a fake fetch that answers each request with the next reply. */
function fakeApi(...replies: Reply[]) {
  const sent: Sent[] = [];
  const fake = (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : null;
    const url = req ? req.url : String(input);
    const body = JSON.parse(String(init?.body ?? '{}'));
    sent.push({ url, headers: new Headers(init?.headers ?? req?.headers), body });
    const r = replies[Math.min(sent.length - 1, replies.length - 1)];
    if (r.status && r.status !== 200) {
      return Promise.resolve(new Response(JSON.stringify(r.error ?? { type: 'error', error: { type: 'api_error', message: 'boom' } }), {
        status: r.status,
        headers: { 'content-type': 'application/json', 'request-id': 'req_1', ...r.headers },
      }));
    }
    return Promise.resolve(sse(r, body.model));
  };
  setApiForTests(CFG, fake as typeof fetch);
  return sent;
}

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

const Schema = z.object({ title: z.string().min(1).max(80), skills: z.array(z.string()).max(5), level: z.enum(['junior', 'senior']).nullable() });
const req = (model: ClaudeRequest['model'], extra: Partial<ClaudeRequest> = {}): ClaudeRequest & { schema: Record<string, unknown> } => ({
  model,
  system: 'You read job posts.',
  content: [{ type: 'text', text: 'A job' }],
  effort: 'low',
  maxTokens: 4000,
  schema: jsonSchemaOf(Schema),
  ...extra,
});

Deno.test('a JSON call sends the model, effort, cached system prompt and an API-ready schema', async () => {
  const sent = fakeApi({ text: ['{"title":"Data Engineer","skills":["SQL"],"level":null}'] });
  try {
    const out = await apiTransport(CFG).json(req('claude-haiku-5-5'));
    assertEquals(out.output, { title: 'Data Engineer', skills: ['SQL'], level: null });
    const b = sent[0].body;
    assertEquals(b.model, 'claude-haiku-5-5');
    assertEquals(b.max_tokens, 4000);
    assertEquals(b.stream, true);
    assertEquals(b.system, [{ type: 'text', text: 'You read job posts.', cache_control: { type: 'ephemeral' } }]);
    assertEquals(b.messages, [{ role: 'user', content: [{ type: 'text', text: 'A job' }] }]);
    const cfg = b.output_config as { effort: string; format: { type: string; schema: Record<string, unknown> } };
    assertEquals(cfg.effort, 'low');
    assertEquals(cfg.format.type, 'json_schema');
    const schema = cfg.format.schema as { additionalProperties: boolean; properties: Record<string, Record<string, unknown>> };
    assertEquals(schema.additionalProperties, false);
    assertEquals('minLength' in schema.properties.title, false);
    assertEquals('maxItems' in schema.properties.skills, false);
    // Haiku has no server-side fallback.
    assertEquals('fallbacks' in b, false);
    assertEquals(sent[0].url, 'https://api.anthropic.com/v1/messages');
    assertEquals(sent[0].headers.get('authorization'), 'Bearer test-key');
    assert(!('thinking' in b), 'thinking is left to the model (adaptive)');
  } finally {
    setApiForTests(undefined);
  }
});

Deno.test('Sonnet and Opus JSON calls ask for the server fallback; streamed text does not', async () => {
  const sent = fakeApi({ text: ['{"title":"x","skills":[],"level":"senior"}'] }, { text: ['Hello'] });
  try {
    await apiTransport(CFG).json(req('claude-sonnet-5-6'));
    assertEquals(sent[0].body.fallbacks, 'default');
    assert(sent[0].headers.get('anthropic-beta')?.includes('server-side-fallback-2026-07-01'));
    await apiTransport(CFG).stream(req('claude-sonnet-5-6', { schema: undefined }), () => {});
    assertEquals('fallbacks' in sent[1].body, false);
    assertEquals('format' in (sent[1].body.output_config as Record<string, unknown>), false);
  } finally {
    setApiForTests(undefined);
  }
});

Deno.test('streamed text reaches onText piece by piece and comes back whole', async () => {
  fakeApi({ text: ['Seasoned ', 'data engineer.'] });
  try {
    const pieces: string[] = [];
    const out = await apiTransport(CFG).stream(req('claude-haiku-5-5', { schema: undefined }), (t) => pieces.push(t));
    assertEquals(pieces, ['Seasoned ', 'data engineer.']);
    assertEquals(out.text, 'Seasoned data engineer.');
    assertEquals(out.stopReason, 'end_turn');
  } finally {
    setApiForTests(undefined);
  }
});

Deno.test('usage and cost come from the answer, priced by the model that served it', async () => {
  fakeApi({
    text: ['{"title":"x","skills":[],"level":null}'],
    usage: { input_tokens: 2000, output_tokens: 500, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0 },
  });
  try {
    const out = await apiTransport(CFG).json(req('claude-sonnet-5-6'));
    assertEquals(out.usage, { inputTokens: 2000, outputTokens: 500, cacheReadTokens: 1000, cacheWriteTokens: 0 });
    // 2000 × $2 + 1000 × $0.10 + 500 × $10, per million tokens.
    assertAlmostEquals(out.costUsd, (2000 * 2 + 1000 * 0.1 + 500 * 10) / 1e6, 1e-12);
    assertEquals(out.servedModel, 'claude-sonnet-5-6');
  } finally {
    setApiForTests(undefined);
  }
});

for (
  const [stop, code] of [
    ['refusal', 'refusal'],
    ['max_tokens', 'truncated'],
    ['schema_enforcement_failed', 'invalid_output'],
  ] as const
) {
  Deno.test(`a "${stop}" answer fails as ${code}`, async () => {
    fakeApi({ text: ['{"title":'], stop });
    try {
      const err = await quietly(() => assertRejects(() => apiTransport(CFG).json(req('claude-haiku-5-5')), BridgeFailure));
      assertEquals(err.code, code);
    } finally {
      setApiForTests(undefined);
    }
  });
}

Deno.test('an answer that is not JSON fails as invalid_output', async () => {
  fakeApi({ text: ['Sorry, here you go: title'] });
  try {
    const err = await quietly(() => assertRejects(() => apiTransport(CFG).json(req('claude-haiku-5-5')), BridgeFailure));
    assertEquals(err.code, 'invalid_output');
  } finally {
    setApiForTests(undefined);
  }
});

Deno.test('API errors: a request it cannot take is bad_input; a bad key is unavailable, without retrying', async () => {
  let sent = fakeApi({ status: 400, error: { type: 'error', error: { type: 'invalid_request_error', message: 'image too large' } } });
  try {
    let err = await quietly(() => assertRejects(() => apiTransport(CFG).json(req('claude-haiku-5-5')), BridgeFailure));
    assertEquals([err.code, err.status], ['bad_input', 400]);
    sent = fakeApi({ status: 401, error: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } });
    err = await quietly(() => assertRejects(() => apiTransport(CFG).json(req('claude-haiku-5-5')), BridgeFailure));
    assertEquals([err.code, err.status, sent.length], ['unavailable', 401, 1]);
  } finally {
    setApiForTests(undefined);
  }
});

Deno.test('an overloaded API is tried once more, then the call is unavailable', async () => {
  const overloaded: Reply = { status: 529, headers: { 'retry-after-ms': '1' }, error: { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } } };
  let sent = fakeApi(overloaded, { text: ['{"title":"x","skills":[],"level":null}'] });
  try {
    const out = await apiTransport(CFG).json(req('claude-haiku-5-5'));
    assertEquals([sent.length, (out.output as { title: string }).title], [2, 'x']);
    sent = fakeApi(overloaded);
    const err = await quietly(() => assertRejects(() => apiTransport(CFG).json(req('claude-haiku-5-5')), BridgeFailure));
    assertEquals([err.code, err.status, sent.length], ['unavailable', 529, 2]);
  } finally {
    setApiForTests(undefined);
  }
});

Deno.test('a stopped stream is cancelled', async () => {
  fakeApi({ text: ['Hi'] });
  try {
    const stop = new AbortController();
    stop.abort();
    const err = await quietly(() => assertRejects(() => apiTransport(CFG).stream(req('claude-haiku-5-5', { schema: undefined }), () => {}, stop.signal), BridgeFailure));
    assertEquals(err.code, 'cancelled');
  } finally {
    setApiForTests(undefined);
  }
});

Deno.test('apiSchemaOf keeps the shape and drops what structured outputs do not take', () => {
  const out = apiSchemaOf({
    type: 'object',
    properties: {
      pattern: { type: 'string', pattern: '^a', format: 'email' }, // a field named like a keyword stays
      link: { type: 'string', format: 'url' },
      kind: { oneOf: [{ type: 'string' }, { $ref: '#/definitions/Thing' }] },
      tags: { type: 'object', additionalProperties: { type: 'string' } },
    },
    required: ['pattern'],
    additionalProperties: true,
    definitions: { Thing: { type: 'object', properties: { n: { type: 'integer', minimum: 1 } } } },
  });
  assertEquals(out, {
    type: 'object',
    properties: {
      pattern: { type: 'string', format: 'email' },
      link: { type: 'string' },
      kind: { anyOf: [{ type: 'string' }, { $ref: '#/$defs/Thing' }] },
      tags: { type: 'object', additionalProperties: false },
    },
    required: ['pattern'],
    additionalProperties: false,
    $defs: { Thing: { type: 'object', properties: { n: { type: 'integer' } }, additionalProperties: false } },
  });
});

Deno.test('costUsdOf: prices per model, cache writes at 1.25×, long Haiku prompts at the higher rate', () => {
  const none = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
  assertAlmostEquals(costUsdOf('claude-haiku-5-5', { ...none, inputTokens: 50_000, outputTokens: 1000 }), (50_000 * 0.1 + 1000 * 0.5) / 1e6, 1e-12);
  assertAlmostEquals(costUsdOf('claude-haiku-5-5', { ...none, inputTokens: 150_000 }), (150_000 * 0.5) / 1e6, 1e-12);
  assertAlmostEquals(costUsdOf('claude-opus-5-5', { ...none, cacheWriteTokens: 1_000_000 }), 5, 1e-9);
  // An unknown model is priced as the requested one.
  assertAlmostEquals(costUsdOf('claude-new', { ...none, outputTokens: 1_000_000 }, 'claude-sonnet-5-6'), 10, 1e-9);
});

Deno.test('with ANTHROPIC_API_KEY set, claudeJson and claudeStream go through the API and record the cost', async () => {
  setClaudeTransportForTests(null);
  setBridgeConfigForTests(null);
  const records: AiCallRecord[] = [];
  setAiCallRecorder((r) => {
    records.push(r);
    return Promise.resolve();
  });
  fakeApi(
    { text: ['{"title":"Data Engineer","skills":["SQL"],"level":"junior"}'], usage: { input_tokens: 100_000, output_tokens: 0 } },
    { text: ['A summary.'], usage: { input_tokens: 0, output_tokens: 1_000_000 } },
  );
  try {
    const out = await quietly(() => claudeJson({ system: 's', content: [], schema: Schema, feature: 'job_screenshot', userId: 'u1' }));
    assertEquals(out.title, 'Data Engineer');
    const text = await quietly(() => claudeStream({ system: 's', content: [], feature: 'resume_summary', onText: () => {} }));
    assertEquals(text, 'A summary.');
    // job_screenshot and resume_summary run on Haiku: $0.10 per million input, $0.50 per million output.
    assertEquals(records.map((r) => [r.outcome, r.costMicros, r.servedModel]), [['ok', 10_000, 'claude-haiku-5-5'], ['ok', 500_000, 'claude-haiku-5-5']]);
  } finally {
    setApiForTests(undefined);
    setBridgeConfigForTests(undefined);
    setAiCallRecorder(null);
  }
});

Deno.test('with no key and no bridge, the AI is unavailable', async () => {
  setClaudeTransportForTests(null);
  setApiForTests(null);
  setBridgeConfigForTests(null);
  setAiCallRecorder(() => Promise.resolve());
  try {
    const err = await quietly(() => assertRejects(() => claudeJson({ system: 's', content: [], schema: Schema, feature: 'job_screenshot' }), HttpError));
    assertEquals([err.status, err.code], [503, 'ai_unavailable']);
  } finally {
    setApiForTests(undefined);
    setBridgeConfigForTests(undefined);
    setAiCallRecorder(null);
  }
});
